import type { AnalyzedFile, GameProfile, SupportStatus } from '../types';
import { fnv1aHash } from './shaderEngine';

export function computeShannonEntropy(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  const freq = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i++) freq[bytes[i]]++;
  let entropy = 0;
  const len = bytes.length;
  for (let i = 0; i < 256; i++) {
    if (freq[i] === 0) continue;
    const p = freq[i] / len;
    entropy -= p * Math.log2(p);
  }
  return Number(entropy.toFixed(2));
}

export function classifyFileBytes(
  name: string,
  path: string,
  sizeBytes: number,
  sampleBytes: Uint8Array
): AnalyzedFile {
  const ext = name.includes('.') ? '.' + name.split('.').pop()!.toLowerCase() : '';
  const magicHex = Array.from(sampleBytes.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
  const ascii4 =
    sampleBytes.length >= 4
      ? String.fromCharCode(sampleBytes[0], sampleBytes[1], sampleBytes[2], sampleBytes[3])
      : '';
  const entropy = computeShannonEntropy(sampleBytes);
  const hashPreview = fnv1aHash(`${name}:${sizeBytes}:${magicHex}`);

  let category: AnalyzedFile['category'] = 'Unknown';
  let detectedFormat = 'Generic Binary';
  let status: SupportStatus = 'Research';
  let notes = 'Inspected read-only.';
  const dependencies: string[] = [];

  if (ascii4 === 'XBEH' || ext === '.xbe') {
    category = 'Executable';
    detectedFormat = 'Original Xbox XBE';
    status = 'Partial';
    notes = 'x86-32 Xbox executable header identified.';
    dependencies.push('xboxkrnl.exe (ordinal shim)', 'NV2A D3D8L runtime');
  } else if (ascii4 === 'XEX2' || ext === '.xex') {
    category = 'Executable';
    detectedFormat = 'Xbox 360 XEX2';
    status = 'Experimental';
    notes = 'PowerPC 64 big-endian executable container.';
    dependencies.push('xboxkrnl.xex', 'xam.xex', 'Xenos translator');
  } else if ((sampleBytes[0] === 0x4d && sampleBytes[1] === 0x5a) || ext === '.exe' || ext === '.dll') {
    category = 'Executable';
    detectedFormat = 'PE/COFF Executable';
    status = 'Implemented';
    notes = 'Windows/GDK PE image header inspected.';
    dependencies.push('d3d12.dll / vulkan-1.dll', 'xgameplatform (if GDK)');
  } else if (ascii4 === 'DXBC' || ext === '.cso' || ext === '.dxbc') {
    category = 'Shader';
    detectedFormat = 'DXBC Shader Bytecode';
    status = 'Implemented';
    notes = 'Shader container ready for translation inspection.';
  } else if (
    sampleBytes.length >= 4 &&
    ((sampleBytes[0] | (sampleBytes[1] << 8) | (sampleBytes[2] << 16) | (sampleBytes[3] << 24)) >>> 0) === 0x07230203
  ) {
    category = 'Shader';
    detectedFormat = 'Vulkan SPIR-V Module';
    status = 'Implemented';
    notes = 'Native SPIR-V shader binary detected.';
  } else if (['.hlsl', '.glsl', '.xvu', '.xpu', '.fx', '.spv'].includes(ext)) {
    category = 'Shader';
    detectedFormat = ext === '.xvu' || ext === '.xpu' ? 'Xbox Shader Program' : 'Shader Source / IR';
    status = 'Implemented';
    notes = 'Eligible for Shader Compiler ingestion.';
  } else if (ascii4 === 'DDS ' || ext === '.dds') {
    category = 'Texture';
    detectedFormat = 'DirectDraw Surface (DDS)';
    status = 'Implemented';
    notes = 'Standard BCn/uncompressed texture container.';
  } else if (ascii4 === 'XPR2' || ext === '.xpr') {
    category = 'Texture';
    detectedFormat = 'Xbox Packed Resource (XPR2)';
    status = 'Partial';
    notes = 'Requires big-endian header parse & detile pass.';
  } else if (['.png', '.jpg', '.jpeg', '.tga', '.bmp'].includes(ext)) {
    category = 'Texture';
    detectedFormat = `${ext.slice(1).toUpperCase()} Image`;
    status = 'Implemented';
    notes = 'Directly readable PC image format.';
  } else if (['.glb', '.gltf', '.fbx', '.obj', '.mesh'].includes(ext)) {
    category = 'Model';
    detectedFormat = `${ext.slice(1).toUpperCase()} 3D Mesh`;
    status = 'Implemented';
    notes = 'Compatible 3D geometry asset.';
  } else if (['.xma', '.xma2'].includes(ext)) {
    category = 'Audio';
    detectedFormat = 'Xbox Media Audio (XMA)';
    status = 'Partial';
    notes = 'Requires clean-room XMA/PCM decoder layer.';
  } else if (['.wav', '.ogg', '.flac', '.fsb', '.bnk'].includes(ext)) {
    category = 'Audio';
    detectedFormat = `${ext.slice(1).toUpperCase()} Audio Bank`;
    status = 'Implemented';
    notes = 'Standard PC/middleware audio container.';
  } else if (['.con', '.live', '.pirs', '.stfs'].includes(ext) || ['CON ', 'LIVE', 'PIRS'].includes(ascii4)) {
    category = 'Archive';
    detectedFormat = 'Xbox STFS Package';
    status = 'Experimental';
    notes = 'Signed container inspected read-only; no DRM bypass performed.';
  } else if (['.iso', '.xiso', '.zip', '.pak', '.wad', '.bin'].includes(ext)) {
    category = 'Archive';
    detectedFormat = `${ext.slice(1).toUpperCase()} Archive`;
    status = 'Partial';
    notes = 'Container detected; read-only listing mode active.';
  } else if (['.json', '.xml', '.ini', '.cfg', '.txt', '.md'].includes(ext)) {
    category = 'Config';
    detectedFormat = `${ext.slice(1).toUpperCase()} Text Config`;
    status = 'Implemented';
    notes = 'Human-readable configuration or manifest.';
  }

  const likelyEncrypted = entropy >= 7.85 && sizeBytes >= 256 && category !== 'Texture' && category !== 'Audio';
  if (likelyEncrypted) {
    status = 'Unsupported';
    notes = 'High Shannon entropy suggests compression or encryption. XBOX2PC refuses DRM/encryption bypass.';
  }

  return {
    id: `f_${hashPreview}_${Math.random().toString(36).slice(2, 6)}`,
    path,
    name,
    sizeBytes,
    extension: ext || '(none)',
    category,
    detectedFormat,
    magicHex: magicHex || '00 00',
    entropy,
    likelyEncrypted,
    status,
    notes,
    dependencies,
    hashPreview,
  };
}

export function summarizeFiles(files: AnalyzedFile[]): GameProfile['summary'] {
  const counts = {
    executables: 0,
    shaders: 0,
    textures: 0,
    models: 0,
    audio: 0,
    archives: 0,
    encryptedFlags: 0,
  };
  let score = 0;

  files.forEach((f) => {
    if (f.category === 'Executable') counts.executables++;
    if (f.category === 'Shader') counts.shaders++;
    if (f.category === 'Texture') counts.textures++;
    if (f.category === 'Model') counts.models++;
    if (f.category === 'Audio') counts.audio++;
    if (f.category === 'Archive') counts.archives++;
    if (f.likelyEncrypted) counts.encryptedFlags++;

    if (f.status === 'Implemented') score += 1;
    else if (f.status === 'Partial') score += 0.65;
    else if (f.status === 'Experimental') score += 0.35;
  });

  const compatibilityPct = files.length > 0 ? Math.round((score / files.length) * 100) : 0;
  return { ...counts, compatibilityPct };
}

export function generateCompatibilityReportMarkdown(profile: GameProfile): string {
  const lines: string[] = [
    `# XBOX2PC Compatibility Report — ${profile.title}`,
    ``,
    `- **Generation**: ${profile.generation}`,
    `- **CPU Architecture**: ${profile.architecture}`,
    `- **Preferred PC Backend**: ${profile.preferredBackend}`,
    `- **Overall Status**: ${profile.compatibility} (${profile.summary.compatibilityPct}% asset readiness)`,
    `- **Last Analyzed**: ${profile.lastAnalyzed}`,
    `- **Read-Only Policy**: Verified (no game files modified, no DRM bypassed)`,
    ``,
    `## Inventory Summary`,
    `| Category | Count |`,
    `| --- | ---: |`,
    `| Executables | ${profile.summary.executables} |`,
    `| Shaders | ${profile.summary.shaders} |`,
    `| Textures | ${profile.summary.textures} |`,
    `| Models | ${profile.summary.models} |`,
    `| Audio | ${profile.summary.audio} |`,
    `| Archives | ${profile.summary.archives} |`,
    `| Encrypted / High-Entropy Flags | ${profile.summary.encryptedFlags} |`,
    ``,
    `## Inspected Files`,
    `| Path | Format | Entropy | Status | Notes |`,
    `| --- | --- | ---: | --- | --- |`,
  ];

  profile.files.forEach((f) => {
    lines.push(`| ${f.path} | ${f.detectedFormat} | ${f.entropy.toFixed(2)} | ${f.status} | ${f.notes} |`);
  });

  return lines.join('\n');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
