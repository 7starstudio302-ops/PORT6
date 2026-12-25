import type { AppSettings, GameProfile, ShaderStage } from '../types';
import { summarizeFiles } from '../engines/fileAnalyzer';

export interface SampleShader {
  id: string;
  name: string;
  dialect: string;
  stage: ShaderStage;
  description: string;
  source: string;
}

export const SAMPLE_SHADERS: SampleShader[] = [
  {
    id: 'vs-durango-mvp',
    name: 'Durango MVP Vertex Transform',
    dialect: 'Xbox DXBC-Compatible IR',
    stage: 'vertex',
    description: 'Standard row-major model-view-projection vertex shader with FMA optimization opportunities.',
    source: `vs_5_0
dcl_constantbuffer cb0[4]
dcl_input v0, POSITION
dcl_input v1, NORMAL
dcl_input v2, TEXCOORD0
dcl_output o0, SV_POSITION
dcl_output o1, TEXCOORD0
dcl_temps 4
mov r0, v0
mul r1, r0.x, cb0[0]
add r1, r1, cb0[1]
mul r2, r0.y, cb0[2]
add r1, r1, r2
mov r1, r1
mul r3, r1, l(1.0)
mov o0, r3
mov o1, v2
ret`,
  },
  {
    id: 'ps-xenos-lighting',
    name: 'Xenos PBR Surface + Unsupported MemExport',
    dialect: 'Xbox 360 Xenos IR',
    stage: 'pixel',
    description: 'Pixel shader sampling diffuse albedo and demonstrating unsupported Xenos memexport/kill_gt diagnostics.',
    source: `ps_xenos
dcl_constantbuffer cb0[4]
dcl_resource Texture2D t0
dcl_sampler s0
dcl_input v0, TEXCOORD0
dcl_input v1, NORMAL
dcl_output o0, SV_TARGET0
dcl_temps 4
sample r0, v0, t0, s0
dp3_sat r1.x, v1, cb0[0]
mul r2, r0, r1.x
add r2, r2, cb0[1]
kill_gt r0.w, l(0.05)
memexport r2, cb0[2]
mov o0, r2
ret`,
  },
  {
    id: 'cs-scarlett-wave',
    name: 'Scarlett Wave64 Compute Reduction',
    dialect: 'Durango/Scarlett Wave IR',
    stage: 'compute',
    description: 'Compute reduction using wave active sum plus console-specific gds_add / wave_mbcnt checks.',
    source: `cs_6_0
dcl_thread_group 64, 1, 1
dcl_uav u0
dcl_temps 4
ld_structured r0, u0, v0.x
wave_sum r1, r0
wave_mbcnt r2, r1
gds_add r2, r1
store_structured r1, u0, v0.x
sync_uglobal
ret`,
  },
  {
    id: 'ps-nv2a-combiner',
    name: 'Original Xbox NV2A Texture Combiner',
    dialect: 'Original Xbox NV2A IR',
    stage: 'pixel',
    description: 'Illustrates fixed-function texm3x3 lowering diagnostic and standard diffuse blend.',
    source: `ps_nv2a
dcl_resource Texture2D t0
dcl_sampler s0
dcl_input v0, TEXCOORD0
dcl_input v1, COLOR0
dcl_output o0, SV_TARGET0
dcl_temps 3
texld r0, v0, t0, s0
texm3x3 r1, v0, t0
mul r2, r0, v1
sat r2, r2
mov o0, r2
ret`,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  defaultBackend: 'Direct3D 12',
  defaultOptLevel: 'O1',
  shaderCacheEnabled: true,
  readOnlyInspection: true,
  strictDrmRefusal: true,
  autoCompileOnSelect: true,
  defaultResolution: '1920x1080',
  targetFrameRate: 60,
  enableTraceLogging: true,
  maxLogEntries: 250,
  controllerDeadzone: 0.12,
};

function makeSeedFiles(
  prefix: string,
  execName: string,
  execFmt: string,
  execStatus: GameProfile['compatibility'],
  shaderExt: string,
  audioExt: string,
  archiveName: string
): GameProfile['files'] {
  return [
    {
      id: `${prefix}_exe`,
      path: `${prefix}/${execName}`,
      name: execName,
      sizeBytes: 4_812_288,
      extension: '.' + execName.split('.').pop(),
      category: 'Executable',
      detectedFormat: execFmt,
      magicHex: execName.endsWith('.xbe') ? '58 42 45 48 00 00 00 00' : execName.endsWith('.xex') ? '58 45 58 32 00 00 00 01' : '4D 5A 90 00 03 00 00 00',
      entropy: 6.12,
      likelyEncrypted: false,
      status: execStatus,
      notes: 'Clean homebrew test header inspected read-only.',
      dependencies: execName.endsWith('.xbe') ? ['xboxkrnl.exe', 'NV2A D3D8L'] : execName.endsWith('.xex') ? ['xboxkrnl.xex', 'Xenos GPU'] : ['d3d12.dll', 'xgameplatform'],
      hashPreview: '8f4a21c9',
    },
    {
      id: `${prefix}_vs`,
      path: `${prefix}/shaders/main_vs${shaderExt}`,
      name: `main_vs${shaderExt}`,
      sizeBytes: 18_432,
      extension: shaderExt,
      category: 'Shader',
      detectedFormat: 'Shader IR / Bytecode',
      magicHex: '44 58 42 43 1A 2B 3C 4D',
      entropy: 5.44,
      likelyEncrypted: false,
      status: 'Implemented',
      notes: 'Compatible with DX12/DX11/Vulkan shader translation backend.',
      dependencies: [],
      hashPreview: '2c7b1104',
    },
    {
      id: `${prefix}_ps`,
      path: `${prefix}/shaders/lighting_ps${shaderExt}`,
      name: `lighting_ps${shaderExt}`,
      sizeBytes: 24_064,
      extension: shaderExt,
      category: 'Shader',
      detectedFormat: 'Shader IR / Bytecode',
      magicHex: '44 58 42 43 5E 6F 7A 8B',
      entropy: 5.81,
      likelyEncrypted: false,
      status: 'Implemented',
      notes: 'Sampled texture lighting pass validated.',
      dependencies: ['albedo.dds'],
      hashPreview: 'a90e331f',
    },
    {
      id: `${prefix}_tex`,
      path: `${prefix}/textures/albedo.dds`,
      name: 'albedo.dds',
      sizeBytes: 2_097_152,
      extension: '.dds',
      category: 'Texture',
      detectedFormat: 'DirectDraw Surface (DDS)',
      magicHex: '44 44 53 20 7C 00 00 00',
      entropy: 6.45,
      likelyEncrypted: false,
      status: 'Implemented',
      notes: 'BC7/DXT texture ready for detile check.',
      dependencies: [],
      hashPreview: 'd42f8831',
    },
    {
      id: `${prefix}_mdl`,
      path: `${prefix}/models/arena.gltf`,
      name: 'arena.gltf',
      sizeBytes: 842_000,
      extension: '.gltf',
      category: 'Model',
      detectedFormat: 'GLTF 3D Mesh',
      magicHex: '7B 0A 20 20 22 61 73 73',
      entropy: 4.92,
      likelyEncrypted: false,
      status: 'Implemented',
      notes: 'Standard triangle geometry asset.',
      dependencies: ['albedo.dds'],
      hashPreview: '6e11ab02',
    },
    {
      id: `${prefix}_aud`,
      path: `${prefix}/audio/theme${audioExt}`,
      name: `theme${audioExt}`,
      sizeBytes: 1_536_000,
      extension: audioExt,
      category: 'Audio',
      detectedFormat: audioExt === '.xma' ? 'Xbox Media Audio (XMA)' : 'WAV PCM Audio',
      magicHex: audioExt === '.xma' ? '52 49 46 46 24 00 00 00' : '52 49 46 46 00 88 17 00',
      entropy: 6.72,
      likelyEncrypted: false,
      status: audioExt === '.xma' ? 'Partial' : 'Implemented',
      notes: audioExt === '.xma' ? 'Requires XMA software decoding.' : 'Native PCM stream.',
      dependencies: [],
      hashPreview: '3f09cc7e',
    },
    {
      id: `${prefix}_arc`,
      path: `${prefix}/data/${archiveName}`,
      name: archiveName,
      sizeBytes: 12_400_000,
      extension: '.' + archiveName.split('.').pop(),
      category: 'Archive',
      detectedFormat: 'Game Data Archive',
      magicHex: '50 4B 03 04 14 00 00 00',
      entropy: 7.12,
      likelyEncrypted: false,
      status: 'Partial',
      notes: 'Mounted read-only without modification.',
      dependencies: [],
      hashPreview: 'b192ee40',
    },
  ];
}

const arenaFiles = makeSeedFiles(
  'vector_arena_homebrew',
  'vector_arena.xbe',
  'Original Xbox XBE',
  'Partial',
  '.xpu',
  '.wav',
  'assets.pak'
);
const orbitalFiles = makeSeedFiles(
  'orbital_core_gdk',
  'orbital_core.exe',
  'PE/COFF Executable',
  'Implemented',
  '.dxbc',
  '.wav',
  'shaders_cache.zip'
);
const voxelFiles = makeSeedFiles(
  'voxel_canyon_x360',
  'voxel_canyon.xex',
  'Xbox 360 XEX2',
  'Experimental',
  '.xpu',
  '.xma',
  'terrain.pak'
);
const audioFiles = makeSeedFiles(
  'acoustic_scope_vk',
  'acoustic_scope.exe',
  'PE/COFF Executable',
  'Implemented',
  '.hlsl',
  '.wav',
  'samples.zip'
);

export const SEED_GAMES: GameProfile[] = [
  {
    id: 'game_vector_arena',
    title: 'Vector Arena (OpenXDK Test)',
    generation: 'Original Xbox (NV2A)',
    architecture: 'x86 (Pentium III)',
    sourceType: 'Homebrew Sample',
    coverImage: '/src/assets/images/homebrew_vector_arena_1798208796992.jpg',
    preferredBackend: 'Direct3D 11',
    resolutionScale: '2x (1440p)',
    vsync: true,
    shaderCacheEnabled: true,
    cpuMode: 'Hybrid Analysis',
    controllerProfile: 'XInput Standard',
    compatibility: 'Partial',
    lastAnalyzed: '2026-12-24 18:10',
    totalSizeBytes: arenaFiles.reduce((s, f) => s + f.sizeBytes, 0),
    files: arenaFiles,
    summary: summarizeFiles(arenaFiles),
    notes: 'Lawful homebrew geometry & NV2A register combiner regression suite.',
  },
  {
    id: 'game_orbital_core',
    title: 'Orbital Core PBR (GDK Sample)',
    generation: 'Xbox Series X|S (Scarlett)',
    architecture: 'x86-64 (Zen 2)',
    sourceType: 'Homebrew Sample',
    coverImage: '/src/assets/images/homebrew_orbital_core_1798208795890.jpg',
    preferredBackend: 'Direct3D 12',
    resolutionScale: '2x (1440p)',
    vsync: true,
    shaderCacheEnabled: true,
    cpuMode: 'Native Thunk (x86-64)',
    controllerProfile: 'XInput Standard',
    compatibility: 'Implemented',
    lastAnalyzed: '2026-12-24 19:42',
    totalSizeBytes: orbitalFiles.reduce((s, f) => s + f.sizeBytes, 0),
    files: orbitalFiles,
    summary: summarizeFiles(orbitalFiles),
    notes: 'Clean-room DX12U shader translation, bindless descriptor & Wave64 benchmark.',
  },
  {
    id: 'game_voxel_canyon',
    title: 'Voxel Canyon (Xenos Test)',
    generation: 'Xbox 360 (Xenos)',
    architecture: 'PowerPC 64 (Xenon)',
    sourceType: 'Homebrew Sample',
    coverImage: '/src/assets/images/homebrew_voxel_terrain_1798208796980.jpg',
    preferredBackend: 'Vulkan 1.3',
    resolutionScale: '1.5x (1080p)',
    vsync: true,
    shaderCacheEnabled: true,
    cpuMode: 'Interpreter',
    controllerProfile: 'XInput Standard',
    compatibility: 'Experimental',
    lastAnalyzed: '2026-12-23 14:25',
    totalSizeBytes: voxelFiles.reduce((s, f) => s + f.sizeBytes, 0),
    files: voxelFiles,
    summary: summarizeFiles(voxelFiles),
    notes: 'Validates big-endian XEX2 header inspection, EDRAM resolve mapping, and SPIR-V export.',
  },
  {
    id: 'game_acoustic_scope',
    title: 'Acoustic Scope DSP (Audio Test)',
    generation: 'Xbox One (Durango)',
    architecture: 'x86-64 (Jaguar)',
    sourceType: 'Homebrew Sample',
    coverImage: '/src/assets/images/homebrew_audio_wave_1798208799252.jpg',
    preferredBackend: 'Direct3D 12',
    resolutionScale: '1x Native',
    vsync: true,
    shaderCacheEnabled: true,
    cpuMode: 'Native Thunk (x86-64)',
    controllerProfile: 'XInput Standard',
    compatibility: 'Implemented',
    lastAnalyzed: '2026-12-22 11:05',
    totalSizeBytes: audioFiles.reduce((s, f) => s + f.sizeBytes, 0),
    files: audioFiles,
    summary: summarizeFiles(audioFiles),
    notes: 'Verifies compute shader audio waveforms and PCM/WASAPI buffer timing contracts.',
  },
];
