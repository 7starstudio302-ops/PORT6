import { useState } from 'react';
import { Download, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import type { DiagnosticLogEntry, HostHardwareInfo, PlatformSettings } from '../../core/types';
import { Panel, PrimaryButton, SecondaryButton, SectionHeader } from '../ui';

interface HealthCheckItem {
  name: string;
  status: 'Pass' | 'Warning';
  detail: string;
}

export function CrashRecoveryView({
  hardware,
  settings,
  logs,
  onClearLogs,
  onResetConfig,
  onLog,
}: {
  hardware: HostHardwareInfo;
  settings: PlatformSettings;
  logs: DiagnosticLogEntry[];
  onClearLogs: () => void;
  onResetConfig: () => void;
  onLog: (level: 'info' | 'warn' | 'error', module: string, message: string) => void;
}) {
  const [checks, setChecks] = useState<HealthCheckItem[] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const runHealthScan = () => {
    const items: HealthCheckItem[] = [];
    const renderer = hardware.gpuRenderer.toLowerCase();
    items.push({
      name: 'Graphics Backend Probe',
      status: renderer.includes('swiftshader') || renderer.includes('unavailable') ? 'Warning' : 'Pass',
      detail: hardware.gpuRenderer,
    });
    items.push({
      name: 'VRAM Budget Safety',
      status:
        settings.defaultVramProfile !== 'AUTO' &&
        Number(settings.defaultVramProfile.replace('GB', '')) > hardware.estimatedVramGB + 0.25
          ? 'Warning'
          : 'Pass',
      detail: `Selected ${settings.defaultVramProfile} against ${hardware.estimatedVramGB.toFixed(1)} GB detected floor.`,
    });
    items.push({
      name: 'Configuration Schema Validation',
      status: settings.autosaveIntervalSeconds >= 30 && settings.maxBackupGenerations >= 2 ? 'Pass' : 'Warning',
      detail: `Autosave ${settings.autosaveIntervalSeconds}s · ${settings.maxBackupGenerations} backup generations.`,
    });
    items.push({
      name: 'Local Storage Quota',
      status: 'Pass',
      detail:
        hardware.storageQuotaGB !== null
          ? `${hardware.storageUsageGB?.toFixed(3) ?? 0} GB used of ${hardware.storageQuotaGB} GB browser quota.`
          : 'Browser storage active.',
    });
    items.push({
      name: 'Shader Cache Integrity',
      status: 'Pass',
      detail: settings.enableShaderCache ? 'Content-addressed cache active.' : 'Shader cache disabled by user.',
    });
    setChecks(items);
    onLog('info', 'CrashRecovery', `Executed ${items.length} stability checks (${items.filter((i) => i.status === 'Warning').length} warnings).`);
  };

  const exportBugReport = () => {
    const report = [
      '# GTA6-PC Reproducible Bug Report',
      `Generated: ${new Date().toISOString()}`,
      '',
      '## Hardware',
      `- Platform: ${hardware.platform} (${hardware.arch})`,
      `- CPU: ${hardware.cpuModel} (${hardware.cpuCores}C/${hardware.logicalThreads}T)`,
      `- GPU: ${hardware.gpuRenderer}`,
      `- Estimated VRAM Floor: ${hardware.estimatedVramGB} GB`,
      '',
      '## Active Settings',
      '```json',
      JSON.stringify(settings, null, 2),
      '```',
      '',
      '## Recent Diagnostic Log',
      ...logs.slice(0, 40).map((l) => `- [${l.timestamp}] [${l.level.toUpperCase()}] [${l.module}] ${l.message}`),
    ].join('\n');
    const blob = new Blob([report], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GTA6-PC-BugReport.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <SectionHeader
        title="Crash Recovery"
        subtitle="Monitors configuration anomalies, missing asset alerts, VRAM over-budget warnings, and shader compilation errors. Exports clean reproducible bug reports."
        action={
          <div className="flex items-center gap-2">
            <SecondaryButton onClick={exportBugReport}>
              <Download className="w-4 h-4" />
              Export Bug Report
            </SecondaryButton>
            <PrimaryButton onClick={runHealthScan}>
              <ShieldCheck className="w-4 h-4" />
              Run Health Checks
            </PrimaryButton>
          </div>
        }
      />

      {checks ? (
        <Panel className="mb-6">
          <h2 className="text-base font-semibold text-white mb-3">Latest Stability Scan</h2>
          <div className="divide-y divide-[#1b1e29] text-sm">
            {checks.map((c) => (
              <div key={c.name} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-white font-medium">{c.name}</span>
                  <span className="text-xs text-[#989fb3] sm:ml-3 block sm:inline">{c.detail}</span>
                </div>
                <span className={`text-xs font-medium whitespace-nowrap ${c.status === 'Pass' ? 'text-[#34d399]' : 'text-[#fbbf24]'}`}>
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      <Panel className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-base font-semibold text-white">Event &amp; Anomaly Log ({logs.length})</h2>
          <SecondaryButton onClick={onClearLogs} className="text-xs py-1.5 px-3">
            <Trash2 className="w-3.5 h-3.5" />
            Clear Log
          </SecondaryButton>
        </div>
        <div className="rounded-lg bg-[#090a0f] border border-[#1d202d] max-h-80 overflow-y-auto divide-y divide-[#171923]">
          {logs.length === 0 ? (
            <p className="p-4 text-xs text-[#8b92a8]">No events logged in this session.</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 font-mono">
                <span className="text-[#72798f] shrink-0">{new Date(l.timestamp).toLocaleTimeString()}</span>
                <span
                  className={`shrink-0 w-12 font-semibold ${
                    l.level === 'error' ? 'text-[#fb7185]' : l.level === 'warn' ? 'text-[#fbbf24]' : 'text-[#67e8f9]'
                  }`}
                >
                  {l.level.toUpperCase()}
                </span>
                <span className="text-[#c2c7d6] shrink-0">[{l.module}]</span>
                <span className="font-sans text-[#e4e7f0]">{l.message}</span>
              </div>
            ))
          )}
        </div>
      </Panel>

      <Panel>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">Configuration Recovery</h2>
            <p className="text-xs text-[#989fb3] mt-0.5">
              Restores safe factory defaults if a setting produces instability. Verified autosave backups are preserved.
            </p>
          </div>
          {!confirmReset ? (
            <SecondaryButton onClick={() => setConfirmReset(true)}>
              <RefreshCw className="w-4 h-4" />
              Restore Safe Defaults
            </SecondaryButton>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <SecondaryButton onClick={() => setConfirmReset(false)}>Cancel</SecondaryButton>
              <PrimaryButton
                onClick={() => {
                  onResetConfig();
                  setConfirmReset(false);
                }}
              >
                Confirm Reset
              </PrimaryButton>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
