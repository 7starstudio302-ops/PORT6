export type NavSectionId =
  | 'dashboard'
  | 'analyzer'
  | 'compatibility'
  | 'shader-compiler'
  | 'graphics-translator'
  | 'cpu-compatibility'
  | 'vram-manager'
  | 'texture-upscaler'
  | 'optimizer'
  | 'autosave'
  | 'crash-recovery'
  | 'hardware'
  | 'diagnostics'
  | 'settings'
  | 'about';

export interface NavItem {
  id: NavSectionId;
  label: string;
  group: 'Overview' | 'Compatibility' | 'Graphics & Memory' | 'System & Tools';
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Home Dashboard', group: 'Overview', description: 'Live hardware overview, frame-time sampling, and active optimization profile' },
  { id: 'analyzer', label: 'Game Analyzer', group: 'Compatibility', description: 'Binary format, PE64/Xbox header, architecture, and entropy analyzer' },
  { id: 'compatibility', label: 'Game Compatibility', group: 'Compatibility', description: 'Subsystem compatibility matrix and known architecture limitations' },
  { id: 'cpu-compatibility', label: 'CPU Compatibility', group: 'Compatibility', description: 'Xbox Zen 2 vs host x86-64 ISA coverage and ABI instruction analysis' },
  { id: 'shader-compiler', label: 'Shader Compiler', group: 'Graphics & Memory', description: 'HLSL parsing, IR lowering, validation, GLSL/SPIR-V translation, and cache' },
  { id: 'graphics-translator', label: 'Graphics Translator', group: 'Graphics & Memory', description: 'DX12, DX11, and Vulkan format mappings, PSO validation, and mip sizing' },
  { id: 'vram-manager', label: 'VRAM Manager', group: 'Graphics & Memory', description: '4–16 GB memory-budget profiles and Ultra Low VRAM streaming control' },
  { id: 'texture-upscaler', label: 'AI Texture Upscaler', group: 'Graphics & Memory', description: '2x/4x upscaling with sharpening, denoising, and normal-map protection' },
  { id: 'optimizer', label: 'Performance Optimizer', group: 'System & Tools', description: 'Hardware-aware preset engine targeting stable 25–30 FPS pacing' },
  { id: 'autosave', label: 'Autosave Manager', group: 'System & Tools', description: 'Atomic checkpoints, SHA-256 verification, and backup generation recovery' },
  { id: 'crash-recovery', label: 'Crash Recovery', group: 'System & Tools', description: 'Anomaly log, subsystem health checks, and reproducible bug reports' },
  { id: 'hardware', label: 'Hardware Information', group: 'System & Tools', description: 'Combined host OS, WebGL GPU, memory, storage, and gamepad inspection' },
  { id: 'diagnostics', label: 'Diagnostics', group: 'System & Tools', description: 'Automated unit and subsystem verification runner with exported reports' },
  { id: 'settings', label: 'Settings', group: 'System & Tools', description: 'Backend preferences, shader cache control, and configuration import/export' },
  { id: 'about', label: 'About', group: 'System & Tools', description: 'Engineering disclosure, repository browser, and release artifacts' },
];

export type SupportStatus = 'Supported' | 'Experimental' | 'Missing Dependency' | 'Unsupported';

export type VramProfileId = '4GB' | '8GB' | '12GB' | '16GB' | 'AUTO';

export type GraphicsBackend = 'DX12' | 'DX11' | 'Vulkan';

export type UpscalingTech = 'Native' | 'FSR' | 'DLSS' | 'XeSS' | 'DRS';

export interface HostHardwareInfo {
  source: 'server+browser' | 'browser-only';
  platform: string;
  arch: string;
  osRelease: string;
  cpuModel: string;
  cpuCores: number;
  logicalThreads: number;
  totalRamBytes: number;
  freeRamBytes: number;
  loadAvg: number[];
  uptimeSeconds: number;
  nodeVersion: string;
  gpuVendor: string;
  gpuRenderer: string;
  webglVersion: string;
  maxTextureSize: number;
  maxAnisotropy: number;
  estimatedVramGB: number;
  vramDetectionMethod: 'webgl-tier-estimate' | 'device-memory-heuristic' | 'manual';
  vramDetectionNote: string;
  sharedMemoryNote: string;
  storageQuotaGB: number | null;
  storageUsageGB: number | null;
  dx12Indicator: string;
  vulkanIndicator: string;
  gpuTemperatureC: number | null;
  gpuTempNote: string;
  connectedGamepads: string[];
  screenResolution: string;
  devicePixelRatio: number;
}

export interface DiagnosticLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  module: string;
  message: string;
  details?: string;
}

export interface OptimizationProfile {
  generatedAt: string;
  hardwareSummary: string;
  vramProfile: VramProfileId;
  ultraLowVram: boolean;
  effectiveVramBudgetMB: number;
  detectedVramMB: number;
  exceedsHardware: boolean;
  graphicsBackend: GraphicsBackend;
  upscaling: UpscalingTech;
  upscalingNote: string;
  sharpening: number;
  targetFpsRange: string;
  targetFpsNote: string;
  renderScalePercent: number;
  textureQuality: 'Low' | 'Medium' | 'High' | 'Ultra';
  shadowQuality: 'Low' | 'Medium' | 'High' | 'Ultra';
  reflectionQuality: 'Low' | 'Medium' | 'High' | 'Ultra';
  geometryStreaming: 'Conservative' | 'Balanced' | 'Aggressive';
  shaderCacheMB: number;
  textureStreamingMB: number;
  textureCacheMB: number;
  mipBias: number;
  unloadingPolicy: 'Aggressive' | 'Adaptive' | 'Standard';
  backgroundMemLimitMB: number;
  framePacingCap: number;
  warnings: string[];
}

export interface PlatformSettings {
  autosaveIntervalSeconds: number;
  saveOnExit: boolean;
  maxBackupGenerations: number;
  saveDirectory: string;
  defaultVramProfile: VramProfileId;
  ultraLowVram: boolean;
  preferredBackend: GraphicsBackend;
  preferredUpscaling: UpscalingTech;
  sharpeningStrength: number;
  enableShaderCache: boolean;
  enableCrashCheckpoints: boolean;
  enableHighContrastLabels: boolean;
}

export const DEFAULT_SETTINGS: PlatformSettings = {
  autosaveIntervalSeconds: 180,
  saveOnExit: true,
  maxBackupGenerations: 6,
  saveDirectory: '%LOCALAPPDATA%\\GTA6-PC\\Saves',
  defaultVramProfile: 'AUTO',
  ultraLowVram: false,
  preferredBackend: 'DX12',
  preferredUpscaling: 'DRS',
  sharpeningStrength: 35,
  enableShaderCache: true,
  enableCrashCheckpoints: true,
  enableHighContrastLabels: false,
};
