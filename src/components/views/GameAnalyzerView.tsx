import React, { useState } from 'react';
import { Download, FileCode2, Upload } from 'lucide-react';
import {
  analyzeBinaryBuffer,
  buildSyntheticDxilFixture,
  buildSyntheticPe64Fixture,
  type BinaryAnalysisResult,
} from '../../core/binaryAnalyzer';
import { Panel, PrimaryButton, SecondaryButton, SectionHeader, StatusText } from '../ui';

export function GameAnalyzerView({
  onLog,
}: {
  onLog: (level: 'info' | 'warn' | 'error', module: string, message: string) => void;
}) {
  const [result, setResult] = useState<BinaryAnalysisResult | null>(() =>
    analyzeBinaryBuffer('synthetic_xbox_test.exe', buildSyntheticPe64Fixture(true)),
  );
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    if (file.size > 64 * 1024 * 1024) {
      setError('File exceeds 64 MB browser inspection cap. Inspect headers locally with gta6pc_cli.exe on Windows.');
      onLog('warn', 'GameAnalyzer', `Rejected oversized file ${file.name} (${file.size} bytes).`);
      return;
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    const parsed = analyzeBinaryBuffer(file.name, buf);
    setResult(parsed);
    onLog('info', 'GameAnalyzer', `Analyzed ${file.name} — ${parsed.format}, ${parsed.architecture}, entropy ${parsed.entropyBitsPerByte} bits/byte.`);
  };

  const runFixture = (name: string, bytes: Uint8Array) => {
    setError(null);
    const parsed = analyzeBinaryBuffer(name, bytes);
    setResult(parsed);
    onLog('info', 'GameAnalyzer', `Loaded synthetic fixture ${name} (${parsed.format}).`);
  };

  const exportReport = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.fileName.replace(/[^a-z0-9._-]/gi, '_')}-analysis.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <SectionHeader
        title="Game Analyzer"
        subtitle="Read-only inspection of legally accessible executables, shader containers (DXBC/DXIL/SPIR-V), and synthetic Xbox header fixtures. No DRM bypass or decryption is performed."
        action={
          result ? (
            <SecondaryButton onClick={exportReport}>
              <Download className="w-4 h-4" />
              Export Report
            </SecondaryButton>
          ) : null
        }
      />

      <Panel className="mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <label className="flex-1 flex items-center gap-4 rounded-lg border border-dashed border-[#34384e] bg-[#0b0c12] px-5 py-4 hover:border-[#22d3ee]/60 transition-colors cursor-pointer">
            <Upload className="w-5 h-5 text-[#22d3ee] shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">Select or drop a local binary, shader, or JSON manifest</p>
              <p className="text-xs text-[#989fb3]">Parsed strictly in browser memory (up to 64 MB). Nothing is uploaded.</p>
            </div>
            <input
              type="file"
              className="sr-only"
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
              }}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <PrimaryButton onClick={() => runFixture('synthetic_xbox_test.exe', buildSyntheticPe64Fixture(true))}>
              <FileCode2 className="w-4 h-4" />
              Xbox PE64 Fixture
            </PrimaryButton>
            <SecondaryButton onClick={() => runFixture('synthetic_win64.exe', buildSyntheticPe64Fixture(false))}>
              Win64 PE Fixture
            </SecondaryButton>
            <SecondaryButton onClick={() => runFixture('synthetic_sm6_5.dxil', buildSyntheticDxilFixture())}>
              DXIL Fixture
            </SecondaryButton>
          </div>
        </div>
        {error ? <p className="mt-3 text-xs text-[#fb7185]">{error}</p> : null}
      </Panel>

      {result ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <Panel className="lg:col-span-5">
              <h2 className="text-base font-semibold text-white mb-3">Architecture &amp; Header Identification</h2>
              <dl className="divide-y divide-[#1d202d] text-sm">
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#989fb3]">File Name</dt>
                  <dd className="font-mono text-white truncate max-w-[220px]">{result.fileName}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#989fb3]">Detected Format</dt>
                  <dd className="font-mono text-[#67e8f9]">{result.format}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#989fb3]">CPU / Bytecode Arch</dt>
                  <dd className="font-mono text-white">{result.architecture}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#989fb3]">Magic Signature</dt>
                  <dd className="font-mono text-[#c2c7d6] text-xs">{result.magicHex || 'N/A'}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#989fb3]">Subsystem</dt>
                  <dd className="text-white text-right">{result.subsystem}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#989fb3]">Shannon Entropy</dt>
                  <dd className="font-mono tabular-nums text-[#ff6ba3]">{result.entropyBitsPerByte.toFixed(3)} / 8.000</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#989fb3]">Size</dt>
                  <dd className="font-mono tabular-nums text-white">{result.sizeBytes.toLocaleString()} bytes</dd>
                </div>
                {result.entryPointRva ? (
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-[#989fb3]">Entry Point RVA</dt>
                    <dd className="font-mono tabular-nums text-white">{result.entryPointRva}</dd>
                  </div>
                ) : null}
              </dl>
              <p className="mt-4 text-xs text-[#989fb3] leading-relaxed">
                <strong className="text-[#eceef4]">Generation Estimate:</strong> {result.xboxGenerationGuess}
              </p>
              <p className="mt-1.5 text-xs text-[#8b92a8] leading-relaxed">{result.entropyAssessment}</p>
            </Panel>

            <Panel className="lg:col-span-7 flex flex-col">
              <h2 className="text-base font-semibold text-white mb-3">Compatibility Findings</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-[#232634] text-xs text-[#989fb3]">
                      <th className="py-2 pr-4 font-medium">Component</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 font-medium">Technical Assessment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1b1e29]">
                    {result.findings.map((f) => (
                      <tr key={f.component}>
                        <td className="py-2.5 pr-4 text-white whitespace-nowrap">{f.component}</td>
                        <td className="py-2.5 pr-4 text-xs">
                          <StatusText status={f.status} />
                        </td>
                        <td className="py-2.5 text-xs text-[#989fb3] leading-relaxed">{f.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.sections.length > 0 ? (
                <div className="mt-5 pt-4 border-t border-[#1d202d]">
                  <h3 className="text-sm font-semibold text-white mb-2">PE Section Table ({result.sections.length})</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs font-mono tabular-nums text-left">
                      <thead>
                        <tr className="border-b border-[#232634] text-[#8b92a8]">
                          <th className="py-1.5 pr-3">Name</th>
                          <th className="py-1.5 pr-3 text-right">VirtSize</th>
                          <th className="py-1.5 pr-3 text-right">RawSize</th>
                          <th className="py-1.5">Flags</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1b1e29]">
                        {result.sections.map((s) => (
                          <tr key={`${s.name}-${s.virtualAddress}`}>
                            <td className="py-1.5 pr-3 text-[#67e8f9]">{s.name}</td>
                            <td className="py-1.5 pr-3 text-right text-white">0x{s.virtualSize.toString(16).toUpperCase()}</td>
                            <td className="py-1.5 pr-3 text-right text-white">0x{s.rawDataSize.toString(16).toUpperCase()}</td>
                            <td className="py-1.5 text-[#989fb3]">{s.flags.join(' | ')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </Panel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Panel className="lg:col-span-7">
              <h2 className="text-base font-semibold text-white mb-2">Header Hex Inspection (first 128 bytes)</h2>
              <pre className="rounded-lg bg-[#090a0f] border border-[#1d202d] p-4 text-[11px] leading-relaxed font-mono text-[#c2c7d6] overflow-x-auto">
                {result.headerDumpHex}
              </pre>
            </Panel>
            <Panel className="lg:col-span-5">
              <h2 className="text-base font-semibold text-white mb-2">Extracted ASCII Strings &amp; Limitations</h2>
              <div className="rounded-lg bg-[#090a0f] border border-[#1d202d] p-3 text-xs font-mono text-[#989fb3] max-h-32 overflow-y-auto space-y-1">
                {result.detectedStrings.length > 0 ? (
                  result.detectedStrings.map((s, idx) => <div key={`${idx}-${s}`}>{s}</div>)
                ) : (
                  <div>No printable ASCII strings found in scan window.</div>
                )}
              </div>
              <ul className="mt-3 space-y-1.5 text-xs text-[#8b92a8] list-disc list-inside">
                {result.limitations.map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
              </ul>
            </Panel>
          </div>
        </div>
      ) : null}
    </div>
  );
}
