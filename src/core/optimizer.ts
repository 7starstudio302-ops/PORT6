import type { GraphicsBackend, HostHardwareInfo, OptimizationProfile, UpscalingTech } from './types';
import { computeVramBudget } from './vramManager';

export function buildOptimizationProfile(
  hw: HostHardwareInfo,
  preferredBackend: GraphicsBackend = 'DX12',
  ultraLowOverride?: boolean,
): OptimizationProfile {
  const detectedVramMB = Math.max(1024, Math.round(hw.estimatedVramGB * 1024));
  const autoUltraLow = ultraLowOverride ?? hw.estimatedVramGB <= 4.5;
  const vramProfile =
    hw.estimatedVramGB >= 14
      ? '16GB'
      : hw.estimatedVramGB >= 10
        ? '12GB'
        : hw.estimatedVramGB >= 7
          ? '8GB'
          : '4GB';

  const budget = computeVramBudget('AUTO', hw.estimatedVramGB, autoUltraLow);

  const rendererLower = hw.gpuRenderer.toLowerCase();
  const isSoftware =
    rendererLower.includes('swiftshader') ||
    rendererLower.includes('llvmpipe') ||
    rendererLower.includes('microsoft basic');

  const isNvidia = rendererLower.includes('nvidia') || rendererLower.includes('geforce') || rendererLower.includes('rtx');
  const isIntel = rendererLower.includes('intel') || rendererLower.includes('arc');

  // Be strictly honest: DLSS/XeSS/FSR native DLL integrations are not active inside browser runtime.
  const upscaling: UpscalingTech = isSoftware ? 'DRS' : 'DRS';
  const upscalingNote = isNvidia
    ? 'NVIDIA GPU signature detected. Dynamic Resolution Scaling (DRS) selected safely; DLSS requires licensed Streamline SDK on native Windows.'
    : isIntel
      ? 'Intel GPU signature detected. DRS selected safely; XeSS requires native Windows SDK integration.'
      : 'Dynamic Resolution Scaling (DRS) selected as active fallback; AMD FSR 2/3 requires native Windows shader integration.';

  const warnings: string[] = [];
  if (isSoftware) {
    warnings.push('Software WebGL renderer detected (e.g., SwiftShader/llvmpipe). Real 3D game workloads require a dedicated GPU driver on Windows.');
  }
  if (hw.estimatedVramGB <= 4.5) {
    warnings.push('Low GPU memory estimate detected (<= 4.5 GB). Ultra Low VRAM Consumption enabled to reduce eviction stalls.');
  }
  warnings.push('Exact frame rates depend on the final authorized title build and native GPU driver. 25–30 FPS pacing is a target, never a guarantee.');

  const textureQuality: OptimizationProfile['textureQuality'] =
    budget.textureResolutionCap === '4096px'
      ? 'Ultra'
      : budget.textureResolutionCap === '2048px'
        ? 'High'
        : budget.textureResolutionCap === '1024px'
          ? 'Medium'
          : 'Low';

  return {
    generatedAt: new Date().toISOString(),
    hardwareSummary: `${hw.cpuModel} · ${hw.cpuCores} cores · ${(hw.totalRamBytes / 1024 ** 3).toFixed(1)} GB RAM · ${hw.gpuRenderer}`,
    vramProfile,
    ultraLowVram: autoUltraLow,
    effectiveVramBudgetMB: budget.textureStreamingBudgetMB + budget.renderTargetsMB + budget.geometryStreamingBudgetMB,
    detectedVramMB,
    exceedsHardware: false,
    graphicsBackend: preferredBackend,
    upscaling,
    upscalingNote,
    sharpening: autoUltraLow ? 45 : 30,
    targetFpsRange: isSoftware ? 'Diagnostic only (no 3D hardware)' : '25–30 FPS target (hardware permitting)',
    targetFpsNote: 'Frame-time limiter set to 33.3 ms (30 FPS) for consistent pacing and reduced micro-stutter on constrained hardware.',
    renderScalePercent: budget.renderResolutionScale,
    textureQuality,
    shadowQuality: budget.shadowQuality,
    reflectionQuality: budget.reflectionQuality,
    geometryStreaming: autoUltraLow ? 'Conservative' : hw.estimatedVramGB >= 12 ? 'Aggressive' : 'Balanced',
    shaderCacheMB: budget.shaderCacheMB,
    textureStreamingMB: budget.textureStreamingBudgetMB,
    textureCacheMB: budget.textureCacheMB,
    mipBias: budget.mipBias,
    unloadingPolicy: budget.unloadingPolicy,
    backgroundMemLimitMB: budget.backgroundMemoryMB,
    framePacingCap: 30,
    warnings,
  };
}
