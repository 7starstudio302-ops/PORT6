import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { HostHardwareInfo } from '../../core/types';
import { Panel, SecondaryButton, SectionHeader } from '../ui';

const GPU_IMG = '/src/assets/images/gpu_architecture_bg_1798209560045.jpg';

export function HardwareInfoView({
  hardware,
  refreshing,
  onRefresh,
}: {
  hardware: HostHardwareInfo;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div>
      <SectionHeader
        title="Hardware Information"
        subtitle="Combines real Node.js host OS inspection with browser WebGL2, Storage, Screen, and Gamepad APIs. Unavailable sandbox sensors are labeled honestly."
        action={
          <SecondaryButton onClick={onRefresh} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Scanning...' : 'Rescan Hardware'}
          </SecondaryButton>
        }
      />

      <div className="relative overflow-hidden rounded-xl border border-[#232634] bg-[#111218] mb-6 min-h-[150px] flex items-end">
        {!imgFailed ? (
          <img
            src={GPU_IMG}
            alt="Precision matte black silicon GPU wafer"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090d]/95 via-[#09090d]/70 to-transparent" />
        <div className="relative z-10 p-6 max-w-2xl">
          <p className="text-xs text-[#67e8f9]">Telemetry Source: {hardware.source}</p>
          <h2 className="text-xl font-semibold text-white mt-1">{hardware.gpuRenderer}</h2>
          <p className="text-xs text-[#c2c7d6] mt-1">{hardware.cpuModel}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel>
          <h2 className="text-base font-semibold text-white mb-3">Processor &amp; Memory</h2>
          <dl className="divide-y divide-[#1d202d] text-sm">
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">CPU Model</dt><dd className="text-white text-right">{hardware.cpuModel}</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">Cores / Threads</dt><dd className="font-mono tabular-nums text-white">{hardware.cpuCores}C / {hardware.logicalThreads}T</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">Architecture</dt><dd className="font-mono text-[#67e8f9]">{hardware.arch}</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">System RAM</dt><dd className="font-mono tabular-nums text-white">{(hardware.totalRamBytes / 1024 ** 3).toFixed(2)} GB total</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">Free RAM</dt><dd className="font-mono tabular-nums text-white">{(hardware.freeRamBytes / 1024 ** 3).toFixed(2)} GB</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">Host OS</dt><dd className="font-mono text-white">{hardware.platform} {hardware.osRelease}</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">Runtime</dt><dd className="font-mono text-[#c2c7d6]">Node {hardware.nodeVersion}</dd></div>
          </dl>
        </Panel>

        <Panel>
          <h2 className="text-base font-semibold text-white mb-3">Graphics, Storage &amp; Input</h2>
          <dl className="divide-y divide-[#1d202d] text-sm">
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">GPU Vendor</dt><dd className="text-white text-right">{hardware.gpuVendor}</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">WebGL / Texture Limit</dt><dd className="font-mono tabular-nums text-white">{hardware.webglVersion} · {hardware.maxTextureSize}px</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">Max Anisotropy</dt><dd className="font-mono tabular-nums text-white">{hardware.maxAnisotropy}x</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">VRAM Estimate</dt><dd className="font-mono tabular-nums text-[#ff6ba3]">{hardware.estimatedVramGB.toFixed(1)} GB</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">DirectX 12 / Vulkan</dt><dd className="text-xs text-[#c2c7d6] text-right max-w-[230px]">{hardware.dx12Indicator}</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">GPU Temperature</dt><dd className="text-xs text-[#8b92a8] text-right">{hardware.gpuTemperatureC !== null ? `${hardware.gpuTemperatureC} °C` : 'Unavailable in browser'}</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">Display</dt><dd className="font-mono tabular-nums text-white">{hardware.screenResolution} @ {hardware.devicePixelRatio}x</dd></div>
            <div className="py-2.5 flex justify-between gap-3"><dt className="text-[#989fb3]">Connected Gamepads</dt><dd className="text-xs text-white text-right">{hardware.connectedGamepads.length > 0 ? hardware.connectedGamepads.join(', ') : 'None detected'}</dd></div>
          </dl>
        </Panel>
      </div>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold text-white mb-2">Sensor Disclosure</h2>
        <ul className="space-y-1.5 text-xs text-[#989fb3] list-disc list-inside">
          <li>{hardware.vramDetectionNote}</li>
          <li>{hardware.sharedMemoryNote}</li>
          <li>{hardware.gpuTempNote}</li>
        </ul>
      </Panel>
    </div>
  );
}
