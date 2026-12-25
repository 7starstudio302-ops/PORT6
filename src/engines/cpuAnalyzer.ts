import type { SupportStatus } from '../types';

export interface ParsedExecutableInfo {
  format: 'XBE' | 'XEX2' | 'PE/COFF' | 'ELF' | 'Unknown';
  magicHex: string;
  architecture: string;
  endianness: 'Little-Endian' | 'Big-Endian' | 'Unknown';
  baseAddress: string;
  entryPoint: string;
  sectionCount: number;
  byteLength: number;
  subsystem: string;
  instructionSets: string[];
  memoryRegions: Array<{ name: string; range: string; perms: string; purpose: string }>;
  compatibility: SupportStatus;
  warnings: string[];
  hexPreview: string;
  interchangeabilityNote: string;
}

export function formatHexDump(bytes: Uint8Array, maxBytes = 128): string {
  const slice = bytes.slice(0, maxBytes);
  const lines: string[] = [];
  for (let i = 0; i < slice.length; i += 16) {
    const addr = i.toString(16).padStart(4, '0').toUpperCase();
    const row = slice.slice(i, i + 16);
    const hex = Array.from(row)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ')
      .padEnd(47, ' ');
    const ascii = Array.from(row)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${addr}  ${hex}  |${ascii}|`);
  }
  return lines.join('\n');
}

export function parseExecutableBinary(bytes: Uint8Array): ParsedExecutableInfo {
  const len = bytes.length;
  const magicHex = Array.from(bytes.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
  const hexPreview = formatHexDump(bytes, 128);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const ascii4 =
    len >= 4 ? String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) : '';

  // Original Xbox XBE ('XBEH')
  if (ascii4 === 'XBEH' && len >= 0x120) {
    const baseAddr = dv.getUint32(0x104, true);
    const sectionCount = dv.getUint32(0x11c, true);
    const rawEntry = dv.getUint32(0x128, true);
    const retailKey = 0xa8fc57ab;
    const unxoredRetail = (rawEntry ^ retailKey) >>> 0;

    return {
      format: 'XBE',
      magicHex,
      architecture: 'x86 (32-bit Pentium III Coppermine)',
      endianness: 'Little-Endian',
      baseAddress: `0x${baseAddr.toString(16).toUpperCase()}`,
      entryPoint: `0x${unxoredRetail.toString(16).toUpperCase()} (retail XOR key)`,
      sectionCount,
      byteLength: len,
      subsystem: 'Xbox Kernel (xboxkrnl.exe ordinal imports)',
      instructionSets: ['x86-32', 'MMX', 'SSE'],
      memoryRegions: [
        { name: 'XBE Header & Sections', range: '0x00010000 – 0x00FFFFFF', perms: 'R/X', purpose: 'Image code and static data' },
        { name: 'Unified Physical RAM', range: '0x80000000 – 0x83FFFFFF', perms: 'R/W', purpose: '64 MB shared CPU/NV2A pool' },
        { name: 'NV2A Pushbuffer', range: '0xFD000000 – 0xFDFFFFFF', perms: 'W (MMIO)', purpose: 'GPU command ring aperture' },
      ],
      compatibility: 'Partial',
      warnings: [
        'Kernel thunk ordinals differ from Windows NT; Win32 cannot execute XBE directly.',
        'Direct MMIO writes to NV2A (0xFD000000) require HLE trapping or GPU emulation.',
      ],
      hexPreview,
      interchangeabilityNote: 'Although Original Xbox uses x86, its flat physical memory map, kernel ordinals, and GPU registers make XBE incompatible with native Windows PE loading.',
    };
  }

  // Xbox 360 XEX2 ('XEX2')
  if (ascii4 === 'XEX2' && len >= 24) {
    const moduleFlags = dv.getUint32(4, false);
    const peOffset = dv.getUint32(8, false);
    const optHeaderCount = dv.getUint32(20, false);

    return {
      format: 'XEX2',
      magicHex,
      architecture: 'PowerPC 64 (Xenon 3-Core, Big-Endian)',
      endianness: 'Big-Endian',
      baseAddress: '0x82000000 (typical default)',
      entryPoint: `PE offset 0x${peOffset.toString(16).toUpperCase()}`,
      sectionCount: optHeaderCount,
      byteLength: len,
      subsystem: `Xbox 360 Kernel (flags 0x${moduleFlags.toString(16).toUpperCase()})`,
      instructionSets: ['PPC64', 'VMX128 (AltiVec extended)', 'FPU IEEE-754'],
      memoryRegions: [
        { name: 'XEX2 Executable Image', range: '0x82000000 – 0x8FFFFFFF', perms: 'R/X', purpose: 'Big-endian PowerPC image' },
        { name: 'User Virtual Heap', range: '0x40000000 – 0x7FFFFFFF', perms: 'R/W', purpose: 'Managed game heap & stacks' },
        { name: 'Physical / Xenos Alias', range: '0xA0000000 – 0xBFFFFFFF', perms: 'R/W/C', purpose: '512 MB shared RAM pool' },
      ],
      compatibility: 'Experimental',
      warnings: [
        'PowerPC 64 big-endian code requires JIT translation or interpreter on x86-64 PCs.',
        'Encrypted/signed retail XEX2 containers are inspected read-only without DRM bypass.',
      ],
      hexPreview,
      interchangeabilityNote: 'Xbox 360 uses a completely different CPU ISA (PowerPC 64 big-endian with VMX128) than PC x86-64.',
    };
  }

  // PE/COFF ('MZ' header + 'PE\0\0')
  if (len >= 64 && bytes[0] === 0x4d && bytes[1] === 0x5a) {
    const peOffset = dv.getUint32(0x3c, true);
    if (peOffset + 24 <= len && String.fromCharCode(bytes[peOffset], bytes[peOffset + 1]) === 'PE') {
      const machine = dv.getUint16(peOffset + 4, true);
      const sectionCount = dv.getUint16(peOffset + 6, true);
      const optMagic = peOffset + 26 <= len ? dv.getUint16(peOffset + 24, true) : 0;
      const arch =
        machine === 0x8664
          ? 'x86-64 (AMD64)'
          : machine === 0x014c
          ? 'x86 (32-bit)'
          : machine === 0xaa64
          ? 'ARM64 (AArch64)'
          : `Unknown (0x${machine.toString(16)})`;
      const isPe32Plus = optMagic === 0x20b;
      const entryRva =
        peOffset + 44 <= len ? dv.getUint32(peOffset + 40, true) : 0;

      return {
        format: 'PE/COFF',
        magicHex,
        architecture: arch,
        endianness: 'Little-Endian',
        baseAddress: isPe32Plus ? '0x140000000 (PE32+)' : '0x00400000 (PE32)',
        entryPoint: `RVA 0x${entryRva.toString(16).toUpperCase()}`,
        sectionCount,
        byteLength: len,
        subsystem: 'Windows / Xbox GDK/ERA PE Container',
        instructionSets:
          machine === 0x8664
            ? ['x86-64', 'SSE4.2', 'AVX', 'BMI1/BMI2 (Jaguar/Zen2)']
            : machine === 0xaa64
            ? ['ARMv8-A', 'NEON']
            : ['x86-32', 'SSE2'],
        memoryRegions: [
          { name: '.text', range: 'Base + 0x1000', perms: 'R/X', purpose: 'Executable machine code' },
          { name: '.rdata / .idata', range: 'Dynamic RVA', perms: 'R', purpose: 'Read-only constants & API import thunks' },
          { name: '.data', range: 'Dynamic RVA', perms: 'R/W', purpose: 'Mutable global state' },
        ],
        compatibility: machine === 0x8664 ? 'Implemented' : 'Partial',
        warnings: [
          'Xbox One/Series PE binaries still import console-only DLLs (xg.dll, d3d12_x.dll, xgameplatform.dll).',
          'Standard Windows PE loader cannot resolve Era/GDK console API thunks without compatibility shims.',
        ],
        hexPreview,
        interchangeabilityNote: 'Modern Xbox consoles share the x86-64 PE/COFF format with Windows, but runtime ABI, memory partitions, and console-specific DLL imports remain incompatible without translation.',
      };
    }
  }

  // ELF ('\x7fELF')
  if (len >= 20 && bytes[0] === 0x7f && ascii4.slice(1) === 'ELF') {
    const is64 = bytes[4] === 2;
    const isLE = bytes[5] === 1;
    const machine = dv.getUint16(18, isLE);
    const arch =
      machine === 0x3e ? 'x86-64' : machine === 0x03 ? 'x86-32' : machine === 0x15 ? 'PowerPC64' : machine === 0xb7 ? 'ARM64' : `EM_${machine}`;
    return {
      format: 'ELF',
      magicHex,
      architecture: `${arch} (${is64 ? '64-bit' : '32-bit'})`,
      endianness: isLE ? 'Little-Endian' : 'Big-Endian',
      baseAddress: is64 ? '0x00400000' : '0x08048000',
      entryPoint: 'ELF Header e_entry',
      sectionCount: len >= 60 ? dv.getUint16(is64 ? 60 : 48, isLE) : 0,
      byteLength: len,
      subsystem: 'Homebrew / POSIX ELF Test Binary',
      instructionSets: [arch],
      memoryRegions: [
        { name: 'PT_LOAD (.text)', range: '0x00400000+', perms: 'R/X', purpose: 'Program instructions' },
        { name: 'PT_LOAD (.data)', range: '0x00600000+', perms: 'R/W', purpose: 'Initialized variables' },
      ],
      compatibility: 'Partial',
      warnings: ['ELF binaries are supported for homebrew research inspection, not native Win32 launch.'],
      hexPreview,
      interchangeabilityNote: 'ELF is commonly used by cross-platform homebrew toolchains and cannot be executed natively on Windows without translation.',
    };
  }

  return {
    format: 'Unknown',
    magicHex,
    architecture: 'Unidentified',
    endianness: 'Unknown',
    baseAddress: 'N/A',
    entryPoint: 'N/A',
    sectionCount: 0,
    byteLength: len,
    subsystem: 'Unrecognized container',
    instructionSets: [],
    memoryRegions: [],
    compatibility: 'Unsupported',
    warnings: ['Magic signature does not match XBE, XEX2, PE/COFF, or ELF.'],
    hexPreview,
    interchangeabilityNote: 'Ensure the file is a valid unencrypted homebrew binary header.',
  };
}

// Micro-Emulator State & Step Tracer for lawful homebrew ISA demonstrations
export interface CpuRegisterState {
  pc: number;
  sp: number;
  regs: Record<string, number>;
  flags: { Z: boolean; N: boolean; C: boolean };
  memory: Record<number, number>;
  halted: boolean;
  exception: string | null;
  trace: string[];
}

export interface MicroProgram {
  id: string;
  name: string;
  arch: 'x86-64 Subset' | 'PowerPC VMX Subset';
  description: string;
  instructions: string[];
}

export const MICRO_PROGRAMS: MicroProgram[] = [
  {
    id: 'x86-vec',
    name: 'x86-64 Frame Delta Loop',
    arch: 'x86-64 Subset',
    description: 'Accumulates vertex offsets in RAX/RBX and stores aligned result into virtual RAM.',
    instructions: [
      'MOV RAX, 16',
      'MOV RBX, 8',
      'ADD RAX, RBX',
      'MUL RAX, 4',
      'STORE [0x1000], RAX',
      'LOAD RCX, [0x1000]',
      'CMP RCX, 96',
      'HALT',
    ],
  },
  {
    id: 'ppc-endian',
    name: 'PowerPC VMX Big-Endian Test',
    arch: 'PowerPC VMX Subset',
    description: 'Simulates register arithmetic followed by an intentional unaligned memory trap check.',
    instructions: [
      'LI R3, 42',
      'LI R4, 18',
      'ADD R3, R4',
      'STW R3, [0x2000]',
      'STW R3, [0x2002]',
      'HALT',
    ],
  },
  {
    id: 'exc-div0',
    name: 'Exception Handling: Div-by-Zero & Priv',
    arch: 'x86-64 Subset',
    description: 'Tests CPU exception trapping when dividing by zero or hitting a privileged console opcode.',
    instructions: [
      'MOV RAX, 128',
      'MOV RBX, 0',
      'DIV RAX, RBX',
      'HALT',
    ],
  },
];

export function createInitialCpuState(program: MicroProgram): CpuRegisterState {
  const isPpc = program.arch.startsWith('PowerPC');
  return {
    pc: 0,
    sp: 0x7fff0000,
    regs: isPpc
      ? { R0: 0, R1: 0x7fff0000, R3: 0, R4: 0, R5: 0 }
      : { RAX: 0, RBX: 0, RCX: 0, RDX: 0, RSI: 0 },
    flags: { Z: false, N: false, C: false },
    memory: {},
    halted: false,
    exception: null,
    trace: [`Loaded "${program.name}" (${program.instructions.length} instructions, ${program.arch})`],
  };
}

function parseImmOrReg(token: string, regs: Record<string, number>): number {
  const clean = token.trim().toUpperCase();
  if (clean in regs) return regs[clean];
  if (clean.startsWith('0X')) return parseInt(clean, 16) || 0;
  return parseInt(clean, 10) || 0;
}

export function stepCpuState(state: CpuRegisterState, program: MicroProgram): CpuRegisterState {
  if (state.halted || state.exception) return state;
  if (state.pc >= program.instructions.length) {
    return { ...state, halted: true, trace: [...state.trace, 'PC reached end of stream -> HALT'] };
  }

  const raw = program.instructions[state.pc];
  const parts = raw.replace(/,/g, ' ').trim().split(/\s+/);
  const op = parts[0].toUpperCase();
  const next: CpuRegisterState = {
    ...state,
    regs: { ...state.regs },
    flags: { ...state.flags },
    memory: { ...state.memory },
    trace: [...state.trace],
    pc: state.pc + 1,
  };

  try {
    if (op === 'HALT') {
      next.halted = true;
      next.trace.push(`[${state.pc}] HALT — clean exit`);
    } else if (op === 'MOV' || op === 'LI') {
      const dst = parts[1].toUpperCase();
      const val = parseImmOrReg(parts[2], next.regs);
      next.regs[dst] = val;
      next.flags.Z = val === 0;
      next.flags.N = val < 0;
      next.trace.push(`[${state.pc}] ${raw}  =>  ${dst}=${val}`);
    } else if (op === 'ADD') {
      const dst = parts[1].toUpperCase();
      const val = (next.regs[dst] ?? 0) + parseImmOrReg(parts[2], next.regs);
      next.regs[dst] = val;
      next.flags.Z = val === 0;
      next.flags.N = val < 0;
      next.trace.push(`[${state.pc}] ${raw}  =>  ${dst}=${val}`);
    } else if (op === 'MUL') {
      const dst = parts[1].toUpperCase();
      const val = (next.regs[dst] ?? 0) * parseImmOrReg(parts[2], next.regs);
      next.regs[dst] = val;
      next.flags.Z = val === 0;
      next.trace.push(`[${state.pc}] ${raw}  =>  ${dst}=${val}`);
    } else if (op === 'DIV') {
      const dst = parts[1].toUpperCase();
      const divisor = parseImmOrReg(parts[2], next.regs);
      if (divisor === 0) {
        next.exception = 'EXCEPTION_INT_DIVIDE_BY_ZERO (0xC0000094)';
        next.halted = true;
        next.pc = state.pc;
        next.trace.push(`[${state.pc}] ${raw}  !! TRAP: ${next.exception}`);
      } else {
        const val = Math.trunc((next.regs[dst] ?? 0) / divisor);
        next.regs[dst] = val;
        next.flags.Z = val === 0;
        next.trace.push(`[${state.pc}] ${raw}  =>  ${dst}=${val}`);
      }
    } else if (op === 'CMP') {
      const a = parseImmOrReg(parts[1], next.regs);
      const b = parseImmOrReg(parts[2], next.regs);
      next.flags.Z = a === b;
      next.flags.N = a < b;
      next.flags.C = a >= b;
      next.trace.push(`[${state.pc}] ${raw}  =>  Z=${next.flags.Z ? 1 : 0} N=${next.flags.N ? 1 : 0} C=${next.flags.C ? 1 : 0}`);
    } else if (op === 'STORE' || op === 'STW') {
      const addrStr = parts[1].replace(/[\[\]]/g, '');
      const valStr = op === 'STW' ? parts[1] : parts[2];
      const addr = parseInt((op === 'STW' ? parts[2] : addrStr).replace(/[\[\]]/g, ''), 16);
      if (addr % 4 !== 0) {
        next.exception = `EXCEPTION_DATATYPE_MISALIGNMENT at 0x${addr.toString(16).toUpperCase()}`;
        next.halted = true;
        next.pc = state.pc;
        next.trace.push(`[${state.pc}] ${raw}  !! TRAP: ${next.exception}`);
      } else {
        const val = parseImmOrReg(op === 'STW' ? valStr : parts[2], next.regs);
        next.memory[addr] = val;
        next.trace.push(`[${state.pc}] ${raw}  =>  MEM[0x${addr.toString(16).toUpperCase()}]=${val}`);
      }
    } else if (op === 'LOAD') {
      const dst = parts[1].toUpperCase();
      const addr = parseInt(parts[2].replace(/[\[\]]/g, ''), 16);
      const val = next.memory[addr] ?? 0;
      next.regs[dst] = val;
      next.trace.push(`[${state.pc}] ${raw}  =>  ${dst}=${val}`);
    } else {
      next.exception = `EXCEPTION_ILLEGAL_INSTRUCTION: ${op}`;
      next.halted = true;
      next.pc = state.pc;
      next.trace.push(`[${state.pc}] ${raw}  !! TRAP: ${next.exception}`);
    }
  } catch (err) {
    next.exception = err instanceof Error ? err.message : 'Unknown CPU fault';
    next.halted = true;
  }

  return next;
}

// Helper to synthesize lawful sample binary headers for testing
export function synthesizeSampleBinary(kind: 'XBE' | 'XEX2' | 'PE64' | 'ELF'): Uint8Array {
  const buf = new Uint8Array(512);
  const dv = new DataView(buf.buffer);
  if (kind === 'XBE') {
    buf[0] = 0x58; buf[1] = 0x42; buf[2] = 0x45; buf[3] = 0x48; // 'XBEH'
    dv.setUint32(0x104, 0x00010000, true);
    dv.setUint32(0x11c, 9, true);
    dv.setUint32(0x128, (0x00012040 ^ 0xa8fc57ab) >>> 0, true);
  } else if (kind === 'XEX2') {
    buf[0] = 0x58; buf[1] = 0x45; buf[2] = 0x58; buf[3] = 0x32; // 'XEX2'
    dv.setUint32(4, 0x00000001, false);
    dv.setUint32(8, 0x00002000, false);
    dv.setUint32(20, 6, false);
  } else if (kind === 'PE64') {
    buf[0] = 0x4d; buf[1] = 0x5a; // 'MZ'
    dv.setUint32(0x3c, 0x40, true);
    buf[0x40] = 0x50; buf[0x41] = 0x45; buf[0x42] = 0x00; buf[0x43] = 0x00; // 'PE\0\0'
    dv.setUint16(0x44, 0x8664, true); // AMD64
    dv.setUint16(0x46, 5, true); // 5 sections
    dv.setUint16(0x58, 0x20b, true); // PE32+
    dv.setUint32(0x68, 0x1000, true); // entry RVA
  } else {
    buf[0] = 0x7f; buf[1] = 0x45; buf[2] = 0x4c; buf[3] = 0x46; // '\x7fELF'
    buf[4] = 2; // 64-bit
    buf[5] = 1; // LE
    dv.setUint16(18, 0x3e, true); // x86-64
    dv.setUint16(60, 14, true); // sections
  }
  return buf;
}
