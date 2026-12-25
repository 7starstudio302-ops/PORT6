import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Cpu, FileSearch, Gauge, HardDrive, Layers, Sparkles } from 'lucide-react';
import type { HostHardwareInfo, NavSectionId, OptimizationProfile, PlatformSettings } from '../../core/types';
import { computeVramBudget } from '../../core/vramManager';
import { MetricBlock, Panel, PrimaryButton, SecondaryButton } from '../ui';

interface TelemetrySample {
  cpu: number;
  ram: number;
  frameMs: number;
}

const HERO_IMG = '/src/assets/images/vice_horizon_hero_1798209561051.jpg';

export function DashboardView({
  hardware,
  settings,
  profile,
  shaderCacheCount,
  checkpointCount,
  onNavigate,
  onOptimize,
}: {
  hardware: HostHardwareInfo;
  settings: PlatformSettings;
  profile: OptimizationProfile | null;
  shaderCacheCount: number;
  checkpointCount: number;
  onNavigate: (id: NavSectionId) => void;
  onOptimize: () => void;
}) {
  const [samples, setSamples] = useState<TelemetrySample[]>([]);
  const [liveFps, setLiveFps] = useState<number>(60);
  const [latestFrameMs, setLatestFrameMs] = useState<number>(16.7);
  const [serverCpu, setServerCpu] = useState<number>(0);
  const [serverRam, setServerRam] = useState<number>(0);
  const [heroFailed, setHeroFailed] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number>(16.7);

  // Sample real browser frame pacing (lightweight) and poll real Node host CPU/RAM
  useEffect(() => {
    let last = performance.now();
    let rafId = 0;
    let active = true;
    const tick = (now: number) => {
      if (!active) return;
      const dt = Math.min(120, Math.max(4, now - last));
      last = now;
      frameRef.current = frameRef.current * 0.88 + dt * 0.12;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const poll = async () => {
      let cpu = 0;
      let ram = Math.round(((hardware.totalRamBytes - hardware.freeRamBytes) / hardware.totalRamBytes) * 100);
      try {
        const res = await fetch('/api/telemetry');
        if (res.ok) {
          const data = await res.json();
          cpu = data.cpuUsagePercent;
          ram = data.ramUsagePercent;
        }
      } catch {
        // Keep local fallback values
      }
      if (!active) return;
      const fms = Number(frameRef.current.toFixed(1));
      setLatestFrameMs(fms);
      setLiveFps(Math.min(240, Math.max(1, Math.round(1000 / fms))));
      setServerCpu(cpu);
      setServerRam(ram);
      setSamples((prev) => [...prev.slice(-39), { cpu, ram, frameMs: fms }]);
    };

    poll();
    const interval = setInterval(poll, 2000);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      clearInterval(interval);
    };
  }, [hardware.freeRamBytes, hardware.totalRamBytes]);

  // Draw crisp dual-series telemetry canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle gridlines and scale labels
    ctx.strokeStyle = '#1e2130';
    ctx.lineWidth = 1;
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#697086';
    const labels = ['60ms / 100%', '45ms / 75%', '30ms / 50%', '15ms / 25%'];
    for (let i = 0; i < 4; i++) {
      const y = (h / 4) * i + (i === 0 ? 10 : 0);
      if (i > 0) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.fillText(labels[i], 8, y + (i === 0 ? 2 : -4));
    }

    if (samples.length < 2) return;
    const stepX = w / Math.max(1, samples.length - 1);

    const drawSeries = (vals: number[], color: string, maxVal: number) => {
      ctx.beginPath();
      vals.forEach((v, i) => {
        const x = i * stepX;
        const clamped = Math.max(0, Math.min(maxVal, v));
        const y = h - (clamped / maxVal) * (h - 14) - 6;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    };

    drawSeries(
      samples.map((s) => s.frameMs),
      '#22d3ee',
      60,
    );
    drawSeries(
      samples.map((s) => s.ram),
      '#ff3e8a',
      100,
    );
  }, [samples]);

  const budget = computeVramBudget(settings.defaultVramProfile, hardware.estimatedVramGB, settings.ultraLowVram);

  return (
    <div className="space-y-6">
      {/* Vice City atmospheric header banner */}
      <div className="relative overflow-hidden rounded-xl border border-[#232634] bg-[#111218] min-h-[210px] flex items-end">
        {!heroFailed ? (
          <img
            src={HERO_IMG}
            alt="Vice City dusk coastal skyline backdrop"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#281227] via-[#111218] to-[#0f242c]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090d] via-[#09090d]/72 to-[#09090d]/30" />

        <div className="relative z-10 w-full p-6 sm:p-7 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs text-[#67e8f9] mb-2">
              Xbox-to-Windows Compatibility Engineering Platform
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              GTA6-PC Optimization &amp; Translation Workbench
            </h1>
            <p className="mt-2 text-sm text-[#c2c7d6] max-w-xl leading-relaxed">
              Analyze legal game components, translate shaders and DXGI formats, budget 4–16 GB VRAM profiles, and generate a Windows buildable repository without proprietary files or DRM bypasses.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <PrimaryButton onClick={onOptimize}>
              <Gauge className="w-4 h-4" />
              Optimize for My PC
            </PrimaryButton>
            <SecondaryButton onClick={() => onNavigate('analyzer')}>
              <FileSearch className="w-4 h-4" />
              Analyze Binary
            </SecondaryButton>
          </div>
        </div>
      </div>

      {/* Key live metrics strip (clean hairline dividers, zero nested cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 px-1">
        <MetricBlock
          label="UI Frame Pacing"
          value={`${liveFps} FPS`}
          meta={`${latestFrameMs.toFixed(1)} ms frame time (browser host)`}
          accent="cyan"
        />
        <MetricBlock
          label="Active VRAM Budget"
          value={budget.profileId === 'AUTO' ? `${(budget.targetBudgetMB / 1024).toFixed(1)} GB` : budget.label}
          meta={`${(budget.textureStreamingBudgetMB / 1024).toFixed(2)} GB texture pool · ${budget.unloadingPolicy}`}
          accent="pink"
        />
        <MetricBlock
          label="Host System Memory"
          value={`${serverRam}% used`}
          meta={`${(hardware.totalRamBytes / 1024 ** 3).toFixed(1)} GB total · ${hardware.logicalThreads} threads`}
        />
        <MetricBlock
          label="Cache & Recovery"
          value={`${shaderCacheCount} shaders`}
          meta={`${checkpointCount} verified autosave checkpoint${checkpointCount === 1 ? '' : 's'}`}
        />
      </div>

      {/* Main split: Telemetry Graph + Active Optimization Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Panel className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">Live Frame Pacing &amp; Memory Activity</h2>
              <p className="text-xs text-[#989fb3] mt-0.5">
                Browser frame time in cyan (0–60 ms) · Host RAM load in pink (0–100%)
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#989fb3]">
              CPU {serverCpu}% · {hardware.source}
            </span>
          </div>
          <div className="relative flex-1 min-h-[190px] w-full rounded-lg bg-[#0b0c12] border border-[#1d202d] p-2">
            <canvas
              ref={canvasRef}
              width={640}
              height={190}
              data-testid="dashboard-telemetry-canvas"
              className="w-full h-full block"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8b92a8]">
            <span>GPU: {hardware.gpuRenderer}</span>
            <span className="font-mono tabular-nums">Max Texture: {hardware.maxTextureSize}px</span>
          </div>
        </Panel>

        <Panel className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Active Optimization Profile</h2>
            <p className="text-xs text-[#989fb3] mt-0.5">
              {profile
                ? `Generated ${new Date(profile.generatedAt).toLocaleString()}`
                : 'No saved profile yet — click Optimize for My PC to compute hardware presets.'}
            </p>
            <dl className="mt-4 divide-y divide-[#1d202d] text-sm">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#989fb3]">Graphics Backend</dt>
                <dd className="font-mono text-white">{profile?.graphicsBackend ?? settings.preferredBackend}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#989fb3]">Target Pacing</dt>
                <dd className="font-mono tabular-nums text-[#67e8f9] text-right">
                  {profile?.targetFpsRange ?? '25–30 FPS target'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#989fb3]">Upscaling Method</dt>
                <dd className="font-mono text-white">{profile?.upscaling ?? settings.preferredUpscaling}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#989fb3]">Ultra Low VRAM</dt>
                <dd className={`font-medium ${(profile?.ultraLowVram ?? settings.ultraLowVram) ? 'text-[#ff6ba3]' : 'text-[#989fb3]'}`}>
                  {(profile?.ultraLowVram ?? settings.ultraLowVram) ? 'Enabled' : 'Disabled'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#989fb3]">Render Scale</dt>
                <dd className="font-mono tabular-nums text-white">{profile?.renderScalePercent ?? budget.renderResolutionScale}%</dd>
              </div>
            </dl>
          </div>

          <div className="mt-4 pt-3 border-t border-[#1d202d] flex items-center justify-between">
            <span className="text-xs text-[#8b92a8]">Compatibility status: Investigation Workbench</span>
            <button
              type="button"
              onClick={() => onNavigate('optimizer')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#67e8f9] hover:text-white transition-colors cursor-pointer"
            >
              Open Optimizer
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </Panel>
      </div>

      {/* Direct module links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <button
          type="button"
          onClick={() => onNavigate('shader-compiler')}
          className="text-left rounded-xl bg-[#111218] border border-[#232634] p-5 hover:border-[#22d3ee]/60 transition-colors cursor-pointer group"
        >
          <Layers className="w-5 h-5 text-[#22d3ee] mb-3" />
          <h3 className="text-sm font-semibold text-white group-hover:text-[#67e8f9] transition-colors">
            Shader Compiler &amp; Translator
          </h3>
          <p className="mt-1 text-xs text-[#989fb3] leading-relaxed">
            Parse HLSL shaders, inspect lowered IR operations, translate to GLSL/SPIR-V previews, and verify cache keys.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('texture-upscaler')}
          className="text-left rounded-xl bg-[#111218] border border-[#232634] p-5 hover:border-[#ff3e8a]/60 transition-colors cursor-pointer group"
        >
          <Sparkles className="w-5 h-5 text-[#ff3e8a] mb-3" />
          <h3 className="text-sm font-semibold text-white group-hover:text-[#ff6ba3] transition-colors">
            Material-Safe Texture Upscaler
          </h3>
          <p className="mt-1 text-xs text-[#989fb3] leading-relaxed">
            Upscale textures 2x or 4x with Catmull-Rom resampling, denoising, sharpening, and normal-map unit renormalization.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('about')}
          className="text-left rounded-xl bg-[#111218] border border-[#232634] p-5 hover:border-[#393f56] transition-colors cursor-pointer group"
        >
          <Cpu className="w-5 h-5 text-[#c2c7d6] mb-3" />
          <h3 className="text-sm font-semibold text-white">GitHub Repository &amp; Release Artifacts</h3>
          <p className="mt-1 text-xs text-[#989fb3] leading-relaxed">
            Inspect C++20 engine code, Inno Setup script, and GitHub Actions workflow, or download ZIP bundles and SHA256 sums.
          </p>
        </button>
      </div>

      {/* Honest disclaimer strip */}
      <div className="flex items-start gap-3 text-xs text-[#8b92a8] pt-2 border-t border-[#1c1f2b]">
        <HardDrive className="w-4 h-4 shrink-0 text-[#72798f] mt-0.5" />
        <p className="leading-relaxed">
          GTA6-PC does not include retail game files, DRM bypasses, or fabricated FPS benchmarks. Browser sandbox hardware telemetry reports real available host values and explicitly marks restricted sensors (dedicated VRAM bytes, GPU core temperature, Windows DXGI APIs).
        </p>
      </div>
    </div>
  );
}
