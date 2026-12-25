import { useState } from 'react';
import { Timer } from 'lucide-react';
import { analyzeInstructionSnippet, CPU_ISA_MATRIX } from '../../core/cpuCompatibility';
import type { HostHardwareInfo } from '../../core/types';
import { Panel, PrimaryButton, SecondaryButton, SectionHeader } from '../ui';

const DEFAULT_ASM = `; Sample Xbox Series X (Zen 2) transform loop
vmovaps ymm0, [rcx]
vfmadd213ps ymm0, ymm1, ymm2
popcnt eax, r8d
lzcnt ebx, r9d
rdtscp`;

export function CpuCompatibilityView({ hardware }: { hardware: HostHardwareInfo }) {
  const [asmInput, setAsmInput] = useState(DEFAULT_ASM);
  const [scanResult, setScanResult] = useState(() => analyzeInstructionSnippet(DEFAULT_ASM));
  const [timerResult, setTimerResult] = useState<{ avgMs: number; maxJitterMs: number; iterations: number } | null>(null);

  const runScan = () => {
    setScanResult(analyzeInstructionSnippet(asmInput));
  };

  const runTimingCheck = () => {
    const samples: number[] = [];
    for (let i = 0; i < 60; i++) {
      const t0 = performance.now();
      let acc = 0;
      for (let j = 0; j < 25000; j++) acc += Math.sqrt(j + 1);
      if (acc < 0) break;
      samples.push(performance.now() - t0);
    }
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
    const maxJitter = Math.max(...samples) - Math.min(...samples);
    setTimerResult({
      avgMs: Number(avg.toFixed(3)),
      maxJitterMs: Number(maxJitter.toFixed(3)),
      iterations: samples.length,
    });
  };

  return (
    <div>
      <SectionHeader
        title="CPU Compatibility"
        subtitle="Compares Xbox Series X|S (AMD Zen 2) and Xbox One (Jaguar) instruction-set assumptions against your host CPU architecture, with an interactive assembly scanner and QPC-equivalent timing check."
        action={
          <SecondaryButton onClick={runTimingCheck}>
            <Timer className="w-4 h-4" />
            Run Timing Check
          </SecondaryButton>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6">
        <Panel className="lg:col-span-5">
          <h2 className="text-base font-semibold text-white mb-3">Host Processor Summary</h2>
          <dl className="divide-y divide-[#1d202d] text-sm">
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#989fb3]">CPU Model</dt>
              <dd className="text-white text-right truncate max-w-[260px]">{hardware.cpuModel}</dd>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Architecture</dt>
              <dd className="font-mono text-[#67e8f9]">{hardware.arch}</dd>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Physical / Logical</dt>
              <dd className="font-mono tabular-nums text-white">{hardware.cpuCores}C / {hardware.logicalThreads}T</dd>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Xbox Series X Target</dt>
              <dd className="font-mono text-white">8C / 16T Zen 2 (3.8 GHz)</dd>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-[#989fb3]">Windows ABI Alignment</dt>
              <dd className="text-[#34d399]">MS x64 compatible</dd>
            </div>
          </dl>
          {timerResult ? (
            <div className="mt-4 pt-3 border-t border-[#1d202d] text-xs font-mono text-[#c2c7d6] space-y-1">
              <div>Monotonic Clock Samples: <span className="text-white">{timerResult.iterations}</span></div>
              <div>Avg Work Unit: <span className="text-[#67e8f9]">{timerResult.avgMs} ms</span> · Max Jitter: <span className="text-[#ff6ba3]">{timerResult.maxJitterMs} ms</span></div>
            </div>
          ) : null}
        </Panel>

        <Panel className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-base font-semibold text-white">Instruction Sequence Analyzer</h2>
            <PrimaryButton onClick={runScan} className="text-xs py-1.5 px-3">Scan Sequence</PrimaryButton>
          </div>
          <textarea
            aria-label="x86-64 assembly instruction sequence"
            value={asmInput}
            onChange={(e) => setAsmInput(e.target.value)}
            rows={6}
            spellCheck={false}
            className="w-full rounded-lg bg-[#090a0f] border border-[#232634] p-3 text-xs font-mono text-[#e4e7f0] focus:outline-none focus:border-[#22d3ee]"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#989fb3]">
              Extensions: <span className="font-mono text-[#67e8f9]">{scanResult.detectedExtensions.join(', ') || 'None detected'}</span>
            </span>
            <span className="font-mono text-[#c2c7d6]">
              {scanResult.totalLines} instructions · {scanResult.requiresModernCpu ? 'Requires Zen 2 / Haswell+' : 'Legacy x64 baseline'}
            </span>
          </div>
          {scanResult.warnings.length > 0 ? (
            <ul className="mt-2 space-y-1 text-xs text-[#fbbf24]">
              {scanResult.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
        </Panel>
      </div>

      <Panel>
        <h2 className="text-base font-semibold text-white mb-3">ISA Extension Compatibility Matrix</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#232634] text-xs text-[#989fb3]">
                <th className="py-2 pr-4 font-medium">Extension</th>
                <th className="py-2 pr-4 font-medium">Xbox Series X</th>
                <th className="py-2 pr-4 font-medium">Xbox One</th>
                <th className="py-2 pr-4 font-medium">Typical PC Support</th>
                <th className="py-2 pr-4 font-medium">Impact</th>
                <th className="py-2 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b1e29]">
              {CPU_ISA_MATRIX.map((row) => (
                <tr key={row.isa}>
                  <td className="py-2.5 pr-4 font-mono text-white whitespace-nowrap">{row.isa}</td>
                  <td className="py-2.5 pr-4 text-xs text-[#34d399]">{row.xboxSeriesX ? 'Required' : 'Optional'}</td>
                  <td className="py-2.5 pr-4 text-xs text-[#989fb3]">{row.xboxOne ? 'Present' : 'Absent'}</td>
                  <td className="py-2.5 pr-4 text-xs text-[#c2c7d6]">{row.typicalPcSupport}</td>
                  <td className="py-2.5 pr-4 text-xs text-[#67e8f9]">{row.impact}</td>
                  <td className="py-2.5 text-xs text-[#989fb3]">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
