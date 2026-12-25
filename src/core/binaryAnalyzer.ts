import type { SupportStatus } from './types';

export interface PeSectionInfo {
  name: string;
  virtualSize: number;
  virtualAddress: number;
  rawDataSize: number;
  rawDataPtr: number;
  characteristics: number;
  flags: string[];
}

export interface BinaryFinding {
  component: string;
  status: SupportStatus;
  detail: string;
}

export interface BinaryAnalysisResult {
  fileName: string;
  sizeBytes: number;
  format: 'PE32+ (64-bit)' | 'PE32 (32-bit)' | 'DXIL Container' | 'DXBC Container' | 'SPIR-V Module' | 'Xbox Package Header (Test)' | 'JSON Manifest' | 'Unknown Binary';
  magicHex: string;
  architecture: 'x86-64 (AMD64)' | 'x86 (32-bit)' | 'ARM64' | 'GPU Bytecode' | 'Metadata' | 'Unknown';
  xboxGenerationGuess: string;
  subsystem: string;
  entryPointRva: string | null;
  imageBaseHex: string | null;
  timestampIso: string | null;
  entropyBitsPerByte: number;
  entropyAssessment: string;
  sections: PeSectionInfo[];
  detectedStrings: string[];
  findings: BinaryFinding[];
  limitations: string[];
  headerDumpHex: string;
}

export function calculateShannonEntropy(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  const freq = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i++) {
    freq[bytes[i]]++;
  }
  let entropy = 0;
  const len = bytes.length;
  for (let i = 0; i < 256; i++) {
    if (freq[i] === 0) continue;
    const p = freq[i] / len;
    entropy -= p * Math.log2(p);
  }
  return Number(entropy.toFixed(3));
}

function readU16(bytes: Uint8Array, offset: number): number {
  if (offset + 2 > bytes.length) return 0;
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.length) return 0;
  return (
    bytes[offset] |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    (bytes[offset + 3] << 24)
  ) >>> 0;
}

function toHexDump(bytes: Uint8Array, maxBytes = 128): string {
  const limit = Math.min(bytes.length, maxBytes);
  const lines: string[] = [];
  for (let offset = 0; offset < limit; offset += 16) {
    const slice = bytes.subarray(offset, Math.min(offset + 16, limit));
    const hexPart = Array.from(slice)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ')
      .padEnd(16 * 3 - 1, ' ');
    const asciiPart = Array.from(slice)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${offset.toString(16).padStart(4, '0').toUpperCase()}  ${hexPart}  |${asciiPart}|`);
  }
  return lines.join('\n');
}

function extractAsciiStrings(bytes: Uint8Array, minLen = 5, maxCount = 24): string[] {
  const results: string[] = [];
  let current = '';
  const scanLimit = Math.min(bytes.length, 262144);
  for (let i = 0; i < scanLimit; i++) {
    const b = bytes[i];
    if (b >= 32 && b <= 126) {
      current += String.fromCharCode(b);
    } else {
      if (current.length >= minLen) {
        results.push(current.slice(0, 64));
        if (results.length >= maxCount) return results;
      }
      current = '';
    }
  }
  if (current.length >= minLen && results.length < maxCount) {
    results.push(current.slice(0, 64));
  }
  return results;
}

function decodeSectionFlags(c: number): string[] {
  const flags: string[] = [];
  if (c & 0x00000020) flags.push('CODE');
  if (c & 0x00000040) flags.push('INITIALIZED_DATA');
  if (c & 0x00000080) flags.push('UNINITIALIZED_DATA');
  if (c & 0x20000000) flags.push('EXECUTE');
  if (c & 0x40000000) flags.push('READ');
  if (c & 0x80000000) flags.push('WRITE');
  return flags;
}

function decodeSubsystem(sub: number): string {
  switch (sub) {
    case 2: return 'Windows GUI (2)';
    case 3: return 'Windows CUI / Console (3)';
    case 10: return 'EFI Application (10)';
    case 14: return 'Xbox / GameCore Target (14)';
    default: return `Unknown (${sub})`;
  }
}

export function analyzeBinaryBuffer(fileName: string, buffer: Uint8Array): BinaryAnalysisResult {
  const entropy = calculateShannonEntropy(buffer);
  const magicBytes = Array.from(buffer.subarray(0, Math.min(8, buffer.length)))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
  const strings = extractAsciiStrings(buffer);
  const headerDumpHex = toHexDump(buffer, 128);

  const entropyAssessment =
    entropy > 7.4
      ? 'High entropy (likely compressed, encrypted, or packed payload — cannot inspect internals without authorized unpack)'
      : entropy > 6.2
        ? 'Moderate-high entropy (typical compiled machine code or dense resource stream)'
        : entropy > 3.5
          ? 'Moderate entropy (structured headers, tables, or mixed code/data)'
          : 'Low entropy (sparse padding, text metadata, or synthetic test header)';

  // 1. SPIR-V check: 0x07230203 little-endian
  if (buffer.length >= 20 && readU32(buffer, 0) === 0x07230203) {
    const version = readU32(buffer, 4);
    const major = (version >> 16) & 0xff;
    const minor = (version >> 8) & 0xff;
    const idBound = readU32(buffer, 12);
    return {
      fileName,
      sizeBytes: buffer.length,
      format: 'SPIR-V Module',
      magicHex: magicBytes,
      architecture: 'GPU Bytecode',
      xboxGenerationGuess: 'Platform-independent Vulkan IR (not an Xbox executable)',
      subsystem: `SPIR-V ${major}.${minor} (ID bound: ${idBound})`,
      entryPointRva: null,
      imageBaseHex: null,
      timestampIso: null,
      entropyBitsPerByte: entropy,
      entropyAssessment,
      sections: [],
      detectedStrings: strings,
      findings: [
        { component: 'SPIR-V Header', status: 'Supported', detail: `Valid magic 0x07230203, version ${major}.${minor}.` },
        { component: 'Vulkan Shader Load', status: 'Supported', detail: 'Compatible with Vulkan backend pipeline creation.' },
        { component: 'DirectX 12 Native Load', status: 'Experimental', detail: 'Requires SPIRV-Cross lowering to HLSL/DXIL.' },
      ],
      limitations: ['Static header check only; full opcode validation requires spirv-val in native Windows build.'],
      headerDumpHex,
    };
  }

  // 2. DXBC / DXIL container check
  const ascii4 = buffer.length >= 4 ? String.fromCharCode(buffer[0], buffer[1], buffer[2], buffer[3]) : '';
  if (ascii4 === 'DXBC' && buffer.length >= 32) {
    const chunkCount = readU32(buffer, 28);
    const hasDxil = strings.some((s) => s.includes('DXIL'));
    return {
      fileName,
      sizeBytes: buffer.length,
      format: hasDxil ? 'DXIL Container' : 'DXBC Container',
      magicHex: magicBytes,
      architecture: 'GPU Bytecode',
      xboxGenerationGuess: hasDxil ? 'Shader Model 6.x (DX12 / Xbox Series X|S GDK class)' : 'Shader Model 5.x (DX11 / Xbox One era)',
      subsystem: `${hasDxil ? 'DXIL' : 'DXBC'} Container (${chunkCount} chunks declared)`,
      entryPointRva: null,
      imageBaseHex: null,
      timestampIso: null,
      entropyBitsPerByte: entropy,
      entropyAssessment,
      sections: [],
      detectedStrings: strings,
      findings: [
        { component: 'Container Format', status: 'Supported', detail: `Valid FourCC "${ascii4}" with ${chunkCount} chunks.` },
        { component: 'Shader Translation', status: 'Experimental', detail: 'Requires DXC / DXIL disassembler and validation pass.' },
        { component: 'Signature Verification', status: 'Missing Dependency', detail: 'DirectX Shader Compiler validator (dxil.dll) required on Windows.' },
      ],
      limitations: ['Does not bypass shader signing or validate vendor-specific microcode extensions.'],
      headerDumpHex,
    };
  }

  // 3. Synthetic Xbox Package Header test format ("XVCG" / "MSIX")
  if (ascii4 === 'XVCG' || ascii4 === 'MSIX' || fileName.toLowerCase().endsWith('.xvc')) {
    const isSeries = strings.some((s) => s.includes('SCARLETT') || s.includes('XSX') || s.includes('ZEN2'));
    return {
      fileName,
      sizeBytes: buffer.length,
      format: 'Xbox Package Header (Test)',
      magicHex: magicBytes,
      architecture: 'x86-64 (AMD64)',
      xboxGenerationGuess: isSeries ? 'Xbox Series X|S (Scarlett / Zen 2 / RDNA 2)' : 'Xbox One / Series Package (unverified)',
      subsystem: 'Xbox Virtual Container (Inspection Only)',
      entryPointRva: null,
      imageBaseHex: null,
      timestampIso: null,
      entropyBitsPerByte: entropy,
      entropyAssessment,
      sections: [],
      detectedStrings: strings,
      findings: [
        { component: 'Package Header Detection', status: 'Supported', detail: `Identified package signature "${ascii4}".` },
        { component: 'DRM / Encryption Unpack', status: 'Unsupported', detail: 'Intentionally unsupported. No DRM bypass or key handling is implemented.' },
        { component: 'Native Windows Execution', status: 'Unsupported', detail: 'Console containers cannot execute directly on Windows.' },
      ],
      limitations: ['GTA6-PC only analyzes unencrypted, legally accessible headers and manifests.'],
      headerDumpHex,
    };
  }

  // 4. JSON Manifest check
  if (buffer.length > 0 && (buffer[0] === 0x7b || fileName.toLowerCase().endsWith('.json'))) {
    try {
      const text = new TextDecoder().decode(buffer);
      const parsed = JSON.parse(text) as Record<string, unknown>;
      return {
        fileName,
        sizeBytes: buffer.length,
        format: 'JSON Manifest',
        magicHex: magicBytes,
        architecture: 'Metadata',
        xboxGenerationGuess: typeof parsed.target === 'string' ? parsed.target : 'Declared in manifest',
        subsystem: `Manifest Keys: ${Object.keys(parsed).slice(0, 6).join(', ')}`,
        entryPointRva: null,
        imageBaseHex: null,
        timestampIso: null,
        entropyBitsPerByte: entropy,
        entropyAssessment,
        sections: [],
        detectedStrings: Object.keys(parsed),
        findings: [
          { component: 'Manifest Parser', status: 'Supported', detail: `Parsed valid JSON with ${Object.keys(parsed).length} top-level fields.` },
          { component: 'Executable Analysis', status: 'Missing Dependency', detail: 'Supply an unencrypted PE binary or shader bytecode for deep inspection.' },
        ],
        limitations: ['Manifest metadata does not verify runtime binary compatibility.'],
        headerDumpHex,
      };
    } catch {
      // fall through to unknown binary
    }
  }

  // 5. PE32 / PE32+ check ("MZ")
  if (buffer.length >= 64 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
    const peOffset = readU32(buffer, 0x3c);
    if (peOffset + 24 <= buffer.length && readU32(buffer, peOffset) === 0x00004550) {
      const machine = readU16(buffer, peOffset + 4);
      const numSections = readU16(buffer, peOffset + 6);
      const timestamp = readU32(buffer, peOffset + 8);
      const optSize = readU16(buffer, peOffset + 20);
      const optOffset = peOffset + 24;
      const magic = optOffset + 2 <= buffer.length ? readU16(buffer, optOffset) : 0;
      const isPe64 = magic === 0x20b;

      const arch: BinaryAnalysisResult['architecture'] =
        machine === 0x8664
          ? 'x86-64 (AMD64)'
          : machine === 0xaa64
            ? 'ARM64'
            : machine === 0x014c
              ? 'x86 (32-bit)'
              : 'Unknown';

      const entryPoint = optOffset + 20 <= buffer.length ? readU32(buffer, optOffset + 16) : 0;
      const subsystemVal = isPe64
        ? readU16(buffer, optOffset + 68)
        : readU16(buffer, optOffset + 68);
      const imageBaseHex = isPe64 && optOffset + 32 <= buffer.length
        ? `0x${readU32(buffer, optOffset + 28).toString(16).padStart(8, '0')}${readU32(buffer, optOffset + 24).toString(16).padStart(8, '0')}`
        : `0x${readU32(buffer, optOffset + 28).toString(16).padStart(8, '0')}`;

      const sections: PeSectionInfo[] = [];
      const secStart = optOffset + optSize;
      const secCount = Math.min(numSections, 32);
      for (let i = 0; i < secCount; i++) {
        const off = secStart + i * 40;
        if (off + 40 > buffer.length) break;
        const nameBytes = buffer.subarray(off, off + 8);
        const name = Array.from(nameBytes)
          .filter((b) => b !== 0)
          .map((b) => String.fromCharCode(b))
          .join('');
        const characteristics = readU32(buffer, off + 36);
        sections.push({
          name: name || `.sec${i}`,
          virtualSize: readU32(buffer, off + 8),
          virtualAddress: readU32(buffer, off + 12),
          rawDataSize: readU32(buffer, off + 16),
          rawDataPtr: readU32(buffer, off + 20),
          characteristics,
          flags: decodeSectionFlags(characteristics),
        });
      }

      const mentionsGameCore = strings.some((s) =>
        /d3d12_xs|xg\.dll|xbox|scarlett|gamecore|xaudio2/i.test(s),
      );
      const mentionsD3D12 = strings.some((s) => /d3d12/i.test(s));

      const findings: BinaryFinding[] = [
        {
          component: 'PE Header Parsing',
          status: 'Supported',
          detail: `${isPe64 ? 'PE32+ (64-bit)' : 'PE32 (32-bit)'} header valid with ${sections.length} parsed sections.`,
        },
        {
          component: 'CPU Architecture',
          status: arch === 'x86-64 (AMD64)' ? 'Supported' : 'Experimental',
          detail: `Detected machine type 0x${machine.toString(16).toUpperCase()} (${arch}).`,
        },
        {
          component: 'Console API Imports',
          status: mentionsGameCore ? 'Experimental' : 'Supported',
          detail: mentionsGameCore
            ? 'Detected Xbox/GameCore references (e.g., d3d12_xs / xg.dll). Requires translation layer.'
            : 'No console-exclusive import strings found in scanned window.',
        },
        {
          component: 'Graphics API Target',
          status: mentionsD3D12 ? 'Experimental' : 'Missing Dependency',
          detail: mentionsD3D12
            ? 'DirectX 12 string reference detected; D3D12_XS extensions require Windows D3D12 mapping.'
            : 'No explicit graphics API reference found in initial 256 KB scan.',
        },
        {
          component: 'Direct Execution Guarantee',
          status: 'Unsupported',
          detail: 'Binary headers alone cannot guarantee Windows runtime compatibility.',
        },
      ];

      return {
        fileName,
        sizeBytes: buffer.length,
        format: isPe64 ? 'PE32+ (64-bit)' : 'PE32 (32-bit)',
        magicHex: magicBytes,
        architecture: arch,
        xboxGenerationGuess:
          subsystemVal === 14 || mentionsGameCore
            ? 'Xbox Series X|S / GameCore (PE64 x86-64)'
            : 'Standard Windows PE Executable (not Xbox console-exclusive)',
        subsystem: decodeSubsystem(subsystemVal),
        entryPointRva: `0x${entryPoint.toString(16).toUpperCase()}`,
        imageBaseHex,
        timestampIso: timestamp > 0 && timestamp < 2147483647 ? new Date(timestamp * 1000).toISOString() : null,
        entropyBitsPerByte: entropy,
        entropyAssessment,
        sections,
        detectedStrings: strings,
        findings,
        limitations: [
          'Static inspection does not execute guest code or bypass OS/console security.',
          'Dynamic import resolution and TLS callbacks require the native Windows loader harness.',
        ],
        headerDumpHex,
      };
    }
  }

  return {
    fileName,
    sizeBytes: buffer.length,
    format: 'Unknown Binary',
    magicHex: magicBytes,
    architecture: 'Unknown',
    xboxGenerationGuess: 'Unidentified — header does not match PE, DXBC/DXIL, SPIR-V, or test XVC magic',
    subsystem: 'Unrecognized',
    entryPointRva: null,
    imageBaseHex: null,
    timestampIso: null,
    entropyBitsPerByte: entropy,
    entropyAssessment,
    sections: [],
    detectedStrings: strings,
    findings: [
      { component: 'Format Identification', status: 'Unsupported', detail: `Unrecognized signature: ${magicBytes || 'empty file'}.` },
      { component: 'Architecture Check', status: 'Missing Dependency', detail: 'Cannot proceed with compatibility translation without valid binary format.' },
    ],
    limitations: ['Supply a valid PE64, DXBC/DXIL, SPIR-V, JSON manifest, or authorized synthetic test file.'],
    headerDumpHex,
  };
}

/** Build legally authored synthetic test fixtures for local analyzer verification. */
export function buildSyntheticPe64Fixture(includeXboxStrings = true): Uint8Array {
  const buf = new Uint8Array(512);
  const view = new DataView(buf.buffer);
  // DOS Header "MZ"
  buf[0] = 0x4d;
  buf[1] = 0x5a;
  view.setUint32(0x3c, 0x80, true); // e_lfanew

  // PE Signature at 0x80
  buf[0x80] = 0x50;
  buf[0x81] = 0x45;
  buf[0x82] = 0x00;
  buf[0x83] = 0x00;
  // COFF header
  view.setUint16(0x84, 0x8664, true); // AMD64
  view.setUint16(0x86, 2, true); // 2 sections
  view.setUint32(0x88, 1735689600, true); // timestamp
  view.setUint16(0x94, 0x70, true); // optional header size (compact synthetic)

  // Optional header PE32+
  const opt = 0x98;
  view.setUint16(opt, 0x020b, true); // PE32+
  view.setUint32(opt + 16, 0x1000, true); // Entry point RVA
  view.setUint32(opt + 24, 0x40000000, true); // ImageBase low
  view.setUint32(opt + 28, 0x00000001, true); // ImageBase high
  view.setUint16(opt + 68, includeXboxStrings ? 14 : 2, true); // Subsystem: 14 Xbox / 2 WinGUI

  // Section 1: .text
  const sec1 = opt + 0x70;
  '.text'.split('').forEach((ch, idx) => (buf[sec1 + idx] = ch.charCodeAt(0)));
  view.setUint32(sec1 + 8, 0x4200, true);
  view.setUint32(sec1 + 12, 0x1000, true);
  view.setUint32(sec1 + 16, 0x4400, true);
  view.setUint32(sec1 + 20, 0x200, true);
  view.setUint32(sec1 + 36, 0x60000020, true);

  // Section 2: .rdata
  const sec2 = sec1 + 40;
  '.rdata'.split('').forEach((ch, idx) => (buf[sec2 + idx] = ch.charCodeAt(0)));
  view.setUint32(sec2 + 8, 0x1800, true);
  view.setUint32(sec2 + 12, 0x6000, true);
  view.setUint32(sec2 + 16, 0x1a00, true);
  view.setUint32(sec2 + 20, 0x4600, true);
  view.setUint32(sec2 + 36, 0x40000040, true);

  // ASCII string references in trailing data
  const strPayload = includeXboxStrings
    ? 'SYNTHETIC_TEST_ONLY d3d12_xs.dll xg.dll xaudio2_9.dll SCARLETT_ZEN2'
    : 'SYNTHETIC_TEST_ONLY d3d12.dll dxgi.dll kernel32.dll';
  for (let i = 0; i < strPayload.length && 0x180 + i < buf.length; i++) {
    buf[0x180 + i] = strPayload.charCodeAt(i);
  }
  return buf;
}

export function buildSyntheticDxilFixture(): Uint8Array {
  const buf = new Uint8Array(128);
  const view = new DataView(buf.buffer);
  // "DXBC"
  buf[0] = 0x44;
  buf[1] = 0x58;
  buf[2] = 0x42;
  buf[3] = 0x43;
  view.setUint32(28, 4, true); // 4 chunks
  const marker = 'DXIL RDEF ISGN OSGN SYNTHETIC_SM6_5_SHADER';
  for (let i = 0; i < marker.length && 40 + i < buf.length; i++) {
    buf[40 + i] = marker.charCodeAt(i);
  }
  return buf;
}
