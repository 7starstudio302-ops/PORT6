export type PageId =
  | 'dashboard'
  | 'import'
  | 'analyzer'
  | 'shaders'
  | 'graphics'
  | 'cpu'
  | 'system'
  | 'library'
  | 'performance'
  | 'settings'
  | 'console';

export type SupportStatus = 'Implemented' | 'Partial' | 'Experimental' | 'Unsupported' | 'Research';

export type XboxGeneration = 'Original Xbox (NV2A)' | 'Xbox 360 (Xenos)' | 'Xbox One (Durango)' | 'Xbox Series X|S (Scarlett)';

export type GraphicsBackend = 'Direct3D 12' | 'Direct3D 11' | 'Vulkan 1.3';

export type ShaderStage = 'vertex' | 'pixel' | 'compute' | 'geometry';

export type ShaderOptLevel = 'O0' | 'O1' | 'O2';

export type LogLevel = 'info' | 'warn' | 'error' | 'success' | 'debug';

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  subsystem: 'Shader' | 'Graphics' | 'CPU' | 'Analyzer' | 'System' | 'Hardware' | 'Bench' | 'Runtime';
  message: string;
  detail?: string;
}

export interface ShaderDiagnostic {
  line: number;
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  remediation?: string;
}

export interface ParsedShaderInstruction {
  line: number;
  raw: string;
  opcode: string;
  modifiers: string[];
  dest?: string;
  sources: string[];
  category: 'ALU' | 'Texture' | 'Flow' | 'Memory' | 'Export' | 'Wave' | 'Declaration' | 'Unsupported';
  supported: boolean;
  cycles: number;
  note?: string;
}

export interface ShaderResource {
  kind: 'cbuffer' | 'texture' | 'sampler' | 'uav' | 'input' | 'output';
  name: string;
  slot: string;
  dataType: string;
  semantic?: string;
}

export interface ShaderTranslationResult {
  hash: string;
  stage: ShaderStage;
  sourceDialect: string;
  targetBackend: GraphicsBackend;
  optLevel: ShaderOptLevel;
  instructions: ParsedShaderInstruction[];
  resources: ShaderResource[];
  diagnostics: ShaderDiagnostic[];
  translatedCode: string;
  spirvHexPreview?: string;
  spirvBytes?: number[];
  stats: {
    totalInstructions: number;
    supportedCount: number;
    unsupportedCount: number;
    aluOps: number;
    textureOps: number;
    tempRegisters: number;
    estimatedCycles: number;
    optimizationsApplied: string[];
    compileTimeMs: number;
  };
  validationPassed: boolean;
  cacheHit: boolean;
  timestamp: string;
}

export interface ShaderCacheRecord {
  key: string;
  hash: string;
  name: string;
  stage: ShaderStage;
  targetBackend: GraphicsBackend;
  optLevel: ShaderOptLevel;
  sizeBytes: number;
  unsupportedCount: number;
  validationPassed: boolean;
  createdAt: string;
  hits: number;
}

export interface AnalyzedFile {
  id: string;
  path: string;
  name: string;
  sizeBytes: number;
  extension: string;
  category: 'Executable' | 'Shader' | 'Texture' | 'Model' | 'Audio' | 'Archive' | 'Config' | 'Unknown';
  detectedFormat: string;
  magicHex: string;
  entropy: number;
  likelyEncrypted: boolean;
  status: SupportStatus;
  notes: string;
  dependencies: string[];
  hashPreview: string;
}

export interface GameProfile {
  id: string;
  title: string;
  generation: XboxGeneration;
  architecture: 'x86 (Pentium III)' | 'PowerPC 64 (Xenon)' | 'x86-64 (Jaguar)' | 'x86-64 (Zen 2)';
  sourceType: 'Homebrew Sample' | 'Local Directory Scan' | 'Binary Inspection';
  coverImage?: string;
  preferredBackend: GraphicsBackend;
  resolutionScale: '1x Native' | '1.5x (1080p)' | '2x (1440p)' | '3x (4K)';
  vsync: boolean;
  shaderCacheEnabled: boolean;
  cpuMode: 'Interpreter' | 'Hybrid Analysis' | 'Native Thunk (x86-64)';
  controllerProfile: string;
  compatibility: SupportStatus;
  lastAnalyzed: string;
  totalSizeBytes: number;
  files: AnalyzedFile[];
  summary: {
    executables: number;
    shaders: number;
    textures: number;
    models: number;
    audio: number;
    archives: number;
    encryptedFlags: number;
    compatibilityPct: number;
  };
  notes: string;
}

export interface HardwareProfile {
  cpuModel: string;
  cpuCores: number;
  gpuModel: string;
  gpuVendor: string;
  ramGb: number;
  vramGb: number;
  directXVersion: string;
  vulkanSupport: string;
  gpuDriver: string;
  windowsVersion: string;
  maxTextureSize: number;
  screenResolution: string;
  detectionSource: 'Browser Probe' | 'Manual Override';
  isSandboxedFields: string[];
}

export interface AppSettings {
  defaultBackend: GraphicsBackend;
  defaultOptLevel: ShaderOptLevel;
  shaderCacheEnabled: boolean;
  readOnlyInspection: boolean;
  strictDrmRefusal: boolean;
  autoCompileOnSelect: boolean;
  defaultResolution: string;
  targetFrameRate: number;
  enableTraceLogging: boolean;
  maxLogEntries: number;
  controllerDeadzone: number;
}

export interface BenchmarkResult {
  id: string;
  name: string;
  category: 'Shader' | 'Binary' | 'Graphics' | 'Analyzer';
  iterations: number;
  totalMs: number;
  avgMs: number;
  opsPerSec: number;
  timestamp: string;
}
