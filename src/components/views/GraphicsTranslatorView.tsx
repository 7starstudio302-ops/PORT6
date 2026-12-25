import { useMemo, useState } from 'react';
import {
  calculateTextureMemory,
  GRAPHICS_API_LAYERS,
  TEXTURE_FORMAT_MAPPINGS,
} from '../../core/graphicsTranslator';
import { Panel, SectionHeader, StatusText } from '../ui';

export function GraphicsTranslatorView() {
  const [selectedFormat, setSelectedFormat] = useState(TEXTURE_FORMAT_MAPPINGS[0].dxgiFormat);
  const [width, setWidth] = useState(2048);
  const [height, setHeight] = useState(2048);
  const [includeMips, setIncludeMips] = useState(true);
  const [arrayLayers, setArrayLayers] = useState(1);

  const fmt = useMemo(
    () => TEXTURE_FORMAT_MAPPINGS.find((f) => f.dxgiFormat === selectedFormat) ?? TEXTURE_FORMAT_MAPPINGS[0],
    [selectedFormat],
  );

  const calc = useMemo(
    () => calculateTextureMemory(width, height, fmt.bitsPerPixel, includeMips, arrayLayers),
    [arrayLayers, fmt.bitsPerPixel, height, includeMips, width],
  );

  return (
    <div>
      <SectionHeader
        title="Graphics Translator"
        subtitle="DXGI / Xbox RDNA2 resource format mappings across DirectX 12, DirectX 11, and Vulkan, plus mip-chain allocation sizing and API layer coverage."
      />

      {/* Interactive Mip / Resource Allocation Calculator */}
      <Panel className="mb-6">
        <h2 className="text-base font-semibold text-white mb-4">GPU Resource Allocation Calculator</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div className="lg:col-span-2">
            <label htmlFor="gfx-format" className="block text-xs text-[#989fb3] mb-1.5">DXGI Format</label>
            <select
              id="gfx-format"
              value={selectedFormat}
              onChange={(e) => setSelectedFormat(e.target.value)}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#22d3ee]"
            >
              {TEXTURE_FORMAT_MAPPINGS.map((f) => (
                <option key={f.dxgiFormat} value={f.dxgiFormat}>
                  {f.dxgiFormat} ({f.bitsPerPixel} bpp)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="gfx-w" className="block text-xs text-[#989fb3] mb-1.5">Width (px)</label>
            <input
              id="gfx-w"
              type="number"
              min={64}
              max={16384}
              step={64}
              value={width}
              onChange={(e) => setWidth(Math.max(64, Number(e.target.value) || 64))}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#22d3ee]"
            />
          </div>
          <div>
            <label htmlFor="gfx-h" className="block text-xs text-[#989fb3] mb-1.5">Height (px)</label>
            <input
              id="gfx-h"
              type="number"
              min={64}
              max={16384}
              step={64}
              value={height}
              onChange={(e) => setHeight(Math.max(64, Number(e.target.value) || 64))}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#22d3ee]"
            />
          </div>
          <div>
            <label htmlFor="gfx-layers" className="block text-xs text-[#989fb3] mb-1.5">Array Layers</label>
            <input
              id="gfx-layers"
              type="number"
              min={1}
              max={64}
              value={arrayLayers}
              onChange={(e) => setArrayLayers(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#22d3ee]"
            />
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#1d202d] flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 text-sm text-[#c2c7d6] cursor-pointer">
            <input
              type="checkbox"
              checked={includeMips}
              onChange={(e) => setIncludeMips(e.target.checked)}
              className="rounded border-[#393f56] bg-[#0b0c12] accent-[#ff3e8a]"
            />
            Include full mipmap chain
          </label>
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <span>Base Level: <strong className="font-mono tabular-nums text-white">{calc.formattedBase}</strong></span>
            <span>Mip Levels: <strong className="font-mono tabular-nums text-[#67e8f9]">{calc.mipLevels}</strong></span>
            <span>Total VRAM: <strong className="font-mono tabular-nums text-[#ff6ba3] text-sm">{calc.formattedTotal}</strong></span>
            <span className="text-[#8b92a8]">Vulkan: <span className="font-mono text-[#c2c7d6]">{fmt.vulkanFormat}</span></span>
          </div>
        </div>
      </Panel>

      {/* API Layer Matrix */}
      <Panel className="mb-6">
        <h2 className="text-base font-semibold text-white mb-3">Translation Layer Support Matrix</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#232634] text-xs text-[#989fb3]">
                <th className="py-2 pr-4 font-medium">API Subsystem</th>
                <th className="py-2 pr-4 font-medium">DirectX 12</th>
                <th className="py-2 pr-4 font-medium">DirectX 11</th>
                <th className="py-2 pr-4 font-medium">Vulkan</th>
                <th className="py-2 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b1e29]">
              {GRAPHICS_API_LAYERS.map((layer) => (
                <tr key={layer.subsystem}>
                  <td className="py-2.5 pr-4 font-medium text-white whitespace-nowrap">{layer.subsystem}</td>
                  <td className="py-2.5 pr-4 text-xs"><StatusText status={layer.dx12} /></td>
                  <td className="py-2.5 pr-4 text-xs"><StatusText status={layer.dx11} /></td>
                  <td className="py-2.5 pr-4 text-xs"><StatusText status={layer.vulkan} /></td>
                  <td className="py-2.5 text-xs text-[#989fb3]">{layer.translationNotes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Texture Format Mapping Table */}
      <Panel>
        <h2 className="text-base font-semibold text-white mb-3">Texture &amp; Buffer Format Mappings</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[#232634] text-[#989fb3]">
                <th className="py-2 pr-4 font-medium">DXGI Format</th>
                <th className="py-2 pr-4 font-medium">Vulkan Equivalent</th>
                <th className="py-2 pr-3 text-right font-medium">BPP</th>
                <th className="py-2 pr-4 font-medium">Primary Usage</th>
                <th className="py-2 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b1e29]">
              {TEXTURE_FORMAT_MAPPINGS.map((row) => (
                <tr key={row.dxgiFormat} className="hover:bg-[#151822]/60">
                  <td className="py-2.5 pr-4 font-mono text-[#67e8f9] whitespace-nowrap">{row.dxgiFormat}</td>
                  <td className="py-2.5 pr-4 font-mono text-[#c2c7d6] whitespace-nowrap">{row.vulkanFormat}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-white">{row.bitsPerPixel}</td>
                  <td className="py-2.5 pr-4 text-white">{row.usage}</td>
                  <td className="py-2.5 text-[#989fb3]">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
