import { Download, Gauge } from 'lucide-react';
import type { GraphicsBackend, HostHardwareInfo, OptimizationProfile, UpscalingTech } from '../../core/types';
import { MetricBlock, Panel, PrimaryButton, SecondaryButton, SectionHeader } from '../ui';

const UPSCALER_OPTIONS: Array<{ id: UpscalingTech; label: string; status: string; note: string }> = [
  { id: 'DRS', label: 'Dynamic Resolution Scaling', status: 'Active / Ready', note: 'Always available; adjusts internal scale smoothly toward 30 FPS pacing.' },
  { id: 'Native', label: 'Native Resolution + Sharpening', status: 'Active / Ready', note: 'Zero temporal reconstruction overhead; highest memory bandwidth cost.' },
  { id: 'FSR', label: 'AMD FSR 2/3', status: 'Native Windows SDK Required', note: 'Requires compiled Windows D3D12/Vulkan pass; not active in browser host.' },
  { id: 'DLSS', label: 'NVIDIA DLSS', status: 'Licensed SDK / RTX Required', note: 'Requires licensed NVIDIA Streamline SDK and RTX Tensor cores on Windows.' },
  { id: 'XeSS', label: 'Intel XeSS', status: 'Native Windows SDK Required', note: 'Requires Intel XeSS runtime DLL on supported Windows GPUs.' },
];

export function OptimizerView({
  hardware,
  profile,
  preferredBackend,
  onChangeBackend,
  onOptimize,
}: {
  hardware: HostHardwareInfo;
  profile: OptimizationProfile | null;
  preferredBackend: GraphicsBackend;
  onChangeBackend: (b: GraphicsBackend) => void;
  onOptimize: () => void;
}) {
  const exportProfile = () => {
    if (!profile) return;
    const ini = [
      '[GTA6-PC.Optimization]',
      `GeneratedAt=${profile.generatedAt}`,
      `Backend=${profile.graphicsBackend}`,
      `VramProfile=${profile.vramProfile}`,
      `UltraLowVRAM=${profile.ultraLowVram}`,
      `RenderScalePercent=${profile.renderScalePercent}`,
      `Upscaling=${profile.upscaling}`,
      `Sharpening=${profile.sharpening}`,
      `TextureQuality=${profile.textureQuality}`,
      `ShadowQuality=${profile.shadowQuality}`,
      `ReflectionQuality=${profile.reflectionQuality}`,
      `GeometryStreaming=${profile.geometryStreaming}`,
      `TextureStreamingMB=${profile.textureStreamingMB}`,
      `ShaderCacheMB=${profile.shaderCacheMB}`,
      `MipBias=${profile.mipBias}`,
      `FramePacingCap=${profile.framePacingCap}`,
    ].join('\n');
    const blob = new Blob([ini], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gta6pc_profile.ini';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <SectionHeader
        title="Performance Optimizer"
        subtitle="Scans available hardware, checks graphics API capability indicators, calculates a safe VRAM budget, and generates a saved profile targeting smooth 25–30 FPS pacing where hardware permits."
        action={
          profile ? (
            <div className="flex items-center gap-2">
              <SecondaryButton onClick={exportProfile}>
                <Download className="w-4 h-4" />
                Export INI
              </SecondaryButton>
              <PrimaryButton onClick={onOptimize}>
                <Gauge className="w-4 h-4" />
                Re-Optimize
              </PrimaryButton>
            </div>
          ) : null
        }
      />

      <Panel className="mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white">Target Graphics Backend</h2>
            <p className="text-xs text-[#989fb3] mt-0.5 truncate">{hardware.cpuModel} · {hardware.gpuRenderer}</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0b0c12] border border-[#1d202d] shrink-0">
            {(['DX12', 'DX11', 'Vulkan'] as GraphicsBackend[]).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => onChangeBackend(b)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  preferredBackend === b ? 'bg-[#1f2333] text-white' : 'text-[#989fb3] hover:text-white'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {profile ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 px-1 mb-6">
            <MetricBlock label="Recommended Preset" value={profile.vramProfile} meta={`Ultra Low VRAM: ${profile.ultraLowVram ? 'On' : 'Off'}`} accent="pink" />
            <MetricBlock label="Render Scale" value={`${profile.renderScalePercent}%`} meta={`Upscaler: ${profile.upscaling}`} accent="cyan" />
            <MetricBlock label="Frame Pacing Target" value={`${profile.framePacingCap} FPS`} meta={profile.targetFpsRange} />
            <MetricBlock label="Streaming / Cache" value={`${profile.textureStreamingMB} MB`} meta={`Shader cache: ${profile.shaderCacheMB} MB`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6">
            <Panel className="lg:col-span-6">
              <h2 className="text-base font-semibold text-white mb-3">Saved Optimization Profile</h2>
              <dl className="divide-y divide-[#1d202d] text-sm">
                <div className="py-2 flex justify-between"><dt className="text-[#989fb3]">Texture Quality</dt><dd className="text-white">{profile.textureQuality}</dd></div>
                <div className="py-2 flex justify-between"><dt className="text-[#989fb3]">Shadow Quality</dt><dd className="text-white">{profile.shadowQuality}</dd></div>
                <div className="py-2 flex justify-between"><dt className="text-[#989fb3]">Reflection Quality</dt><dd className="text-white">{profile.reflectionQuality}</dd></div>
                <div className="py-2 flex justify-between"><dt className="text-[#989fb3]">Geometry Streaming</dt><dd className="text-white">{profile.geometryStreaming}</dd></div>
                <div className="py-2 flex justify-between"><dt className="text-[#989fb3]">Mip Bias / Unloading</dt><dd className="font-mono text-white">+{profile.mipBias.toFixed(1)} · {profile.unloadingPolicy}</dd></div>
                <div className="py-2 flex justify-between"><dt className="text-[#989fb3]">Image Sharpening</dt><dd className="font-mono tabular-nums text-white">{profile.sharpening}%</dd></div>
              </dl>
            </Panel>
            <Panel className="lg:col-span-6">
              <h2 className="text-base font-semibold text-white mb-3">Hardware Notes &amp; Guarantees</h2>
              <p className="text-xs text-[#c2c7d6] leading-relaxed mb-3">{profile.upscalingNote}</p>
              <ul className="space-y-2 text-xs text-[#fbbf24] list-disc list-inside">
                {profile.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Panel>
          </div>
        </>
      ) : (
        <Panel className="mb-6 text-center py-10">
          <p className="text-sm text-[#c2c7d6] mb-3">No optimization profile generated yet.</p>
          <PrimaryButton onClick={onOptimize}>
            <Gauge className="w-4 h-4" />
            Optimize for My PC
          </PrimaryButton>
        </Panel>
      )}

      <Panel>
        <h2 className="text-base font-semibold text-white mb-3">Upscaling Technologies Availability</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#232634] text-xs text-[#989fb3]">
                <th className="py-2 pr-4 font-medium">Technology</th>
                <th className="py-2 pr-4 font-medium">Integration Status</th>
                <th className="py-2 font-medium">Technical Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b1e29]">
              {UPSCALER_OPTIONS.map((opt) => (
                <tr key={opt.id}>
                  <td className="py-2.5 pr-4 text-white font-medium whitespace-nowrap">{opt.label}</td>
                  <td className={`py-2.5 pr-4 text-xs whitespace-nowrap ${opt.status.startsWith('Active') ? 'text-[#34d399]' : 'text-[#fbbf24]'}`}>
                    {opt.status}
                  </td>
                  <td className="py-2.5 text-xs text-[#989fb3]">{opt.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
