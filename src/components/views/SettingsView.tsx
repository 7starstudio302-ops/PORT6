import React, { useState } from 'react';
import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { GraphicsBackend, PlatformSettings, UpscalingTech, VramProfileId } from '../../core/types';
import { Panel, PrimaryButton, SecondaryButton, SectionHeader } from '../ui';

export function SettingsView({
  settings,
  shaderCacheCount,
  onUpdate,
  onClearShaderCache,
  onResetDefaults,
}: {
  settings: PlatformSettings;
  shaderCacheCount: number;
  onUpdate: (patch: Partial<PlatformSettings>) => void;
  onClearShaderCache: () => void;
  onResetDefaults: () => void;
}) {
  const [notice, setNotice] = useState<string | null>(null);

  const exportConfig = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gta6pc_settings.json';
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported configuration JSON.');
  };

  const importConfig = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.arrayBuffer().then((b) => new TextDecoder().decode(b))) as Partial<PlatformSettings>;
      onUpdate(parsed);
      setNotice(`Imported settings from ${file.name}.`);
    } catch {
      setNotice('Failed to import settings: invalid JSON file.');
    }
  };

  return (
    <div>
      <SectionHeader
        title="Settings"
        subtitle="Persistent launcher preferences stored locally in your browser. Export or import JSON configurations for repeatable testing across machines."
        action={
          <div className="flex items-center gap-2">
            <SecondaryButton onClick={exportConfig}>
              <Download className="w-4 h-4" />
              Export JSON
            </SecondaryButton>
            <label className="inline-flex items-center gap-2 rounded-lg bg-[#171922] border border-[#2a2e3f] px-4 py-2 text-sm font-medium text-[#e4e7f0] hover:bg-[#1f2230] cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-4 h-4" />
              Import JSON
              <input
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const f = e.target.files?.[0];
                  if (f) void importConfig(f);
                }}
              />
            </label>
          </div>
        }
      />

      {notice ? (
        <div className="mb-5 rounded-lg bg-[#111218] border border-[#22d3ee]/40 px-4 py-2.5 text-xs text-[#67e8f9]">
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel className="space-y-4">
          <h2 className="text-base font-semibold text-white">Graphics &amp; Memory Defaults</h2>
          <div>
            <label htmlFor="set-backend" className="block text-xs text-[#989fb3] mb-1.5">Preferred Graphics Backend</label>
            <select
              id="set-backend"
              value={settings.preferredBackend}
              onChange={(e) => onUpdate({ preferredBackend: e.target.value as GraphicsBackend })}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
            >
              <option value="DX12">DirectX 12</option>
              <option value="DX11">DirectX 11</option>
              <option value="Vulkan">Vulkan</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-vram" className="block text-xs text-[#989fb3] mb-1.5">Default VRAM Budget Preset</label>
            <select
              id="set-vram"
              value={settings.defaultVramProfile}
              onChange={(e) => onUpdate({ defaultVramProfile: e.target.value as VramProfileId })}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
            >
              <option value="AUTO">AUTO DETECT</option>
              <option value="4GB">4 GB VRAM</option>
              <option value="8GB">8 GB VRAM</option>
              <option value="12GB">12 GB VRAM</option>
              <option value="16GB">16 GB VRAM</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-upscaler" className="block text-xs text-[#989fb3] mb-1.5">Default Upscaling Preference</label>
            <select
              id="set-upscaler"
              value={settings.preferredUpscaling}
              onChange={(e) => onUpdate({ preferredUpscaling: e.target.value as UpscalingTech })}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
            >
              <option value="DRS">Dynamic Resolution Scaling (Active)</option>
              <option value="Native">Native Resolution (Active)</option>
              <option value="FSR">AMD FSR (Windows SDK required)</option>
              <option value="DLSS">NVIDIA DLSS (Licensed SDK required)</option>
              <option value="XeSS">Intel XeSS (Windows SDK required)</option>
            </select>
          </div>
          <label className="flex items-center justify-between gap-4 pt-1 text-sm text-[#c2c7d6] cursor-pointer">
            <span>Ultra Low VRAM Consumption</span>
            <input
              type="checkbox"
              checked={settings.ultraLowVram}
              onChange={(e) => onUpdate({ ultraLowVram: e.target.checked })}
              className="accent-[#ff3e8a] w-4 h-4"
            />
          </label>
        </Panel>

        <Panel className="space-y-4">
          <h2 className="text-base font-semibold text-white">Cache, Checkpoints &amp; Recovery</h2>
          <div>
            <label htmlFor="set-save-dir" className="block text-xs text-[#989fb3] mb-1.5">Windows Target Save Directory</label>
            <input
              id="set-save-dir"
              type="text"
              value={settings.saveDirectory}
              onChange={(e) => onUpdate({ saveDirectory: e.target.value })}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#22d3ee]"
            />
          </div>
          <label className="flex items-center justify-between gap-4 text-sm text-[#c2c7d6] cursor-pointer">
            <span>Enable Shader Cache Persistence</span>
            <input
              type="checkbox"
              checked={settings.enableShaderCache}
              onChange={(e) => onUpdate({ enableShaderCache: e.target.checked })}
              className="accent-[#22d3ee] w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between gap-4 text-sm text-[#c2c7d6] cursor-pointer">
            <span>Create Crash-Recovery Checkpoints</span>
            <input
              type="checkbox"
              checked={settings.enableCrashCheckpoints}
              onChange={(e) => onUpdate({ enableCrashCheckpoints: e.target.checked })}
              className="accent-[#22d3ee] w-4 h-4"
            />
          </label>
          <div className="pt-3 border-t border-[#1d202d] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#989fb3]">Cached Shaders: <strong className="font-mono text-white">{shaderCacheCount}</strong></span>
            <SecondaryButton onClick={onClearShaderCache} className="text-xs py-1.5 px-3">
              <Trash2 className="w-3.5 h-3.5" />
              Clear Shader Cache
            </SecondaryButton>
          </div>
          <div className="pt-3 border-t border-[#1d202d] flex items-center justify-between gap-3">
            <span className="text-xs text-[#8b92a8]">Reset all settings to defaults</span>
            <PrimaryButton onClick={() => { onResetDefaults(); setNotice('Settings reset to safe defaults.'); }} className="text-xs py-1.5 px-3">
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </PrimaryButton>
          </div>
        </Panel>
      </div>
    </div>
  );
}
