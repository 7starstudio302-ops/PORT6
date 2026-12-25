import type { GraphicsBackend, HardwareProfile } from '../types';

export interface GraphicsRecommendation {
  backend: GraphicsBackend;
  resolutionScale: '1x Native' | '1.5x (1080p)' | '2x (1440p)' | '3x (4K)';
  targetFps: number;
  shaderOpt: 'O1' | 'O2';
  asyncCompute: boolean;
  rationale: string;
}

export function detectBrowserHardware(): HardwareProfile {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const cpuCores = nav?.hardwareConcurrency || 8;
  const ramGb = nav?.deviceMemory || 0;
  let gpuModel = 'Unavailable (WebGL disabled)';
  let gpuVendor = 'Unknown';
  let maxTextureSize = 0;

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      const gl =
        (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
      if (gl) {
        maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          gpuVendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || 'Unknown');
          gpuModel = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'Standard WebGL Device');
        } else {
          gpuModel = String(gl.getParameter(gl.RENDERER) || 'Standard WebGL Device');
          gpuVendor = String(gl.getParameter(gl.VENDOR) || 'Unknown');
        }
      }
    } catch {
      gpuModel = 'Sandboxed / unavailable';
    }
  }

  const ua = nav?.userAgent || '';
  const isWin = /Windows/i.test(ua);
  const windowsVersion = isWin
    ? 'Windows (exact build sandboxed by browser)'
    : /Mac/i.test(ua)
    ? 'macOS (host preview; Windows required for native DX12)'
    : /Linux/i.test(ua)
    ? 'Linux (host preview; Vulkan/Proton target)'
    : 'Sandboxed OS';

  const screenResolution =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width} × ${window.screen.height}`
      : 'Unknown';

  return {
    cpuModel: `${cpuCores} logical threads (CPU string sandboxed in browser)`,
    cpuCores,
    gpuModel,
    gpuVendor,
    ramGb: ramGb > 0 ? ramGb : 0,
    vramGb: 0,
    directXVersion: isWin ? 'Requires native Windows probe (DX12 / DX11)' : 'Not available on non-Windows browser host',
    vulkanSupport: 'Requires native ICD probe (Vulkan 1.3)',
    gpuDriver: 'Sandboxed by browser',
    windowsVersion,
    maxTextureSize,
    screenResolution,
    detectionSource: 'Browser Probe',
    isSandboxedFields: ['cpuModel', 'vramGb', 'directXVersion', 'vulkanSupport', 'gpuDriver'],
  };
}

export function recommendGraphicsSettings(hw: HardwareProfile): GraphicsRecommendation {
  const dx12Ready = /12/i.test(hw.directXVersion);
  const vkReady = /1\.[23]/i.test(hw.vulkanSupport);
  const vram = hw.vramGb;
  const cores = hw.cpuCores;

  let backend: GraphicsBackend = 'Direct3D 12';
  if (!dx12Ready && vkReady) backend = 'Vulkan 1.3';
  else if (!dx12Ready && /11/i.test(hw.directXVersion)) backend = 'Direct3D 11';

  let resolutionScale: GraphicsRecommendation['resolutionScale'] = '1x Native';
  let targetFps = 60;
  let shaderOpt: 'O1' | 'O2' = 'O1';
  let asyncCompute = false;

  if (vram >= 10 && cores >= 12) {
    resolutionScale = '3x (4K)';
    targetFps = 120;
    shaderOpt = 'O2';
    asyncCompute = backend !== 'Direct3D 11';
  } else if (vram >= 8 && cores >= 8) {
    resolutionScale = '2x (1440p)';
    targetFps = 60;
    shaderOpt = 'O2';
    asyncCompute = backend !== 'Direct3D 11';
  } else if (vram >= 4 || hw.maxTextureSize >= 8192) {
    resolutionScale = '1.5x (1080p)';
    targetFps = 60;
    shaderOpt = 'O1';
    asyncCompute = false;
  }

  const rationale =
    hw.detectionSource === 'Browser Probe' && vram === 0
      ? `Based on ${cores} logical threads and max texture ${hw.maxTextureSize || 'unknown'}px. Enter native VRAM/DX/Vulkan specs in Settings for exact Windows tuning.`
      : `Matched to ${vram || 'shared'} GB VRAM, ${cores} CPU threads, and ${backend} capability.`;

  return {
    backend,
    resolutionScale,
    targetFps,
    shaderOpt,
    asyncCompute,
    rationale,
  };
}

export const NATIVE_PROBE_POWERSHELL = `# XBOX2PC Native Windows Hardware Probe (read-only)
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1 Name, NumberOfLogicalProcessors
$gpu = Get-CimInstance Win32_VideoController | Select-Object -First 1 Name, DriverVersion, AdapterRAM
$ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)
$os  = (Get-CimInstance Win32_OperatingSystem).Caption + " " + (Get-CimInstance Win32_OperatingSystem).Version
$dx  = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\DirectX').Version
[PSCustomObject]@{
  CPU        = $cpu.Name
  Threads    = $cpu.NumberOfLogicalProcessors
  GPU        = $gpu.Name
  Driver     = $gpu.DriverVersion
  VRAM_GB    = [math]::Round($gpu.AdapterRAM / 1GB, 1)
  RAM_GB     = $ram
  OS         = $os
  DirectX    = $dx
} | ConvertTo-Json
`;
