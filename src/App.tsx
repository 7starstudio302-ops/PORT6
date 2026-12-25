/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  Activity,
  Code2,
  Cpu,
  FileSearch,
  Gauge,
  HardDrive,
  Info,
  Layers,
  LayoutDashboard,
  Menu,
  MemoryStick,
  MonitorCheck,
  Save,
  Settings,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { appendCheckpointAtomic, createCheckpoint, type SaveCheckpoint } from './core/autosaveEngine';
import { buildOptimizationProfile } from './core/optimizer';
import {
  DEFAULT_SETTINGS,
  NAV_ITEMS,
  type DiagnosticLogEntry,
  type HostHardwareInfo,
  type NavSectionId,
  type OptimizationProfile,
  type PlatformSettings,
  type VramProfileId,
} from './core/types';
import { probeHostHardware } from './utils/hardwareProbe';
import { AboutRepoView } from './components/views/AboutRepoView';
import { AutosaveView } from './components/views/AutosaveView';
import { CompatibilityView } from './components/views/CompatibilityView';
import { CpuCompatibilityView } from './components/views/CpuCompatibilityView';
import { CrashRecoveryView } from './components/views/CrashRecoveryView';
import { DashboardView } from './components/views/DashboardView';
import { DiagnosticsView } from './components/views/DiagnosticsView';
import { GameAnalyzerView } from './components/views/GameAnalyzerView';
import { GraphicsTranslatorView } from './components/views/GraphicsTranslatorView';
import { HardwareInfoView } from './components/views/HardwareInfoView';
import { OptimizerView } from './components/views/OptimizerView';
import { SettingsView } from './components/views/SettingsView';
import { ShaderCompilerView, type CachedShaderEntry } from './components/views/ShaderCompilerView';
import { TextureUpscalerView } from './components/views/TextureUpscalerView';
import { VramManagerView } from './components/views/VramManagerView';
import { PrimaryButton } from './components/ui';

const STORAGE_KEYS = {
  settings: 'gta6pc.settings.v1',
  profile: 'gta6pc.profile.v1',
  shaders: 'gta6pc.shaderCache.v1',
  checkpoints: 'gta6pc.checkpoints.v1',
  logs: 'gta6pc.logs.v1',
};

const ICON_MAP: Record<NavSectionId, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  analyzer: FileSearch,
  compatibility: MonitorCheck,
  'shader-compiler': Code2,
  'graphics-translator': Layers,
  'cpu-compatibility': Cpu,
  'vram-manager': MemoryStick,
  'texture-upscaler': Sparkles,
  optimizer: Gauge,
  autosave: Save,
  'crash-recovery': ShieldAlert,
  hardware: HardDrive,
  diagnostics: Activity,
  settings: Settings,
  about: Info,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const FALLBACK_HW: HostHardwareInfo = {
  source: 'browser-only',
  platform: 'Detecting...',
  arch: 'x64',
  osRelease: '',
  cpuModel: 'Scanning host processor...',
  cpuCores: 4,
  logicalThreads: 4,
  totalRamBytes: 8 * 1024 ** 3,
  freeRamBytes: 4 * 1024 ** 3,
  loadAvg: [0, 0, 0],
  uptimeSeconds: 0,
  nodeVersion: 'N/A',
  gpuVendor: 'Scanning...',
  gpuRenderer: 'Scanning WebGL renderer...',
  webglVersion: 'WebGL 2.0',
  maxTextureSize: 8192,
  maxAnisotropy: 1,
  estimatedVramGB: 8,
  vramDetectionMethod: 'device-memory-heuristic',
  vramDetectionNote: 'Detecting GPU capabilities...',
  sharedMemoryNote: 'Available on native Windows via DXGI.',
  storageQuotaGB: null,
  storageUsageGB: null,
  dx12Indicator: 'Checking...',
  vulkanIndicator: 'Checking...',
  gpuTemperatureC: null,
  gpuTempNote: 'Unavailable in browser sandbox.',
  connectedGamepads: [],
  screenResolution: '1920x1080',
  devicePixelRatio: 1,
};

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [hardware, setHardware] = useState<HostHardwareInfo>(FALLBACK_HW);
  const [scanningHw, setScanningHw] = useState(true);

  const [settings, setSettings] = useState<PlatformSettings>(() =>
    ({ ...DEFAULT_SETTINGS, ...loadJson<Partial<PlatformSettings>>(STORAGE_KEYS.settings, {}) }),
  );
  const [profile, setProfile] = useState<OptimizationProfile | null>(() =>
    loadJson<OptimizationProfile | null>(STORAGE_KEYS.profile, null),
  );
  const [shaderCache, setShaderCache] = useState<CachedShaderEntry[]>(() =>
    loadJson<CachedShaderEntry[]>(STORAGE_KEYS.shaders, []),
  );
  const [checkpoints, setCheckpoints] = useState<SaveCheckpoint[]>(() => {
    const saved = loadJson<SaveCheckpoint[]>(STORAGE_KEYS.checkpoints, []);
    if (saved.length > 0) return saved;
    return [createCheckpoint('Initial Clean Configuration', DEFAULT_SETTINGS, 'crash-recovery')];
  });
  const [logs, setLogs] = useState<DiagnosticLogEntry[]>(() => {
    const saved = loadJson<DiagnosticLogEntry[]>(STORAGE_KEYS.logs, []);
    if (saved.length > 0) return saved;
    return [
      {
        id: 'boot-1',
        timestamp: new Date().toISOString(),
        level: 'info',
        module: 'Launcher',
        message: 'GTA6-PC engineering platform initialized (legal clean-room mode).',
      },
    ];
  });

  const addLog = (level: 'info' | 'warn' | 'error', module: string, message: string) => {
    setLogs((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: new Date().toISOString(), level, module, message },
      ...prev.slice(0, 99),
    ]);
  };

  const scanHardware = async () => {
    setScanningHw(true);
    const hw = await probeHostHardware();
    setHardware(hw);
    setScanningHw(false);
    addLog('info', 'HardwareDetection', `Scanned ${hw.source}: ${hw.cpuCores}C/${hw.logicalThreads}T, ${(hw.totalRamBytes / 1024 ** 3).toFixed(1)} GB RAM, GPU ${hw.gpuRenderer}.`);
  };

  useEffect(() => {
    void scanHardware();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings)); } catch { /* ignore quota */ }
  }, [settings]);

  useEffect(() => {
    try {
      if (profile) localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch { /* ignore */ }
  }, [profile]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.shaders, JSON.stringify(shaderCache)); } catch { /* ignore */ }
  }, [shaderCache]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.checkpoints, JSON.stringify(checkpoints)); } catch { /* ignore */ }
  }, [checkpoints]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(logs)); } catch { /* ignore */ }
  }, [logs]);

  const updateSettings = (patch: Partial<PlatformSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleOptimize = () => {
    const pre = createCheckpoint('Pre-Optimization Checkpoint', settings, 'pre-optimize');
    setCheckpoints((prev) => appendCheckpointAtomic(prev, pre, settings.maxBackupGenerations).list);

    const nextProfile = buildOptimizationProfile(hardware, settings.preferredBackend, settings.ultraLowVram ? true : undefined);
    setProfile(nextProfile);
    updateSettings({
      defaultVramProfile: nextProfile.vramProfile,
      ultraLowVram: nextProfile.ultraLowVram,
      preferredUpscaling: nextProfile.upscaling,
      sharpeningStrength: nextProfile.sharpening,
    });
    addLog(
      'info',
      'PerformanceOptimizer',
      `Generated ${nextProfile.vramProfile} profile (${nextProfile.renderScalePercent}% scale, ${nextProfile.upscaling}, UltraLow=${nextProfile.ultraLowVram}).`,
    );
    setActiveNav('optimizer');
  };

  const handleCreateCheckpoint = (label: string) => {
    const chk = createCheckpoint(label, { settings, profile }, 'manual');
    setCheckpoints((prev) => appendCheckpointAtomic(prev, chk, settings.maxBackupGenerations).list);
    addLog('info', 'Autosave', `Saved verified checkpoint "${label}" (${chk.checksum}).`);
  };

  const handleRestoreCheckpoint = (chk: SaveCheckpoint) => {
    try {
      const data = JSON.parse(chk.payload) as Partial<PlatformSettings> & { settings?: PlatformSettings; profile?: OptimizationProfile | null };
      if (data.settings) {
        setSettings(data.settings);
        if (data.profile !== undefined) setProfile(data.profile);
      } else {
        setSettings({ ...DEFAULT_SETTINGS, ...data });
      }
      addLog('info', 'Autosave', `Restored settings from checkpoint "${chk.label}".`);
    } catch {
      addLog('error', 'Autosave', `Failed to parse checkpoint "${chk.label}".`);
    }
  };

  const handleSimulateCorruption = (): string => {
    const good = checkpoints[0];
    if (!good) return 'Create at least one valid checkpoint first.';
    const tampered = { ...good, id: 'corrupt-test', payload: '{"corrupted":true}' };
    const result = appendCheckpointAtomic(checkpoints, tampered, settings.maxBackupGenerations);
    if (!result.accepted) {
      addLog('warn', 'Autosave', 'Corruption guard blocked invalid checkpoint write; last known-good backup preserved.');
      return result.error ?? 'Blocked invalid save write.';
    }
    return 'Unexpectedly accepted corrupted save.';
  };

  const handleCacheShader = (entry: CachedShaderEntry) => {
    if (!settings.enableShaderCache) return;
    setShaderCache((prev) => [entry, ...prev.filter((p) => p.hash !== entry.hash)].slice(0, 40));
  };

  const handleResetDefaults = () => {
    setSettings(DEFAULT_SETTINGS);
    addLog('info', 'CrashRecovery', 'Configuration reset to safe factory defaults.');
  };

  const currentItem = NAV_ITEMS.find((n) => n.id === activeNav) ?? NAV_ITEMS[0];
  const groups: Array<'Overview' | 'Compatibility' | 'Graphics & Memory' | 'System & Tools'> = [
    'Overview',
    'Compatibility',
    'Graphics & Memory',
    'System & Tools',
  ];

  const selectNav = (id: NavSectionId) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#09090d] text-[#eceef4] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Sidebar Navigation (15 requested modules) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[252px] bg-[#0d0e14] border-r border-[#1f2230] flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#1f2230] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => selectNav('dashboard')}
            className="text-left focus-visible:outline-none cursor-pointer"
          >
            <span className="font-display text-lg font-bold tracking-tight text-white">
              GTA6<span className="text-[#ff3e8a]">-PC</span>
            </span>
          </button>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-[#989fb3] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Primary modules" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {groups.map((group) => (
            <div key={group}>
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#72798f]">
                {group}
              </div>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                  const Icon = ICON_MAP[item.id];
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectNav(item.id)}
                      className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors text-left cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1b1521] text-white font-medium'
                          : 'text-[#a5acc2] hover:text-white hover:bg-[#151822]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#ff3e8a]' : 'text-[#72798f]'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-[#1f2230] text-[11px] text-[#72798f] leading-snug shrink-0">
          Open-source Windows compatibility platform · Clean-room tools only
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-[#09090d]/95 backdrop-blur border-b border-[#1f2230] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#c2c7d6] hover:bg-[#171922] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#72798f] hidden sm:inline whitespace-nowrap">GTA6-PC</span>
              <span className="text-[#393f56] hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-white truncate">{currentItem.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs font-mono tabular-nums text-[#989fb3] whitespace-nowrap">
              {settings.defaultVramProfile === 'AUTO' ? `${hardware.estimatedVramGB.toFixed(1)} GB` : settings.defaultVramProfile} · {settings.preferredBackend}
            </span>
            {activeNav !== 'dashboard' && activeNav !== 'optimizer' ? (
              <PrimaryButton onClick={handleOptimize} className="text-xs sm:text-sm py-1.5 px-3 sm:px-4">
                <Gauge className="w-4 h-4" />
                <span className="hidden sm:inline">Optimize for My PC</span>
                <span className="sm:hidden">Optimize</span>
              </PrimaryButton>
            ) : null}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeNav === 'dashboard' ? (
            <DashboardView
              hardware={hardware}
              settings={settings}
              profile={profile}
              shaderCacheCount={shaderCache.length}
              checkpointCount={checkpoints.length}
              onNavigate={selectNav}
              onOptimize={handleOptimize}
            />
          ) : null}

          {activeNav === 'analyzer' ? <GameAnalyzerView onLog={addLog} /> : null}

          {activeNav === 'compatibility' ? <CompatibilityView /> : null}

          {activeNav === 'shader-compiler' ? (
            <ShaderCompilerView
              defaultBackend={settings.preferredBackend}
              cache={shaderCache}
              onCacheShader={handleCacheShader}
              onClearCache={() => setShaderCache([])}
              onLog={addLog}
            />
          ) : null}

          {activeNav === 'graphics-translator' ? <GraphicsTranslatorView /> : null}

          {activeNav === 'cpu-compatibility' ? <CpuCompatibilityView hardware={hardware} /> : null}

          {activeNav === 'vram-manager' ? (
            <VramManagerView
              hardware={hardware}
              activeProfile={settings.defaultVramProfile}
              ultraLowVram={settings.ultraLowVram}
              onChangeProfile={(id: VramProfileId) => updateSettings({ defaultVramProfile: id })}
              onToggleUltraLow={(enabled) => updateSettings({ ultraLowVram: enabled })}
            />
          ) : null}

          {activeNav === 'texture-upscaler' ? <TextureUpscalerView onLog={addLog} /> : null}

          {activeNav === 'optimizer' ? (
            <OptimizerView
              hardware={hardware}
              profile={profile}
              preferredBackend={settings.preferredBackend}
              onChangeBackend={(b) => updateSettings({ preferredBackend: b })}
              onOptimize={handleOptimize}
            />
          ) : null}

          {activeNav === 'autosave' ? (
            <AutosaveView
              checkpoints={checkpoints}
              settings={settings}
              onCreateCheckpoint={handleCreateCheckpoint}
              onRestoreCheckpoint={handleRestoreCheckpoint}
              onSimulateCorruption={handleSimulateCorruption}
              onUpdateSettings={updateSettings}
            />
          ) : null}

          {activeNav === 'crash-recovery' ? (
            <CrashRecoveryView
              hardware={hardware}
              settings={settings}
              logs={logs}
              onClearLogs={() => setLogs([])}
              onResetConfig={handleResetDefaults}
              onLog={addLog}
            />
          ) : null}

          {activeNav === 'hardware' ? (
            <HardwareInfoView hardware={hardware} refreshing={scanningHw} onRefresh={() => void scanHardware()} />
          ) : null}

          {activeNav === 'diagnostics' ? <DiagnosticsView hardware={hardware} onLog={addLog} /> : null}

          {activeNav === 'settings' ? (
            <SettingsView
              settings={settings}
              shaderCacheCount={shaderCache.length}
              onUpdate={updateSettings}
              onClearShaderCache={() => setShaderCache([])}
              onResetDefaults={handleResetDefaults}
            />
          ) : null}

          {activeNav === 'about' ? <AboutRepoView /> : null}
        </main>
      </div>
    </div>
  );
}
