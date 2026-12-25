import type { VramProfileId } from './types';

export interface VramBudgetConfig {
  profileId: VramProfileId;
  label: string;
  targetBudgetMB: number;
  detectedVramMB: number;
  ultraLowVram: boolean;
  exceedsHardware: boolean;
  pressureLevel: 'Optimal' | 'Elevated' | 'High' | 'Over Budget';
  textureStreamingBudgetMB: number;
  textureCacheMB: number;
  textureResolutionCap: '512px' | '1024px' | '2048px' | '4096px';
  mipmapSelection: string;
  mipBias: number;
  geometryStreamingBudgetMB: number;
  shadowMapMB: number;
  shadowQuality: 'Low' | 'Medium' | 'High' | 'Ultra';
  reflectionMB: number;
  reflectionQuality: 'Low' | 'Medium' | 'High' | 'Ultra';
  renderTargetsMB: number;
  renderResolutionScale: number;
  shaderCacheMB: number;
  unloadingPolicy: 'Aggressive' | 'Adaptive' | 'Standard';
  backgroundMemoryMB: number;
  compressionMode: string;
  fragmentationRiskPercent: number;
  warning: string | null;
  allocations: { category: string; megabytes: number; color: string; evictable: boolean }[];
}

export const VRAM_PROFILES: { id: VramProfileId; label: string; targetMB: number; summary: string }[] = [
  { id: '4GB', label: '4 GB VRAM', targetMB: 4096, summary: 'Tight pool for entry GPUs and integrated memory.' },
  { id: '8GB', label: '8 GB VRAM', targetMB: 8192, summary: 'Balanced pool for 1080p and 1440p desktop GPUs.' },
  { id: '12GB', label: '12 GB VRAM', targetMB: 12288, summary: 'Expanded cache for higher-resolution assets.' },
  { id: '16GB', label: '16 GB VRAM', targetMB: 16384, summary: 'Generous pool for 4K textures and PSO caches.' },
  { id: 'AUTO', label: 'AUTO DETECT', targetMB: 0, summary: 'Safe budget scaled from detected GPU memory.' },
];

export function computeVramBudget(
  profileId: VramProfileId,
  detectedVramGB: number,
  ultraLowVram: boolean,
): VramBudgetConfig {
  const safeDetectedMB = Math.max(1024, Math.round(detectedVramGB * 1024));
  const rawTargetMB =
    profileId === '4GB'
      ? 4096
      : profileId === '8GB'
        ? 8192
        : profileId === '12GB'
          ? 12288
          : profileId === '16GB'
            ? 16384
            : safeDetectedMB;

  // Reserve OS/driver headroom (~12% or at least 512 MB)
  const osReserveMB = Math.max(512, Math.round(rawTargetMB * 0.12));
  const usablePool = Math.max(1024, rawTargetMB - osReserveMB);
  const effectivePool = ultraLowVram ? Math.round(usablePool * 0.72) : usablePool;

  const textureStreamingBudgetMB = Math.round(effectivePool * (ultraLowVram ? 0.34 : 0.42));
  const textureCacheMB = Math.round(effectivePool * (ultraLowVram ? 0.08 : 0.12));
  const geometryStreamingBudgetMB = Math.round(effectivePool * 0.13);
  const renderTargetsMB = Math.round(effectivePool * (ultraLowVram ? 0.14 : 0.13));
  const shadowMapMB = Math.round(effectivePool * (ultraLowVram ? 0.07 : 0.08));
  const reflectionMB = Math.round(effectivePool * (ultraLowVram ? 0.05 : 0.06));
  const shaderCacheMB = Math.max(128, Math.round(effectivePool * 0.06));
  const backgroundMemoryMB = ultraLowVram ? 160 : Math.min(512, Math.round(osReserveMB * 0.45));

  const tier = rawTargetMB <= 4096 ? 1 : rawTargetMB <= 8192 ? 2 : rawTargetMB <= 12288 ? 3 : 4;
  const effectiveTier = ultraLowVram ? Math.max(1, tier - 1) : tier;

  const textureResolutionCap: VramBudgetConfig['textureResolutionCap'] =
    ultraLowVram && rawTargetMB <= 6144
      ? '512px'
      : effectiveTier === 1
        ? '1024px'
        : effectiveTier === 2
          ? '2048px'
          : '4096px';

  const mipBias = ultraLowVram ? 1.5 : effectiveTier === 1 ? 1.0 : effectiveTier === 2 ? 0.5 : 0.0;
  const mipmapSelection = ultraLowVram
    ? 'Dynamic aggressive (skip mip 0/1 under pressure)'
    : effectiveTier === 1
      ? 'Conservative (skip top mip on distant assets)'
      : 'Full native mip selection with distance LOD';

  const renderResolutionScale = ultraLowVram
    ? effectiveTier === 1
      ? 67
      : 75
    : effectiveTier === 1
      ? 75
      : effectiveTier === 2
        ? 85
        : 100;

  const shadowQuality: VramBudgetConfig['shadowQuality'] =
    ultraLowVram && effectiveTier <= 2 ? 'Low' : effectiveTier === 1 ? 'Low' : effectiveTier === 2 ? 'Medium' : effectiveTier === 3 ? 'High' : 'Ultra';

  const reflectionQuality: VramBudgetConfig['reflectionQuality'] =
    ultraLowVram ? 'Low' : effectiveTier === 1 ? 'Low' : effectiveTier === 2 ? 'Medium' : effectiveTier === 3 ? 'High' : 'Ultra';

  const exceedsHardware = profileId !== 'AUTO' && rawTargetMB > safeDetectedMB + 256;
  const pressureRatio = effectivePool / Math.max(1, safeDetectedMB - 384);
  const pressureLevel: VramBudgetConfig['pressureLevel'] =
    exceedsHardware
      ? 'Over Budget'
      : pressureRatio > 0.88
        ? 'High'
        : pressureRatio > 0.72
          ? 'Elevated'
          : 'Optimal';

  const fragmentationRiskPercent = ultraLowVram
    ? Math.max(4, Math.min(28, Math.round(12 * pressureRatio)))
    : Math.max(8, Math.min(62, Math.round(24 * pressureRatio)));

  const warning = exceedsHardware
    ? `Selected ${profileId} memory-budget preset (${(rawTargetMB / 1024).toFixed(0)} GB) exceeds detected GPU memory (${detectedVramGB.toFixed(1)} GB). Expect PCIe paging stutter, texture streaming eviction, or allocation failures. Profiles do not add virtual VRAM.`
    : ultraLowVram
      ? 'Ultra Low VRAM Consumption is active. Adaptive mip selection and background unloading prioritize stable rendering over maximum surface sharpness. Missing assets will never be hidden silently.'
      : null;

  const allocations = [
    { category: 'Texture Streaming Pool', megabytes: textureStreamingBudgetMB, color: '#ff3e8a', evictable: true },
    { category: 'Render Targets & G-Buffer', megabytes: renderTargetsMB, color: '#22d3ee', evictable: false },
    { category: 'Geometry Streaming', megabytes: geometryStreamingBudgetMB, color: '#6366f1', evictable: true },
    { category: 'Texture Cache (Warm)', megabytes: textureCacheMB, color: '#f472b6', evictable: true },
    { category: 'Shadow Maps', megabytes: shadowMapMB, color: '#38bdf8', evictable: true },
    { category: 'Shader & PSO Cache', megabytes: shaderCacheMB, color: '#10b981', evictable: true },
    { category: 'Reflections & Probes', megabytes: reflectionMB, color: '#f59e0b', evictable: true },
    { category: 'OS / Driver Reserve', megabytes: osReserveMB, color: '#475569', evictable: false },
  ];

  return {
    profileId,
    label: profileId === 'AUTO' ? `AUTO DETECT (${(rawTargetMB / 1024).toFixed(1)} GB)` : `${profileId.replace('GB', '')} GB VRAM`,
    targetBudgetMB: rawTargetMB,
    detectedVramMB: safeDetectedMB,
    ultraLowVram,
    exceedsHardware,
    pressureLevel,
    textureStreamingBudgetMB,
    textureCacheMB,
    textureResolutionCap,
    mipmapSelection,
    mipBias,
    geometryStreamingBudgetMB,
    shadowMapMB,
    shadowQuality,
    reflectionMB,
    reflectionQuality,
    renderTargetsMB,
    renderResolutionScale,
    shaderCacheMB,
    unloadingPolicy: ultraLowVram ? 'Aggressive' : effectiveTier <= 2 ? 'Adaptive' : 'Standard',
    backgroundMemoryMB,
    compressionMode: ultraLowVram ? 'BC4/BC5/BC7 forced + adaptive mip drop' : 'Native BC5/BC7 streaming',
    fragmentationRiskPercent,
    warning,
    allocations,
  };
}
