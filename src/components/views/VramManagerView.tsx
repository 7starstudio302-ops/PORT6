import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { computeVramBudget, VRAM_PROFILES } from '../../core/vramManager';
import type { HostHardwareInfo, VramProfileId } from '../../core/types';
import { MetricBlock, Panel, SectionHeader } from '../ui';

export function VramManagerView({
  hardware,
  activeProfile,
  ultraLowVram,
  onChangeProfile,
  onToggleUltraLow,
}: {
  hardware: HostHardwareInfo;
  activeProfile: VramProfileId;
  ultraLowVram: boolean;
  onChangeProfile: (id: VramProfileId) => void;
  onToggleUltraLow: (enabled: boolean) => void;
}) {
  const budget = computeVramBudget(activeProfile, hardware.estimatedVramGB, ultraLowVram);
  const totalAllocated = budget.allocations.reduce((sum, a) => sum + a.megabytes, 0);

  return (
    <div>
      <SectionHeader
        title="VRAM Manager"
        subtitle="Memory-budget presets (not virtual hardware upgrades). Select a target pool or AUTO DETECT to adjust texture streaming, mip bias, geometry, shadows, reflections, and eviction aggressiveness."
      />

      {/* Profile Selector */}
      <Panel className="mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-white">Memory Budget Profile</h2>
            <p className="text-xs text-[#989fb3] mt-0.5">{hardware.vramDetectionNote}</p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#67e8f9] whitespace-nowrap">
            Detected Floor: {hardware.estimatedVramGB.toFixed(1)} GB ({hardware.vramDetectionMethod})
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {VRAM_PROFILES.map((prof) => {
            const isActive = activeProfile === prof.id;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => onChangeProfile(prof.id)}
                className={`text-left rounded-lg border px-4 py-3 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1e1421] border-[#ff3e8a] text-white'
                    : 'bg-[#0b0c12] border-[#232634] text-[#c2c7d6] hover:border-[#393f56]'
                }`}
              >
                <div className="text-sm font-semibold whitespace-nowrap">{prof.label}</div>
                <div className="mt-1 text-xs text-[#8b92a8] line-clamp-2">{prof.summary}</div>
              </button>
            );
          })}
        </div>

        {/* Ultra Low VRAM Consumption dedicated toggle */}
        <div className="mt-5 pt-5 border-t border-[#1d202d] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#ff6ba3]" />
              ULTRA LOW VRAM CONSUMPTION
            </h3>
            <p className="mt-1 text-xs text-[#989fb3] leading-relaxed">
              Enables aggressive texture streaming, dynamic mipmap skipping, forced BC4/BC5/BC7 compression policies, adaptive render scale, resource reuse, fragmentation monitoring, and background resource unloading while keeping missing assets visible instead of hiding them silently.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={ultraLowVram}
            aria-label="Toggle ULTRA LOW VRAM CONSUMPTION"
            onClick={() => onToggleUltraLow(!ultraLowVram)}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              ultraLowVram
                ? 'bg-[#ff3e8a] border-[#ff3e8a] text-white'
                : 'bg-[#171922] border-[#2a2e3f] text-[#c2c7d6] hover:text-white'
            }`}
          >
            {ultraLowVram ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        {budget.warning ? (
          <div className="mt-4 rounded-lg bg-[#1d151b] border border-[#ff3e8a]/50 px-4 py-3 flex items-start gap-3 text-xs text-[#ffd1e4]">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#ff6ba3] mt-0.5" />
            <p className="leading-relaxed">{budget.warning}</p>
          </div>
        ) : null}
      </Panel>

      {/* Budget Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 px-1 mb-6">
        <MetricBlock
          label="Texture Streaming Pool"
          value={`${(budget.textureStreamingBudgetMB / 1024).toFixed(2)} GB`}
          meta={`Cap: ${budget.textureResolutionCap} · Mip bias +${budget.mipBias.toFixed(1)}`}
          accent="pink"
        />
        <MetricBlock
          label="Pressure State"
          value={budget.pressureLevel}
          meta={`Fragmentation risk: ${budget.fragmentationRiskPercent}%`}
          accent={budget.pressureLevel === 'Optimal' ? 'cyan' : 'pink'}
        />
        <MetricBlock
          label="Render Scale / Shader Cache"
          value={`${budget.renderResolutionScale}%`}
          meta={`${budget.shaderCacheMB} MB shader/PSO cache`}
          accent="cyan"
        />
        <MetricBlock
          label="Unloading Policy"
          value={budget.unloadingPolicy}
          meta={`Background limit: ${budget.backgroundMemoryMB} MB`}
        />
      </div>

      {/* Allocation Bar + Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-7">
          <h2 className="text-base font-semibold text-white mb-3">Memory Pool Allocation Map</h2>
          <div className="h-7 w-full rounded-lg overflow-hidden flex bg-[#090a0f] border border-[#1d202d] mb-5">
            {budget.allocations.map((alloc) => {
              const pct = (alloc.megabytes / Math.max(1, totalAllocated)) * 100;
              return (
                <div
                  key={alloc.category}
                  style={{ width: `${pct}%`, backgroundColor: alloc.color }}
                  title={`${alloc.category}: ${alloc.megabytes} MB`}
                  className="h-full transition-all"
                />
              );
            })}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#232634] text-[#989fb3]">
                  <th className="py-2 pr-4 font-medium">Pool</th>
                  <th className="py-2 pr-4 text-right font-medium">Budget (MB)</th>
                  <th className="py-2 pr-4 text-right font-medium">Share</th>
                  <th className="py-2 font-medium">Evictable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b1e29] font-mono tabular-nums">
                {budget.allocations.map((a) => (
                  <tr key={a.category}>
                    <td className="py-2 pr-4 font-sans text-white flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: a.color }} />
                      {a.category}
                    </td>
                    <td className="py-2 pr-4 text-right text-white">{a.megabytes.toLocaleString()}</td>
                    <td className="py-2 pr-4 text-right text-[#989fb3]">
                      {((a.megabytes / Math.max(1, totalAllocated)) * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 font-sans text-[#c2c7d6]">{a.evictable ? 'Yes (LRU)' : 'Pinned'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <h2 className="text-base font-semibold text-white mb-3">Preset Parameter Adjustments</h2>
          <dl className="divide-y divide-[#1d202d] text-sm">
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Mipmap Selection</dt>
              <dd className="text-xs text-white text-right max-w-[220px]">{budget.mipmapSelection}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Compression Mode</dt>
              <dd className="text-xs font-mono text-[#67e8f9] text-right max-w-[220px]">{budget.compressionMode}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Texture Cache</dt>
              <dd className="font-mono tabular-nums text-white">{budget.textureCacheMB} MB</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Geometry Streaming</dt>
              <dd className="font-mono tabular-nums text-white">{budget.geometryStreamingBudgetMB} MB</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Shadow Quality</dt>
              <dd className="text-white">{budget.shadowQuality} ({budget.shadowMapMB} MB)</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Reflection Quality</dt>
              <dd className="text-white">{budget.reflectionQuality} ({budget.reflectionMB} MB)</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Background Memory</dt>
              <dd className="font-mono tabular-nums text-white">{budget.backgroundMemoryMB} MB cap</dd>
            </div>
          </dl>
        </Panel>
      </div>
    </div>
  );
}
