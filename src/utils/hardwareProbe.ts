import type { HostHardwareInfo } from '../core/types';

export async function probeHostHardware(): Promise<HostHardwareInfo> {
  let serverData: {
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
  } | null = null;

  try {
    const res = await fetch('/api/hardware');
    if (res.ok) {
      serverData = await res.json();
    }
  } catch {
    // Fallback to browser-only telemetry if API endpoint unreachable
  }

  let gpuVendor = 'Unknown GPU Vendor';
  let gpuRenderer = 'WebGL Renderer Unavailable';
  let webglVersion = 'Unavailable';
  let maxTextureSize = 4096;
  let maxAnisotropy = 1;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      webglVersion = canvas.getContext('webgl2') ? 'WebGL 2.0' : 'WebGL 1.0';
      maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
      const extInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (extInfo) {
        gpuVendor = String(gl.getParameter(extInfo.UNMASKED_VENDOR_WEBGL) || gpuVendor);
        gpuRenderer = String(gl.getParameter(extInfo.UNMASKED_RENDERER_WEBGL) || gpuRenderer);
      } else {
        gpuVendor = String(gl.getParameter(gl.VENDOR) || gpuVendor);
        gpuRenderer = String(gl.getParameter(gl.RENDERER) || gpuRenderer);
      }
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) {
        maxAnisotropy = Number(gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 1;
      }
    }
  } catch {
    // Safe fallback
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowerRenderer = gpuRenderer.toLowerCase();
  const isSoftware =
    lowerRenderer.includes('swiftshader') ||
    lowerRenderer.includes('llvmpipe') ||
    lowerRenderer.includes('software');

  // Honest VRAM estimate — browsers do not expose exact dedicated VRAM bytes due to privacy caps.
  let estimatedVramGB = 8;
  let vramDetectionMethod: HostHardwareInfo['vramDetectionMethod'] = 'device-memory-heuristic';
  let vramDetectionNote =
    'Estimated conservatively from browser heuristics. Exact dedicated VRAM bytes require native DXGI (IDXGIAdapter3) on Windows.';

  if (isSoftware) {
    estimatedVramGB = 4;
    vramDetectionMethod = 'webgl-tier-estimate';
    vramDetectionNote =
      'Software WebGL renderer detected (no dedicated GPU exposed in this environment). Using safe 4 GB budget floor.';
  } else if (nav.deviceMemory) {
    estimatedVramGB = Math.min(16, Math.max(4, Math.round(nav.deviceMemory)));
    vramDetectionMethod = 'device-memory-heuristic';
    vramDetectionNote = `Estimated from navigator.deviceMemory (${nav.deviceMemory} GB cap). Confirm dedicated VRAM in native Windows DXGI build.`;
  } else if (maxTextureSize >= 16384) {
    estimatedVramGB = 8;
    vramDetectionMethod = 'webgl-tier-estimate';
    vramDetectionNote = 'Derived from WebGL2 MAX_TEXTURE_SIZE (16384). Verify exact VRAM via native DXGI on Windows.';
  }

  let storageQuotaGB: number | null = null;
  let storageUsageGB: number | null = null;
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      if (est.quota) storageQuotaGB = Number((est.quota / 1024 ** 3).toFixed(2));
      if (typeof est.usage === 'number') storageUsageGB = Number((est.usage / 1024 ** 3).toFixed(3));
    }
  } catch {
    // ignore
  }

  const connectedGamepads: string[] = [];
  try {
    if (navigator.getGamepads) {
      for (const pad of navigator.getGamepads()) {
        if (pad && pad.connected) connectedGamepads.push(pad.id);
      }
    }
  } catch {
    // ignore
  }

  const logicalThreads = serverData?.logicalThreads || navigator.hardwareConcurrency || 4;
  const cpuCores = serverData?.cpuCores || Math.max(1, Math.floor(logicalThreads / 2));
  const totalRamBytes = serverData?.totalRamBytes || (nav.deviceMemory ? nav.deviceMemory * 1024 ** 3 : 8 * 1024 ** 3);
  const freeRamBytes = serverData?.freeRamBytes || Math.round(totalRamBytes * 0.45);
  const isWin = (serverData?.platform || navigator.userAgent.toLowerCase()).includes('win');

  return {
    source: serverData ? 'server+browser' : 'browser-only',
    platform: serverData?.platform || navigator.platform || 'Unknown',
    arch: serverData?.arch || 'x64',
    osRelease: serverData?.osRelease || 'Browser Host',
    cpuModel: serverData?.cpuModel || `${logicalThreads}-thread Host Processor`,
    cpuCores,
    logicalThreads,
    totalRamBytes,
    freeRamBytes,
    loadAvg: serverData?.loadAvg || [0, 0, 0],
    uptimeSeconds: serverData?.uptimeSeconds || 0,
    nodeVersion: serverData?.nodeVersion || 'N/A',
    gpuVendor,
    gpuRenderer,
    webglVersion,
    maxTextureSize,
    maxAnisotropy,
    estimatedVramGB,
    vramDetectionMethod,
    vramDetectionNote,
    sharedMemoryNote: 'Shared system GPU memory requires Windows WDDM / IDXGIAdapter1::GetDesc1 in the native desktop build.',
    storageQuotaGB,
    storageUsageGB,
    dx12Indicator: isWin ? 'Requires Windows 10/11 runtime check' : 'Host is non-Windows (DX12 target active for repo build)',
    vulkanIndicator: isSoftware ? 'Software fallback only in sandbox' : 'Supported via native GPU driver (verify vulkaninfo)',
    gpuTemperatureC: null,
    gpuTempNote: 'GPU thermal sensors are restricted in browsers; available via NVAPI / ADL on native Windows.',
    connectedGamepads,
    screenResolution: `${window.screen.width}x${window.screen.height}`,
    devicePixelRatio: window.devicePixelRatio || 1,
  };
}
