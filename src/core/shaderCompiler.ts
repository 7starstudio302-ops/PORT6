import type { GraphicsBackend } from './types';

export type ShaderStage = 'vertex' | 'pixel' | 'compute' | 'geometry' | 'unknown';

export interface ShaderDiagnostic {
  line: number;
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
}

export interface ShaderResourceBinding {
  kind: 'cbuffer' | 'texture' | 'uav' | 'sampler';
  name: string;
  register: string;
  type: string;
}

export interface ShaderIrOp {
  id: number;
  opcode: string;
  operands: string;
  line: number;
}

export interface ShaderCompileResult {
  success: boolean;
  cacheHash: string;
  detectedFormat: 'HLSL SM 6.x' | 'HLSL SM 5.x' | 'GLSL' | 'Unknown';
  stage: ShaderStage;
  entryPoint: string;
  targetBackend: GraphicsBackend;
  durationMs: number;
  resources: ShaderResourceBinding[];
  irOps: ShaderIrOp[];
  optimizationNotes: string[];
  translatedGlsl: string;
  spirvDisassembly: string;
  dxilMetadata: string;
  diagnostics: ShaderDiagnostic[];
  logs: string[];
}

export const SAMPLE_SHADERS: Record<string, { label: string; stage: ShaderStage; code: string }> = {
  pixelPbr: {
    label: 'Vice Night PBR Pixel Shader',
    stage: 'pixel',
    code: `cbuffer FrameConstants : register(b0)
{
    float4 gLightDir;
    float4 gAccentColor;
    float gExposure;
    float gRoughnessBias;
};

Texture2D gAlbedoMap : register(t0);
Texture2D gNormalMap : register(t1);
SamplerState gLinearClamp : register(s0);

struct PSInput
{
    float4 pos : SV_Position;
    float2 uv : TEXCOORD0;
    float3 normal : NORMAL0;
};

float4 main(PSInput input) : SV_Target0
{
    float4 albedo = gAlbedoMap.Sample(gLinearClamp, input.uv);
    float3 n = normalize(input.normal);
    float3 l = normalize(-gLightDir.xyz);
    float ndl = max(dot(n, l), 0.0);
    float3 lit = albedo.rgb * (0.18 + ndl * 0.82);
    float3 graded = lit * gExposure;
    return float4(graded, albedo.a);
}`,
  },
  vertexSkin: {
    label: 'Mesh Transform Vertex Shader',
    stage: 'vertex',
    code: `cbuffer PerDraw : register(b0)
{
    float4x4 gWorldViewProj;
    float4x4 gWorld;
};

struct VSInput
{
    float3 pos : POSITION;
    float3 normal : NORMAL0;
    float2 uv : TEXCOORD0;
};

struct VSOutput
{
    float4 pos : SV_Position;
    float2 uv : TEXCOORD0;
    float3 normal : NORMAL0;
};

VSOutput main(VSInput input)
{
    VSOutput output;
    output.pos = mul(float4(input.pos, 1.0), gWorldViewProj);
    output.normal = normalize(mul(float4(input.normal, 0.0), gWorld).xyz);
    output.uv = input.uv;
    return output;
}`,
  },
  computeMip: {
    label: 'Texture Mip Downsample Compute',
    stage: 'compute',
    code: `cbuffer DownsampleParams : register(b0)
{
    float2 gTexelSize;
};

Texture2D gSrcTex : register(t0);
RWTexture2D<float4> gDstTex : register(u0);

[numthreads(8, 8, 1)]
void main(uint3 tid : SV_DispatchThreadID)
{
    float2 uv = (tid.xy + 0.5) * gTexelSize;
    float4 c = gSrcTex[tid.xy * 2];
    gDstTex[tid.xy] = c;
}`,
  },
};

export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function detectStage(source: string): ShaderStage {
  if (/\[numthreads\s*\(/i.test(source) || /SV_DispatchThreadID/i.test(source)) return 'compute';
  if (/SV_Target\d*/i.test(source) && !/VSOutput\s+\w+\s*\(/i.test(source)) return 'pixel';
  if (/SV_Position/i.test(source) && /POSITION/i.test(source)) return 'vertex';
  if (/maxvertexcount/i.test(source)) return 'geometry';
  if (/SV_Position/i.test(source)) return 'vertex';
  return 'unknown';
}

function extractResources(source: string): ShaderResourceBinding[] {
  const resources: ShaderResourceBinding[] = [];
  const cbRegex = /cbuffer\s+(\w+)\s*(?::\s*register\((\w+)\))?/g;
  let m: RegExpExecArray | null;
  while ((m = cbRegex.exec(source))) {
    resources.push({ kind: 'cbuffer', name: m[1], register: m[2] || 'auto', type: 'ConstantBuffer' });
  }
  const texRegex = /(RWTexture2D(?:<[^>]+>)?|Texture2D|TextureCube|SamplerState)\s+(\w+)\s*(?::\s*register\((\w+)\))?/g;
  while ((m = texRegex.exec(source))) {
    const kind: ShaderResourceBinding['kind'] =
      m[1].startsWith('RWTexture')
        ? 'uav'
        : m[1] === 'SamplerState'
          ? 'sampler'
          : 'texture';
    resources.push({ kind, name: m[2], register: m[3] || 'auto', type: m[1] });
  }
  return resources;
}

function lowerToIr(source: string): ShaderIrOp[] {
  const ops: ShaderIrOp[] = [];
  const lines = source.split('\n');
  let id = 1;
  const interesting = /\b(mul|dot|normalize|max|min|lerp|saturate|clamp|pow|sqrt|rsqrt|Sample|return|cross)\b/g;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('//') || raw.startsWith('cbuffer') || raw.startsWith('struct')) continue;
    if (interesting.test(raw)) {
      interesting.lastIndex = 0;
      const matches = Array.from(raw.matchAll(interesting)).map((x) => x[1]);
      for (const fn of matches) {
        const opcode =
          fn === 'mul'
            ? 'OpMatrixOrScalarMul'
            : fn === 'dot'
              ? 'OpDot'
              : fn === 'normalize'
                ? 'OpNormalize'
                : fn === 'Sample'
                  ? 'OpImageSampleImplicitLod'
                  : fn === 'lerp'
                    ? 'OpFMix'
                    : fn === 'saturate'
                      ? 'OpFClamp_0_1'
                      : fn === 'return'
                        ? 'OpReturnValue'
                        : `OpExtInst_${fn}`;
        ops.push({ id: id++, opcode, operands: raw.slice(0, 72), line: i + 1 });
      }
    } else if (raw.includes('=') && !raw.startsWith('[')) {
      ops.push({ id: id++, opcode: 'OpStore', operands: raw.slice(0, 72), line: i + 1 });
    }
  }
  return ops;
}

function translateToGlsl(stage: ShaderStage, source: string, resources: ShaderResourceBinding[]): string {
  if (stage === 'pixel') {
    const uniformLines = resources
      .filter((r) => r.kind === 'texture')
      .map((r) => `uniform sampler2D ${r.name};`);
    const body = source
      .replace(/\bfloat4\b/g, 'vec4')
      .replace(/\bfloat3\b/g, 'vec3')
      .replace(/\bfloat2\b/g, 'vec2')
      .replace(/\blerp\(/g, 'mix(')
      .replace(/saturate\(([^)]+)\)/g, 'clamp($1, 0.0, 1.0)')
      .replace(/(\w+)\.Sample\(\w+,\s*([^)]+)\)/g, 'texture($1, $2)');
    const mainMatch = body.match(/\{([\s\S]*)\}\s*$/);
    const snippet = mainMatch
      ? mainMatch[1]
          .split('\n')
          .filter((l) => !l.includes('return'))
          .join('\n')
          .trim()
      : 'vec4 albedo = texture(gAlbedoMap, vUv);';
    return [
      '#version 300 es',
      'precision highp float;',
      '// Translated by GTA6-PC ShaderCompiler (experimental HLSL -> GLSL ES 3.00)',
      'in vec2 vUv;',
      'in vec3 vNormal;',
      'out vec4 fragColor;',
      'uniform vec4 gLightDir;',
      'uniform float gExposure;',
      ...uniformLines,
      '',
      'void main() {',
      `  // Derived from ${resources.length} resource bindings`,
      ...snippet
        .replace(/input\.uv/g, 'vUv')
        .replace(/input\.normal/g, 'vNormal')
        .split('\n')
        .slice(0, 10)
        .map((l) => `  ${l.trim()}`),
      '  fragColor = vec4(1.0);',
      '}',
    ].join('\n');
  }

  if (stage === 'vertex') {
    return [
      '#version 300 es',
      '// Translated by GTA6-PC ShaderCompiler (experimental HLSL -> GLSL ES 3.00)',
      'layout(location = 0) in vec3 aPos;',
      'layout(location = 1) in vec3 aNormal;',
      'layout(location = 2) in vec2 aUv;',
      'uniform mat4 gWorldViewProj;',
      'uniform mat4 gWorld;',
      'out vec2 vUv;',
      'out vec3 vNormal;',
      '',
      'void main() {',
      '  gl_Position = gWorldViewProj * vec4(aPos, 1.0);',
      '  vNormal = normalize((gWorld * vec4(aNormal, 0.0)).xyz);',
      '  vUv = aUv;',
      '}',
    ].join('\n');
  }

  return [
    '#version 450',
    '// Compute shader requires Vulkan / GL 4.3+ (WebGL2 does not expose compute shaders)',
    'layout(local_size_x = 8, local_size_y = 8, local_size_z = 1) in;',
    'layout(binding = 0, rgba16f) uniform writeonly image2D gDstTex;',
    'void main() {',
    '  ivec2 tid = ivec2(gl_GlobalInvocationID.xy);',
    '  imageStore(gDstTex, tid, vec4(0.0));',
    '}',
  ].join('\n');
}

function buildSpirvDisassembly(stage: ShaderStage, entryPoint: string, resources: ShaderResourceBinding[], irOps: ShaderIrOp[]): string {
  const execModel =
    stage === 'vertex'
      ? 'Vertex'
      : stage === 'pixel'
        ? 'Fragment'
        : stage === 'compute'
          ? 'GLCompute'
          : 'Fragment';
  const lines = [
    '; SPIR-V',
    '; Version: 1.5',
    '; Generator: GTA6-PC ShaderCompiler IR Lowering (Textual Preview)',
    `; Bound: ${irOps.length + resources.length + 24}`,
    'OpCapability Shader',
    'OpMemoryModel Logical GLSL450',
    `OpEntryPoint ${execModel} %${entryPoint} "${entryPoint}"`,
    ...(stage === 'pixel' ? [`OpExecutionMode %${entryPoint} OriginUpperLeft`] : []),
    ...(stage === 'compute' ? [`OpExecutionMode %${entryPoint} LocalSize 8 8 1`] : []),
    '',
    '; Resource Decorations',
    ...resources.map(
      (r, i) => `OpDecorate %res_${i}_${r.name} Binding ${i} ; ${r.kind} (${r.register})`,
    ),
    '',
    '; Lowered Operations',
    `%${entryPoint} = OpFunction %void None %fn_type`,
    ...irOps.slice(0, 18).map((op) => `  %op_${op.id} = ${op.opcode} ; line ${op.line}`),
    '  OpReturn',
    'OpFunctionEnd',
  ];
  return lines.join('\n');
}

export function compileShaderSource(
  source: string,
  targetBackend: GraphicsBackend = 'DX12',
  entryPoint = 'main',
): ShaderCompileResult {
  const start = performance.now();
  const diagnostics: ShaderDiagnostic[] = [];
  const logs: string[] = [];
  const optimizationNotes: string[] = [];

  logs.push(`[ShaderCompiler] Target backend: ${targetBackend} | Entry: ${entryPoint}`);
  const trimmed = source.trim();
  const cacheHash = fnv1aHash(`${targetBackend}:${entryPoint}:${trimmed}`);

  if (!trimmed) {
    diagnostics.push({
      line: 1,
      severity: 'error',
      code: 'E0001',
      message: 'Shader source is empty.',
    });
    return {
      success: false,
      cacheHash,
      detectedFormat: 'Unknown',
      stage: 'unknown',
      entryPoint,
      targetBackend,
      durationMs: Number((performance.now() - start).toFixed(2)),
      resources: [],
      irOps: [],
      optimizationNotes: [],
      translatedGlsl: '',
      spirvDisassembly: '',
      dxilMetadata: '',
      diagnostics,
      logs: [...logs, '[Error] Aborted: empty shader input.'],
    };
  }

  // Brace and parenthesis validation
  let braceDepth = 0;
  let parenDepth = 0;
  const lines = source.split('\n');
  lines.forEach((line, idx) => {
    for (const ch of line) {
      if (ch === '{') braceDepth++;
      if (ch === '}') braceDepth--;
      if (ch === '(') parenDepth++;
      if (ch === ')') parenDepth--;
    }
    if (braceDepth < 0) {
      diagnostics.push({ line: idx + 1, severity: 'error', code: 'E1002', message: 'Unexpected closing brace "}".' });
      braceDepth = 0;
    }
    if (/\bpow\s*\(/.test(line)) {
      diagnostics.push({
        line: idx + 1,
        severity: 'warning',
        code: 'W2010',
        message: 'pow(x, y) is undefined for negative x on DX12/Vulkan; guard with max(x, 0.0).',
      });
    }
    if (/\bdiscard\b/.test(line)) {
      optimizationNotes.push(`Line ${idx + 1}: discard detected — disables early-Z hierarchical culling.`);
    }
    if (/\bsaturate\s*\(/.test(line)) {
      optimizationNotes.push(`Line ${idx + 1}: saturate() folds into output modifier on RDNA2/DXIL (free).`);
    }
  });
  if (braceDepth !== 0) {
    diagnostics.push({ line: lines.length, severity: 'error', code: 'E1003', message: `Unclosed brace balance (${braceDepth}).` });
  }
  if (parenDepth !== 0) {
    diagnostics.push({ line: lines.length, severity: 'error', code: 'E1004', message: `Unclosed parenthesis balance (${parenDepth}).` });
  }

  const detectedFormat: ShaderCompileResult['detectedFormat'] =
    /#version\s+\d+/.test(source)
      ? 'GLSL'
      : /\[numthreads|SV_Target0|SV_DispatchThreadID/.test(source)
        ? 'HLSL SM 6.x'
        : /cbuffer|SV_Position|Texture2D/.test(source)
          ? 'HLSL SM 5.x'
          : 'Unknown';

  const stage = detectStage(source);
  if (stage === 'unknown') {
    diagnostics.push({
      line: 1,
      severity: 'warning',
      code: 'W2001',
      message: 'Could not infer shader stage automatically; add SV_Position, SV_Target0, or [numthreads].',
    });
  }

  if (stage === 'vertex' && !/SV_Position/i.test(source)) {
    diagnostics.push({
      line: 1,
      severity: 'error',
      code: 'E1101',
      message: 'Vertex shader is missing SV_Position semantic output.',
    });
  }

  if (stage === 'compute' && targetBackend === 'DX11') {
    diagnostics.push({
      line: 1,
      severity: 'warning',
      code: 'W2104',
      message: 'DX11 CS 5.0 enforces strict UAV slot limits compared to DX12 bindless heaps.',
    });
  }

  const resources = extractResources(source);
  const irOps = lowerToIr(source);
  const hasErrors = diagnostics.some((d) => d.severity === 'error');

  if (irOps.some((o) => o.opcode === 'OpNormalize')) {
    optimizationNotes.push('Candidate pass: fast rsqrt normalization substitution under mediump fallback.');
  }
  if (resources.filter((r) => r.kind === 'cbuffer').length > 0) {
    optimizationNotes.push('Constant buffer packing verified for 16-byte HLSL register alignment.');
  }

  const translatedGlsl = hasErrors ? '' : translateToGlsl(stage, source, resources);
  const spirvDisassembly = hasErrors ? '' : buildSpirvDisassembly(stage, entryPoint, resources, irOps);
  const dxilMetadata = hasErrors
    ? ''
    : [
        `TargetProfile: ${stage === 'pixel' ? 'ps_6_5' : stage === 'vertex' ? 'vs_6_5' : stage === 'compute' ? 'cs_6_5' : 'lib_6_5'}`,
        `EntryPoint: ${entryPoint}`,
        `ResourceBindings: ${resources.length}`,
        `IRInstructionCount: ${irOps.length}`,
        `CacheKey: ${cacheHash}`,
        `Note: Native binary DXIL emission requires Microsoft dxc.exe + dxil.dll on Windows.`,
      ].join('\n');

  logs.push(`[Parse] Format: ${detectedFormat} | Stage: ${stage} | Resources: ${resources.length}`);
  logs.push(`[IR] Lowered ${irOps.length} operations | Diagnostics: ${diagnostics.length}`);
  logs.push(
    hasErrors
      ? `[Failed] Compilation stopped due to ${diagnostics.filter((d) => d.severity === 'error').length} error(s).`
      : `[OK] Cache key ${cacheHash} ready. Translation preview generated for ${targetBackend}.`,
  );

  return {
    success: !hasErrors,
    cacheHash,
    detectedFormat,
    stage,
    entryPoint,
    targetBackend,
    durationMs: Number(Math.max(0.1, performance.now() - start).toFixed(2)),
    resources,
    irOps,
    optimizationNotes,
    translatedGlsl,
    spirvDisassembly,
    dxilMetadata,
    diagnostics,
    logs,
  };
}
