import { useState } from 'react';
import { Download, Play } from 'lucide-react';
import { analyzeBinaryBuffer, buildSyntheticDxilFixture, buildSyntheticPe64Fixture, calculateShannonEntropy } from '../../core/binaryAnalyzer';
import { compileShaderSource, SAMPLE_SHADERS } from '../../core/shaderCompiler';
import { calculateTextureMemory, TEXTURE_FORMAT_MAPPINGS } from '../../core/graphicsTranslator';
import { computeVramBudget } from '../../core/vramManager';
import { generateSampleTexture, normalizeNormalVector, upscaleRgbaBuffer } from '../../core/textureUpscaler';
import { appendCheckpointAtomic, createCheckpoint, verifyCheckpointIntegrity } from '../../core/autosaveEngine';
import { analyzeInstructionSnippet } from '../../core/cpuCompatibility';
import { buildOptimizationProfile } from '../../core/optimizer';
import type { HostHardwareInfo } from '../../core/types';
import { Panel, PrimaryButton, SecondaryButton, SectionHeader } from '../ui';

interface TestOutcome {
  name: string;
  suite: string;
  passed: boolean;
  durationMs: number;
  detail: string;
}

export function DiagnosticsView({
  hardware,
  onLog,
}: {
  hardware: HostHardwareInfo;
  onLog: (level: 'info' | 'warn' | 'error', module: string, message: string) => void;
}) {
  const [outcomes, setOutcomes] = useState<TestOutcome[]>([]);
  const [ranAt, setRanAt] = useState<string | null>(null);

  const runAllTests = () => {
    const cases: Array<{ name: string; suite: string; fn: () => string }> = [
      {
        name: 'PE64 Xbox Header Parser',
        suite: 'XboxAnalyzer',
        fn: () => {
          const r = analyzeBinaryBuffer('test.exe', buildSyntheticPe64Fixture(true));
          if (r.format !== 'PE32+ (64-bit)' || r.sections.length !== 2) throw new Error('Header parse mismatch');
          return `Parsed ${r.format}, ${r.sections.length} sections, entropy ${r.entropyBitsPerByte}.`;
        },
      },
      {
        name: 'DXIL Container Detection & Entropy',
        suite: 'XboxAnalyzer',
        fn: () => {
          const r = analyzeBinaryBuffer('shader.dxil', buildSyntheticDxilFixture());
          if (r.format !== 'DXIL Container') throw new Error('Failed DXIL FourCC detection');
          if (calculateShannonEntropy(new Uint8Array(32).fill(7)) !== 0) throw new Error('Entropy zero check failed');
          return 'DXIL FourCC and Shannon entropy verified.';
        },
      },
      {
        name: 'HLSL Compile & Error Guard',
        suite: 'ShaderCompiler',
        fn: () => {
          const ok = compileShaderSource(SAMPLE_SHADERS.pixelPbr.code, 'DX12');
          const bad = compileShaderSource('float4 main() { return float4(1);', 'DX12');
          if (!ok.success || bad.success) throw new Error('Validator accepted invalid shader or rejected valid shader');
          return `IR lowered (${ok.irOps.length} ops), syntax error caught.`;
        },
      },
      {
        name: 'Shader Translation Preview (GLSL/SPIR-V)',
        suite: 'ShaderCompiler',
        fn: () => {
          const vs = compileShaderSource(SAMPLE_SHADERS.vertexSkin.code, 'Vulkan');
          if (!vs.spirvDisassembly.includes('OpEntryPoint Vertex') || !vs.translatedGlsl.includes('#version 300 es')) {
            throw new Error('Missing translated output');
          }
          return `Cache key ${vs.cacheHash} produced Vertex SPIR-V & GLSL.`;
        },
      },
      {
        name: 'DXGI / Vulkan Format & Mip Memory Math',
        suite: 'GraphicsTranslator',
        fn: () => {
          const bc7 = TEXTURE_FORMAT_MAPPINGS.find((f) => f.dxgiFormat === 'DXGI_FORMAT_BC7_UNORM_SRGB')!;
          const m = calculateTextureMemory(1024, 1024, bc7.bitsPerPixel, true);
          if (m.mipLevels !== 11 || m.withMipsBytes <= m.baseBytes) throw new Error('Incorrect mip math');
          return `1024x1024 BC7 = ${m.formattedTotal} across ${m.mipLevels} mips.`;
        },
      },
      {
        name: 'VRAM Budget & Overflow Warning',
        suite: 'VRAMManager',
        fn: () => {
          const n = computeVramBudget('8GB', 8, false);
          const l = computeVramBudget('8GB', 8, true);
          const o = computeVramBudget('16GB', 4, false);
          if (l.textureStreamingBudgetMB >= n.textureStreamingBudgetMB || !o.exceedsHardware) {
            throw new Error('VRAM policy mismatch');
          }
          return 'Ultra Low VRAM trimmed pool; 16 GB on 4 GB flagged over budget.';
        },
      },
      {
        name: 'Texture Upscaler Normal Renormalization',
        suite: 'TextureUpscaler',
        fn: () => {
          const [r, g, b] = normalizeNormalVector(255, 255, 132);
          const mag = Math.hypot((r / 255) * 2 - 1, (g / 255) * 2 - 1, (b / 255) * 2 - 1);
          const up = upscaleRgbaBuffer(generateSampleTexture('normal', 16), 16, 16, {
            scale: 2,
            mapType: 'normal',
            sharpen: 25,
            denoise: 10,
            detailBoost: 15,
            preserveNormalUnitLength: true,
          });
          if (Math.abs(mag - 1) > 0.04 || up.width !== 32) throw new Error('Upscale validation failed');
          return `Unit magnitude ${mag.toFixed(3)}, output ${up.width}x${up.height}.`;
        },
      },
      {
        name: 'Autosave Atomic Integrity & Corruption Rejection',
        suite: 'Autosave',
        fn: () => {
          const good = createCheckpoint('Good', { a: 1 }, 'manual');
          const bad = { ...good, payload: '{"a":999}' };
          const res = appendCheckpointAtomic([good], bad, 4);
          if (!verifyCheckpointIntegrity(good).valid || res.accepted) throw new Error('Corruption bypassed guard');
          return 'Corrupted payload rejected; last known-good backup intact.';
        },
      },
      {
        name: 'CPU ISA Sequence & Optimizer Check',
        suite: 'Optimizer',
        fn: () => {
          const scan = analyzeInstructionSnippet('vfmadd213ps ymm0, ymm1, ymm2');
          const prof = buildOptimizationProfile(hardware, 'DX12');
          if (!scan.detectedExtensions.includes('FMA3') || !prof.targetFpsRange) throw new Error('Check failed');
          return `Detected FMA3; generated ${prof.vramProfile} preset.`;
        },
      },
    ];

    const results: TestOutcome[] = cases.map((c) => {
      const t0 = performance.now();
      try {
        const detail = c.fn();
        return {
          name: c.name,
          suite: c.suite,
          passed: true,
          durationMs: Number((performance.now() - t0).toFixed(2)),
          detail,
        };
      } catch (err) {
        return {
          name: c.name,
          suite: c.suite,
          passed: false,
          durationMs: Number((performance.now() - t0).toFixed(2)),
          detail: err instanceof Error ? err.message : String(err),
        };
      }
    });

    setOutcomes(results);
    setRanAt(new Date().toISOString());
    const passed = results.filter((r) => r.passed).length;
    onLog(passed === results.length ? 'info' : 'error', 'Diagnostics', `Automated verification finished: ${passed}/${results.length} passed.`);
  };

  const exportReport = () => {
    const payload = { ranAt, hardware: hardware.gpuRenderer, results: outcomes };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GTA6-PC-Diagnostics-Report.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const passCount = outcomes.filter((o) => o.passed).length;

  return (
    <div>
      <SectionHeader
        title="Diagnostics"
        subtitle="Executes live deterministic tests across the binary analyzer, shader compiler, graphics translator, VRAM manager, texture upscaler, autosave engine, and optimizer."
        action={
          outcomes.length > 0 ? (
            <div className="flex items-center gap-2">
              <SecondaryButton onClick={exportReport}>
                <Download className="w-4 h-4" />
                Export JSON
              </SecondaryButton>
              <PrimaryButton onClick={runAllTests}>
                <Play className="w-4 h-4" />
                Run Again
              </PrimaryButton>
            </div>
          ) : null
        }
      />

      <Panel>
        {outcomes.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-[#c2c7d6] mb-3">Ready to verify all 9 subsystem checks directly in this browser session.</p>
            <PrimaryButton onClick={runAllTests}>
              <Play className="w-4 h-4" />
              Run All Tests
            </PrimaryButton>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-[#1d202d] text-sm">
              <span className="text-white font-semibold">
                {passCount} / {outcomes.length} Passed
              </span>
              <span className="text-xs font-mono text-[#989fb3]">
                Executed {ranAt ? new Date(ranAt).toLocaleTimeString() : ''}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#232634] text-xs text-[#989fb3]">
                    <th className="py-2 pr-4 font-medium">Test Case</th>
                    <th className="py-2 pr-4 font-medium">Module</th>
                    <th className="py-2 pr-4 font-medium">Result</th>
                    <th className="py-2 pr-4 text-right font-medium">Time</th>
                    <th className="py-2 font-medium">Verification Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b1e29]">
                  {outcomes.map((o) => (
                    <tr key={o.name}>
                      <td className="py-2.5 pr-4 text-white font-medium whitespace-nowrap">{o.name}</td>
                      <td className="py-2.5 pr-4 text-xs font-mono text-[#989fb3]">{o.suite}</td>
                      <td className={`py-2.5 pr-4 text-xs font-medium ${o.passed ? 'text-[#34d399]' : 'text-[#fb7185]'}`}>
                        {o.passed ? 'PASS' : 'FAIL'}
                      </td>
                      <td className="py-2.5 pr-4 text-xs font-mono tabular-nums text-right text-[#c2c7d6]">
                        {o.durationMs.toFixed(2)} ms
                      </td>
                      <td className="py-2.5 text-xs text-[#989fb3]">{o.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
