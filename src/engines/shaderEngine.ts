import type {
  GraphicsBackend,
  ParsedShaderInstruction,
  ShaderDiagnostic,
  ShaderOptLevel,
  ShaderResource,
  ShaderStage,
  ShaderTranslationResult,
} from '../types';

export interface ShaderContainerInfo {
  format: 'DXBC' | 'DXIL' | 'SPIR-V' | 'Xenos Microcode' | 'NV2A Program' | 'HLSL/IR Text' | 'Unknown';
  magicHex: string;
  byteLength: number;
  chunkCount?: number;
  chunks?: string[];
  stageHint?: ShaderStage;
  version?: string;
  notes: string;
}

export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function inspectShaderBinary(bytes: Uint8Array): ShaderContainerInfo {
  const len = bytes.length;
  const magicHex = Array.from(bytes.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');

  if (len >= 4) {
    const ascii4 = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    const u32le =
      (bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (bytes[3] << 24)) >>> 0;

    // DXBC container: 'DXBC' + 16-byte hash + version + total size + chunk count + offsets
    if (ascii4 === 'DXBC') {
      const chunks: string[] = [];
      let chunkCount = 0;
      if (len >= 32) {
        const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        chunkCount = Math.min(dv.getUint32(28, true), 32);
        for (let i = 0; i < chunkCount && 32 + i * 4 + 4 <= len; i++) {
          const offset = dv.getUint32(32 + i * 4, true);
          if (offset + 4 <= len) {
            chunks.push(
              String.fromCharCode(
                bytes[offset],
                bytes[offset + 1],
                bytes[offset + 2],
                bytes[offset + 3]
              )
            );
          }
        }
      }
      return {
        format: chunks.includes('DXIL') ? 'DXIL' : 'DXBC',
        magicHex,
        byteLength: len,
        chunkCount,
        chunks,
        notes: chunks.includes('DXIL')
          ? 'LLVM bitcode-based DirectX Intermediate Language container detected.'
          : 'Direct3D Shader Model 4/5 DXBC bytecode container detected.',
      };
    }

    // SPIR-V magic 0x07230203 (little or big endian)
    if (u32le === 0x07230203) {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const version = len >= 8 ? dv.getUint32(4, true) : 0;
      const major = (version >> 16) & 0xff;
      const minor = (version >> 8) & 0xff;
      return {
        format: 'SPIR-V',
        magicHex,
        byteLength: len,
        version: `${major}.${minor}`,
        notes: `Valid Vulkan SPIR-V module header (v${major}.${minor}).`,
      };
    }

    // Xenos Xbox 360 shader microcode heuristic (common container marker 'X360' / 0x102A1100)
    if (u32le === 0x102a1100 || ascii4 === 'XEN\0' || ascii4 === 'XSHD') {
      return {
        format: 'Xenos Microcode',
        magicHex,
        byteLength: len,
        notes: 'Xbox 360 Xenos shader container header identified; microcode disassembly requires clean-room R400/R500 ALU/fetch decoder.',
      };
    }

    // NV2A Original Xbox combiner / vertex program heuristic ('NV2A' or 0x2070)
    if (ascii4 === 'NV2A' || (bytes[0] === 0x20 && bytes[1] === 0x70)) {
      return {
        format: 'NV2A Program',
        magicHex,
        byteLength: len,
        notes: 'Original Xbox NV2A programmable pipeline signature detected.',
      };
    }
  }

  // Fallback check if printable text IR/HLSL
  const textSample = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 256));
  if (/^\s*(vs_|ps_|cs_|gs_|cbuffer|struct|float4|\/\/|mul|mov|dp4|texld)/im.test(textSample)) {
    return {
      format: 'HLSL/IR Text',
      magicHex,
      byteLength: len,
      notes: 'Readable shader IR or HLSL source detected.',
    };
  }

  return {
    format: 'Unknown',
    magicHex,
    byteLength: len,
    notes: 'Unrecognized binary header. If encrypted or proprietary, XBOX2PC keeps it read-only without attempting bypass.',
  };
}

const UNSUPPORTED_OPCODES: Record<string, { reason: string; remediation: string }> = {
  memexport: {
    reason: 'Xbox 360 Xenos memexport writes directly to arbitrary EDRAM/memory pointers.',
    remediation: 'Rewrite as an explicit RWStructuredBuffer UAV write in DX12/DX11 or storage buffer in Vulkan.',
  },
  kill_gt: {
    reason: 'Legacy Xenos predicated kill instruction has no direct SM6/SPIR-V opcode.',
    remediation: 'Lower to compare + conditional discard / clip() in pixel shader.',
  },
  texm3x3: {
    reason: 'Legacy fixed-function NV2A register combiner matrix multiply texture op.',
    remediation: 'Expand into three dot-product instructions followed by a standard 2D/Cube sample.',
  },
  export_done: {
    reason: 'Console GCN/RDNA export terminator token is managed implicitly by PC compilers.',
    remediation: 'Strip hardware export packet and emit semantic return struct field.',
  },
  wave_mbcnt: {
    reason: 'Vendor-specific wavefront lane bitmask intrinsic requires subgroup lowering.',
    remediation: 'Map to WaveGetLaneIndex() on DX12 SM6 or gl_SubgroupInvocationID on Vulkan.',
  },
  gds_add: {
    reason: 'Global Data Share (GDS) hardware atomics are unavailable on consumer PC GPUs.',
    remediation: 'Emulate with a global coherent RWByteAddressBuffer / SSBO atomicAdd.',
  },
  v_mqsad: {
    reason: 'Console-specific packed SAD multimedia instruction lacks native scalar HLSL mapping.',
    remediation: 'Lower to explicit byte unpack + abs diff accumulation helper.',
  },
  s_sendmsg: {
    reason: 'Low-level shader message packet is specific to console command processors.',
    remediation: 'Remove hardware barrier packet; synchronize using WaveActiveAllTrue or GroupMemoryBarrierWithGroupSync.',
  },
};

const OPCODE_INFO: Record<string, { category: ParsedShaderInstruction['category']; cycles: number }> = {
  mov: { category: 'ALU', cycles: 1 },
  movc: { category: 'ALU', cycles: 1 },
  add: { category: 'ALU', cycles: 1 },
  sub: { category: 'ALU', cycles: 1 },
  mul: { category: 'ALU', cycles: 1 },
  mad: { category: 'ALU', cycles: 1 },
  fma: { category: 'ALU', cycles: 1 },
  dp3: { category: 'ALU', cycles: 2 },
  dp4: { category: 'ALU', cycles: 2 },
  div: { category: 'ALU', cycles: 4 },
  rsq: { category: 'ALU', cycles: 2 },
  rcp: { category: 'ALU', cycles: 2 },
  sqrt: { category: 'ALU', cycles: 3 },
  max: { category: 'ALU', cycles: 1 },
  min: { category: 'ALU', cycles: 1 },
  sat: { category: 'ALU', cycles: 1 },
  exp: { category: 'ALU', cycles: 2 },
  log: { category: 'ALU', cycles: 2 },
  lerp: { category: 'ALU', cycles: 2 },
  normalize: { category: 'ALU', cycles: 4 },
  cross: { category: 'ALU', cycles: 3 },
  lt: { category: 'ALU', cycles: 1 },
  ge: { category: 'ALU', cycles: 1 },
  eq: { category: 'ALU', cycles: 1 },
  ne: { category: 'ALU', cycles: 1 },
  sample: { category: 'Texture', cycles: 8 },
  sample_l: { category: 'Texture', cycles: 8 },
  texld: { category: 'Texture', cycles: 8 },
  ld: { category: 'Memory', cycles: 6 },
  store: { category: 'Memory', cycles: 6 },
  ld_structured: { category: 'Memory', cycles: 6 },
  store_structured: { category: 'Memory', cycles: 6 },
  sync_uglobal: { category: 'Memory', cycles: 10 },
  ret: { category: 'Flow', cycles: 1 },
  discard: { category: 'Flow', cycles: 1 },
  if_nz: { category: 'Flow', cycles: 2 },
  else: { category: 'Flow', cycles: 1 },
  endif: { category: 'Flow', cycles: 1 },
  loop: { category: 'Flow', cycles: 2 },
  endloop: { category: 'Flow', cycles: 1 },
  breakc_nz: { category: 'Flow', cycles: 2 },
  wave_sum: { category: 'Wave', cycles: 4 },
  wave_active_max: { category: 'Wave', cycles: 4 },
  emit_vertex: { category: 'Export', cycles: 3 },
  dcl_globalflags: { category: 'Declaration', cycles: 0 },
  dcl_constantbuffer: { category: 'Declaration', cycles: 0 },
  dcl_resource: { category: 'Declaration', cycles: 0 },
  dcl_sampler: { category: 'Declaration', cycles: 0 },
  dcl_uav: { category: 'Declaration', cycles: 0 },
  dcl_input: { category: 'Declaration', cycles: 0 },
  dcl_output: { category: 'Declaration', cycles: 0 },
  dcl_temps: { category: 'Declaration', cycles: 0 },
  dcl_thread_group: { category: 'Declaration', cycles: 0 },
};

export function detectShaderStage(source: string): ShaderStage {
  const lower = source.toLowerCase();
  if (/^\s*(cs_|\[numthreads|dcl_thread_group)/m.test(lower)) return 'compute';
  if (/^\s*(gs_|emit_vertex|maxvertexcount)/m.test(lower)) return 'geometry';
  if (/^\s*(ps_|sv_target|o0\s*,?\s*color|texld|sample\b)/m.test(lower) && !/sv_position/i.test(lower.slice(0, 120))) {
    return 'pixel';
  }
  if (/^\s*ps_\d/m.test(lower)) return 'pixel';
  return 'vertex';
}

export function detectSourceDialect(source: string): string {
  const lower = source.toLowerCase();
  if (/xenos|memexport|kill_gt|alloc export/i.test(lower)) return 'Xbox 360 Xenos IR';
  if (/nv2a|texm3x3|comb/i.test(lower)) return 'Original Xbox NV2A IR';
  if (/wave_mbcnt|gds_add|export_done|s_sendmsg|v_mqsad/i.test(lower)) return 'Durango/Scarlett Wave IR';
  return 'Xbox DXBC-Compatible IR';
}

function cleanOperand(op: string): string {
  return op.trim().replace(/,$/, '');
}

function toHlslExpr(op: string, isGlsl: boolean): string {
  const trimmed = cleanOperand(op);
  // Constant buffer reference cb0[0]
  const cbMatch = trimmed.match(/^cb(\d+)\[(\d+)\](?:\.([xyzwrgba]+))?$/i);
  if (cbMatch) {
    const [, idx, slot, swiz] = cbMatch;
    const base = isGlsl ? `cb${idx}.data[${slot}]` : `cb${idx}_data[${slot}]`;
    return swiz ? `${base}.${swiz}` : base;
  }
  // Immediate literal vector l(1.0, 2.0, 3.0, 4.0)
  const litMatch = trimmed.match(/^l\(([^)]+)\)$/i);
  if (litMatch) {
    const parts = litMatch[1].split(',').map((s) => s.trim());
    if (parts.length === 1) return parts[0];
    if (isGlsl) return `vec${parts.length}(${parts.join(', ')})`;
    return `float${parts.length}(${parts.join(', ')})`;
  }
  // Normalize resource identifiers
  return trimmed
    .replace(/^v(\d+)/i, isGlsl ? 'in_v$1' : 'input.v$1')
    .replace(/^o(\d+)/i, isGlsl ? 'out_o$1' : 'output.o$1');
}

export function parseShaderSource(source: string): {
  stage: ShaderStage;
  sourceDialect: string;
  instructions: ParsedShaderInstruction[];
  resources: ShaderResource[];
  diagnostics: ShaderDiagnostic[];
  tempRegisters: number;
} {
  const lines = source.split(/\r?\n/);
  const stage = detectShaderStage(source);
  const sourceDialect = detectSourceDialect(source);
  const instructions: ParsedShaderInstruction[] = [];
  const resources: ShaderResource[] = [];
  const diagnostics: ShaderDiagnostic[] = [];
  let tempRegisters = 4;

  const tempMatches = source.matchAll(/\br(\d+)\b/g);
  for (const m of tempMatches) {
    tempRegisters = Math.max(tempRegisters, Number(m[1]) + 1);
  }

  let openIfs = 0;
  let openLoops = 0;

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const noComment = rawLine.replace(/\/\/.*$/, '').replace(/;.*$/, '').trim();
    if (!noComment) return;

    // Header token (e.g., vs_5_0, ps_xenos, cs_6_0)
    if (/^(vs|ps|cs|gs)_[a-z0-9_]+$/i.test(noComment)) {
      instructions.push({
        line: lineNum,
        raw: noComment,
        opcode: noComment.toLowerCase(),
        modifiers: [],
        sources: [],
        category: 'Declaration',
        supported: true,
        cycles: 0,
      });
      return;
    }

    const parts = noComment.split(/\s+/);
    const fullOp = parts[0].toLowerCase();
    const opSegments = fullOp.split('_');
    const baseOp = OPCODE_INFO[fullOp] || UNSUPPORTED_OPCODES[fullOp] ? fullOp : opSegments[0];
    const modifiers = baseOp === fullOp ? [] : opSegments.slice(1);
    const rest = noComment.slice(parts[0].length).trim();

    if (baseOp === 'dcl_temps') {
      const n = parseInt(rest, 10);
      if (!Number.isNaN(n)) tempRegisters = Math.max(tempRegisters, n);
    }

    if (baseOp === 'dcl_constantbuffer') {
      const m = rest.match(/cb(\d+)\[(\d+)\]/i);
      if (m) {
        resources.push({
          kind: 'cbuffer',
          name: `cb${m[1]}`,
          slot: `b${m[1]}`,
          dataType: `float4[${m[2]}]`,
        });
      }
    } else if (baseOp === 'dcl_resource') {
      const m = rest.match(/(\w+).*?(t\d+)/i);
      resources.push({
        kind: 'texture',
        name: m ? m[2] : `t${resources.length}`,
        slot: m ? m[2] : `t${resources.length}`,
        dataType: m ? m[1] : 'Texture2D',
      });
    } else if (baseOp === 'dcl_sampler') {
      const m = rest.match(/(s\d+)/i);
      resources.push({
        kind: 'sampler',
        name: m ? m[1] : `s0`,
        slot: m ? m[1] : `s0`,
        dataType: 'SamplerState',
      });
    } else if (baseOp === 'dcl_uav') {
      const m = rest.match(/(u\d+)/i);
      resources.push({
        kind: 'uav',
        name: m ? m[1] : `u0`,
        slot: m ? m[1] : `u0`,
        dataType: 'RWStructuredBuffer<float4>',
      });
    } else if (baseOp === 'dcl_input') {
      const [reg, sem] = rest.split(',').map((s) => s.trim());
      resources.push({
        kind: 'input',
        name: reg || 'v0',
        slot: reg || 'v0',
        dataType: 'float4',
        semantic: sem || 'TEXCOORD0',
      });
    } else if (baseOp === 'dcl_output') {
      const [reg, sem] = rest.split(',').map((s) => s.trim());
      resources.push({
        kind: 'output',
        name: reg || 'o0',
        slot: reg || 'o0',
        dataType: 'float4',
        semantic: sem || (stage === 'pixel' ? 'SV_TARGET0' : 'SV_POSITION'),
      });
    }

    if (baseOp === 'if_nz' || baseOp === 'if') openIfs++;
    if (baseOp === 'endif') openIfs--;
    if (baseOp === 'loop') openLoops++;
    if (baseOp === 'endloop') openLoops--;

    const unsupported = UNSUPPORTED_OPCODES[fullOp] || UNSUPPORTED_OPCODES[baseOp];
    const opInfo = OPCODE_INFO[fullOp] || OPCODE_INFO[baseOp];

    // Parse comma-separated operands while respecting l(...)
    const operandTokens: string[] = [];
    if (rest) {
      let cur = '';
      let depth = 0;
      for (const ch of rest) {
        if (ch === '(') depth++;
        if (ch === ')') depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) {
          operandTokens.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      if (cur.trim()) operandTokens.push(cur.trim());
    }

    const isDecl = baseOp.startsWith('dcl_') || baseOp === 'ret' || baseOp === 'endif' || baseOp === 'else' || baseOp === 'loop' || baseOp === 'endloop';
    const dest = !isDecl && operandTokens.length > 0 ? operandTokens[0] : undefined;
    const sources = !isDecl ? operandTokens.slice(1) : operandTokens;

    if (unsupported) {
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        code: `UNSUP_${baseOp.toUpperCase()}`,
        message: unsupported.reason,
        remediation: unsupported.remediation,
      });
      instructions.push({
        line: lineNum,
        raw: noComment,
        opcode: baseOp,
        modifiers,
        dest,
        sources,
        category: 'Unsupported',
        supported: false,
        cycles: 0,
        note: unsupported.reason,
      });
      return;
    }

    if (!opInfo && !baseOp.startsWith('dcl_')) {
      diagnostics.push({
        line: lineNum,
        severity: 'warning',
        code: 'UNK_OPCODE',
        message: `Unrecognized opcode "${baseOp}" passed through as comment.`,
        remediation: 'Verify shader dialect or add an opcode lowering rule.',
      });
    }

    instructions.push({
      line: lineNum,
      raw: noComment,
      opcode: baseOp,
      modifiers,
      dest,
      sources,
      category: opInfo ? opInfo.category : 'Declaration',
      supported: Boolean(opInfo || baseOp.startsWith('dcl_')),
      cycles: opInfo ? opInfo.cycles : 1,
    });
  });

  if (openIfs !== 0) {
    diagnostics.push({
      line: lines.length,
      severity: 'error',
      code: 'CTRL_IF_MISMATCH',
      message: `Unbalanced conditional block (delta: ${openIfs}).`,
      remediation: 'Ensure every if_nz has a matching endif.',
    });
  }
  if (openLoops !== 0) {
    diagnostics.push({
      line: lines.length,
      severity: 'error',
      code: 'CTRL_LOOP_MISMATCH',
      message: `Unbalanced loop block (delta: ${openLoops}).`,
      remediation: 'Ensure every loop has a matching endloop.',
    });
  }

  // Check texture without sampler
  const hasTex = resources.some((r) => r.kind === 'texture');
  const hasSampler = resources.some((r) => r.kind === 'sampler');
  if (hasTex && !hasSampler) {
    diagnostics.push({
      line: 1,
      severity: 'warning',
      code: 'BIND_NO_SAMPLER',
      message: 'Texture resource declared without a sampler state.',
      remediation: 'Add dcl_sampler s0 or bind a static sampler in the root signature.',
    });
  }

  return { stage, sourceDialect, instructions, resources, diagnostics, tempRegisters };
}

function optimizeInstructions(
  instructions: ParsedShaderInstruction[],
  optLevel: ShaderOptLevel
): { optimized: ParsedShaderInstruction[]; applied: string[] } {
  if (optLevel === 'O0') {
    return { optimized: instructions, applied: ['None (Debug O0 — preserving 1:1 IR)'] };
  }

  const applied: string[] = [];
  let list = [...instructions];

  // O1: Redundant self-move elimination (mov r0.xyzw, r0.xyzw)
  const beforeMov = list.length;
  list = list.filter((ins) => {
    if (ins.opcode === 'mov' && ins.dest && ins.sources.length === 1 && ins.dest === ins.sources[0]) {
      return false;
    }
    return true;
  });
  if (list.length < beforeMov) {
    applied.push(`Eliminated ${beforeMov - list.length} redundant self-move instruction(s)`);
  }

  // O1: Fuse consecutive mul + add into mad/fma
  if (optLevel === 'O1' || optLevel === 'O2') {
    const fused: ParsedShaderInstruction[] = [];
    let fuseCount = 0;
    for (let i = 0; i < list.length; i++) {
      const cur = list[i];
      const next = list[i + 1];
      if (
        cur &&
        next &&
        cur.opcode === 'mul' &&
        next.opcode === 'add' &&
        cur.dest &&
        next.dest === cur.dest &&
        next.sources.length === 2 &&
        (next.sources[0] === cur.dest || next.sources[1] === cur.dest)
      ) {
        const addend = next.sources[0] === cur.dest ? next.sources[1] : next.sources[0];
        fused.push({
          ...cur,
          opcode: 'mad',
          sources: [...cur.sources, addend],
          raw: `mad ${cur.dest}, ${cur.sources[0]}, ${cur.sources[1]}, ${addend}`,
          cycles: 1,
          note: 'Fused from mul+add',
        });
        fuseCount++;
        i++;
      } else {
        fused.push(cur);
      }
    }
    if (fuseCount > 0) {
      list = fused;
      applied.push(`Fused ${fuseCount} mul+add pair(s) into single-cycle mad/fma`);
    }
  }

  // O2: Algebraic simplification (add x, 0 -> mov; mul x, 1 -> mov)
  if (optLevel === 'O2') {
    let folded = 0;
    list = list.map((ins) => {
      if (ins.opcode === 'mul' && ins.sources[1] === 'l(1.0)') {
        folded++;
        return { ...ins, opcode: 'mov', sources: [ins.sources[0]], note: 'Folded identity mul * 1.0' };
      }
      if (ins.opcode === 'add' && ins.sources[1] === 'l(0.0)') {
        folded++;
        return { ...ins, opcode: 'mov', sources: [ins.sources[0]], note: 'Folded identity add + 0.0' };
      }
      return ins;
    });
    if (folded > 0) {
      applied.push(`Algebraically simplified ${folded} identity expression(s)`);
    }
  }

  if (applied.length === 0) {
    applied.push(`${optLevel} pass complete (IR already optimal)`);
  }

  return { optimized: list, applied };
}

function buildSpirvModule(stage: ShaderStage, instructionCount: number): { bytes: number[]; hexPreview: string } {
  // Real SPIR-V binary header & minimal valid skeleton words (little-endian uint32)
  // Spec: Magic, Version (1.3 = 0x00010300), Generator (custom = 0), Bound, Schema (0)
  const execModel =
    stage === 'vertex' ? 0 : stage === 'pixel' ? 4 : stage === 'geometry' ? 3 : 5;
  const bound = Math.max(8, 6 + Math.min(instructionCount, 64));

  const words: number[] = [
    0x07230203, // OpMagic
    0x00010300, // Version 1.3
    0x00000000, // Generator magic (XBOX2PC clean-room backend)
    bound,      // ID Bound
    0x00000000, // Schema
    (2 << 16) | 17, 1, // OpCapability Shader
    (3 << 16) | 14, 0, 1, // OpMemoryModel Logical GLSL450
    (5 << 16) | 15, execModel, 4, 0x6e69616d, 0x00000000, // OpEntryPoint <model> %4 "main"
    (2 << 16) | 19, 2, // OpTypeVoid %2
    (3 << 16) | 33, 3, 2, // OpTypeFunction %3 %2
    (5 << 16) | 54, 2, 4, 0, 3, // OpFunction %2 %4 None %3
    (2 << 16) | 248, 5, // OpLabel %5
    (1 << 16) | 253, // OpReturn
    (1 << 16) | 56,  // OpFunctionEnd
  ];

  const byteArr: number[] = [];
  for (const w of words) {
    byteArr.push(w & 0xff, (w >> 8) & 0xff, (w >> 16) & 0xff, (w >> 24) & 0xff);
  }

  const lines: string[] = [];
  for (let i = 0; i < words.length; i += 4) {
    const addr = (i * 4).toString(16).padStart(4, '0');
    const row = words
      .slice(i, i + 4)
      .map((w) => '0x' + (w >>> 0).toString(16).padStart(8, '0'))
      .join('  ');
    lines.push(`${addr}:  ${row}`);
  }

  return { bytes: byteArr, hexPreview: lines.join('\n') };
}

function emitBodyStatement(ins: ParsedShaderInstruction, isGlsl: boolean): string {
  if (ins.category === 'Declaration') return '';
  if (!ins.supported) {
    return `    // [UNSUPPORTED: ${ins.opcode}] ${ins.raw}${ins.note ? ` — ${ins.note}` : ''}`;
  }

  const d = ins.dest ? toHlslExpr(ins.dest, isGlsl) : '';
  const s = ins.sources.map((x) => toHlslExpr(x, isGlsl));
  const sat = ins.modifiers.includes('sat');
  const wrap = (expr: string) =>
    sat ? (isGlsl ? `clamp(${expr}, 0.0, 1.0)` : `saturate(${expr})`) : expr;

  switch (ins.opcode) {
    case 'mov':
      return `    ${d} = ${wrap(s[0] ?? '0.0')};`;
    case 'add':
      return `    ${d} = ${wrap(`(${s[0]} + ${s[1]})`)};`;
    case 'sub':
      return `    ${d} = ${wrap(`(${s[0]} - ${s[1]})`)};`;
    case 'mul':
      return `    ${d} = ${wrap(`(${s[0]} * ${s[1]})`)};`;
    case 'div':
      return `    ${d} = ${wrap(`(${s[0]} / max(${s[1]}, 1e-6))`)};`;
    case 'mad':
    case 'fma':
      return `    ${d} = ${wrap(isGlsl ? `fma(${s[0]}, ${s[1]}, ${s[2]})` : `mad(${s[0]}, ${s[1]}, ${s[2]})`)};`;
    case 'dp3':
      return `    ${d} = ${wrap(`dot(${s[0]}.xyz, ${s[1]}.xyz)`)};`;
    case 'dp4':
      return `    ${d} = ${wrap(`dot(${s[0]}, ${s[1]})`)};`;
    case 'rsq':
      return `    ${d} = ${wrap(isGlsl ? `inversesqrt(abs(${s[0]}))` : `rsqrt(abs(${s[0]}))`)};`;
    case 'rcp':
      return `    ${d} = ${wrap(`(1.0 / max(abs(${s[0]}), 1e-6))`)};`;
    case 'sqrt':
      return `    ${d} = ${wrap(`sqrt(max(${s[0]}, 0.0))`)};`;
    case 'max':
      return `    ${d} = max(${s[0]}, ${s[1]});`;
    case 'min':
      return `    ${d} = min(${s[0]}, ${s[1]});`;
    case 'sat':
      return `    ${d} = ${isGlsl ? `clamp(${s[0]}, 0.0, 1.0)` : `saturate(${s[0]})`};`;
    case 'lerp':
      return `    ${d} = ${isGlsl ? `mix(${s[0]}, ${s[1]}, ${s[2]})` : `lerp(${s[0]}, ${s[1]}, ${s[2]})`};`;
    case 'normalize':
      return `    ${d} = normalize(${s[0]});`;
    case 'cross':
      return `    ${d} = cross(${s[0]}.xyz, ${s[1]}.xyz);`;
    case 'sample':
    case 'texld':
      return isGlsl
        ? `    ${d} = texture(sampler2D(${s[1]}, ${s[2] || 's0'}), ${s[0]}.xy);`
        : `    ${d} = ${s[1] || 't0'}.Sample(${s[2] || 's0'}, ${s[0]}.xy);`;
    case 'sample_l':
      return isGlsl
        ? `    ${d} = textureLod(sampler2D(${s[1]}, ${s[2] || 's0'}), ${s[0]}.xy, ${s[3] || '0.0'});`
        : `    ${d} = ${s[1] || 't0'}.SampleLevel(${s[2] || 's0'}, ${s[0]}.xy, ${s[3] || '0.0'});`;
    case 'wave_sum':
      return isGlsl
        ? `    ${d} = subgroupAdd(${s[0]});`
        : `    ${d} = WaveActiveSum(${s[0]});`;
    case 'wave_active_max':
      return isGlsl
        ? `    ${d} = subgroupMax(${s[0]});`
        : `    ${d} = WaveActiveMax(${s[0]});`;
    case 'discard':
      return `    discard;`;
    case 'if_nz':
      return `    if (any(${s[0]} != 0)) {`;
    case 'else':
      return `    } else {`;
    case 'endif':
      return `    }`;
    case 'loop':
      return `    for (int _iter = 0; _iter < 64; ++_iter) {`;
    case 'endloop':
      return `    }`;
    case 'breakc_nz':
      return `        if (any(${s[0]} != 0)) break;`;
    case 'store_structured':
      return `    ${s[0] || 'u0'}[uint(${s[1] || '0'})] = ${d};`;
    case 'ld_structured':
      return `    ${d} = ${s[0] || 'u0'}[uint(${s[1] || '0'})];`;
    case 'sync_uglobal':
      return isGlsl ? `    memoryBarrierBuffer();` : `    AllMemoryBarrierWithGroupSync();`;
    case 'ret':
      return '';
    default:
      return `    // ${ins.raw}`;
  }
}

export function translateShader(
  source: string,
  targetBackend: GraphicsBackend,
  optLevel: ShaderOptLevel = 'O1'
): ShaderTranslationResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const parsed = parseShaderSource(source);
  const { optimized, applied } = optimizeInstructions(parsed.instructions, optLevel);
  const hash = fnv1aHash(`${source}|${targetBackend}|${optLevel}`);
  const isGlsl = targetBackend === 'Vulkan 1.3';

  const cbuffers = parsed.resources.filter((r) => r.kind === 'cbuffer');
  const textures = parsed.resources.filter((r) => r.kind === 'texture');
  const samplers = parsed.resources.filter((r) => r.kind === 'sampler');
  const uavs = parsed.resources.filter((r) => r.kind === 'uav');
  const inputs = parsed.resources.filter((r) => r.kind === 'input');
  const outputs = parsed.resources.filter((r) => r.kind === 'output');

  const lines: string[] = [];
  lines.push(`// Translated by XBOX2PC Shader Engine`);
  lines.push(`// Source Dialect: ${parsed.sourceDialect}`);
  lines.push(`// Target Backend: ${targetBackend} | Optimization: ${optLevel} | Hash: ${hash}`);
  lines.push('');

  if (isGlsl) {
    lines.push('#version 460');
    if (optimized.some((i) => i.category === 'Wave')) {
      lines.push('#extension GL_KHR_shader_subgroup_arithmetic : require');
    }
    lines.push('');
    cbuffers.forEach((cb, i) => {
      lines.push(`layout(set = 0, binding = ${i}) uniform CB_${cb.name} { vec4 data[16]; } ${cb.name};`);
    });
    textures.forEach((tex, i) => {
      lines.push(`layout(set = 0, binding = ${16 + i}) uniform texture2D ${tex.name};`);
    });
    samplers.forEach((smp, i) => {
      lines.push(`layout(set = 0, binding = ${32 + i}) uniform sampler ${smp.name};`);
    });
    uavs.forEach((uav, i) => {
      lines.push(`layout(std430, set = 0, binding = ${48 + i}) buffer UAV_${uav.name} { vec4 ${uav.name}[]; };`);
    });
    inputs.forEach((inp, i) => {
      lines.push(`layout(location = ${i}) in vec4 in_${inp.name}; // ${inp.semantic}`);
    });
    outputs.forEach((out, i) => {
      lines.push(`layout(location = ${i}) out vec4 out_${out.name}; // ${out.semantic}`);
    });
    if (parsed.stage === 'compute') {
      lines.push('layout(local_size_x = 64, local_size_y = 1, local_size_z = 1) in;');
    }
    lines.push('');
    lines.push('void main() {');
    for (let r = 0; r < Math.min(parsed.tempRegisters, 12); r++) {
      lines.push(`    vec4 r${r} = vec4(0.0);`);
    }
    lines.push('');
    optimized.forEach((ins) => {
      const stmt = emitBodyStatement(ins, true);
      if (stmt) lines.push(stmt);
    });
    lines.push('}');
  } else {
    const profile =
      targetBackend === 'Direct3D 12'
        ? `${parsed.stage === 'pixel' ? 'ps' : parsed.stage === 'compute' ? 'cs' : parsed.stage === 'geometry' ? 'gs' : 'vs'}_6_6`
        : `${parsed.stage === 'pixel' ? 'ps' : parsed.stage === 'compute' ? 'cs' : parsed.stage === 'geometry' ? 'gs' : 'vs'}_5_0`;

    lines.push(`// Compile target: ${profile}`);
    lines.push('');
    cbuffers.forEach((cb) => {
      lines.push(`cbuffer ${cb.name} : register(${cb.slot}) { float4 ${cb.name}_data[16]; };`);
    });
    textures.forEach((tex) => {
      lines.push(`${tex.dataType} ${tex.name} : register(${tex.slot});`);
    });
    samplers.forEach((smp) => {
      lines.push(`SamplerState ${smp.name} : register(${smp.slot});`);
    });
    uavs.forEach((uav) => {
      lines.push(`${uav.dataType} ${uav.name} : register(${uav.slot});`);
    });
    lines.push('');

    if (parsed.stage !== 'compute') {
      lines.push('struct StageInput {');
      (inputs.length ? inputs : [{ name: 'v0', semantic: 'POSITION' }]).forEach((inp) => {
        lines.push(`    float4 ${inp.name} : ${inp.semantic};`);
      });
      lines.push('};');
      lines.push('');
      lines.push('struct StageOutput {');
      (outputs.length
        ? outputs
        : [{ name: 'o0', semantic: parsed.stage === 'pixel' ? 'SV_TARGET0' : 'SV_POSITION' }]
      ).forEach((out) => {
        lines.push(`    float4 ${out.name} : ${out.semantic};`);
      });
      lines.push('};');
      lines.push('');
      lines.push('StageOutput main(StageInput input) {');
      lines.push('    StageOutput output = (StageOutput)0;');
    } else {
      lines.push('[numthreads(64, 1, 1)]');
      lines.push('void main(uint3 dispatchThreadId : SV_DispatchThreadID) {');
    }

    for (let r = 0; r < Math.min(parsed.tempRegisters, 12); r++) {
      lines.push(`    float4 r${r} = float4(0, 0, 0, 0);`);
    }
    lines.push('');
    optimized.forEach((ins) => {
      const stmt = emitBodyStatement(ins, false);
      if (stmt) lines.push(stmt);
    });

    if (parsed.stage !== 'compute') {
      lines.push('    return output;');
    }
    lines.push('}');
  }

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nonDecl = optimized.filter((i) => i.category !== 'Declaration');
  const unsupportedCount = nonDecl.filter((i) => !i.supported).length;
  const spirv = isGlsl ? buildSpirvModule(parsed.stage, nonDecl.length) : undefined;
  const hasErrors = parsed.diagnostics.some((d) => d.severity === 'error');

  return {
    hash,
    stage: parsed.stage,
    sourceDialect: parsed.sourceDialect,
    targetBackend,
    optLevel,
    instructions: optimized,
    resources: parsed.resources,
    diagnostics: parsed.diagnostics,
    translatedCode: lines.join('\n'),
    spirvHexPreview: spirv?.hexPreview,
    spirvBytes: spirv?.bytes,
    stats: {
      totalInstructions: nonDecl.length,
      supportedCount: nonDecl.length - unsupportedCount,
      unsupportedCount,
      aluOps: nonDecl.filter((i) => i.category === 'ALU').length,
      textureOps: nonDecl.filter((i) => i.category === 'Texture').length,
      tempRegisters: parsed.tempRegisters,
      estimatedCycles: nonDecl.reduce((acc, i) => acc + i.cycles, 0),
      optimizationsApplied: applied,
      compileTimeMs: Math.max(0.1, Number((end - start).toFixed(2))),
    },
    validationPassed: !hasErrors && unsupportedCount === 0,
    cacheHit: false,
    timestamp: new Date().toISOString(),
  };
}
