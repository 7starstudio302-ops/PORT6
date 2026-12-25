import { useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import { compileShaderSource, SAMPLE_SHADERS, type ShaderCompileResult } from '../../core/shaderCompiler';
import type { GraphicsBackend } from '../../core/types';
import { Panel, PrimaryButton, SecondaryButton, SectionHeader } from '../ui';

export interface CachedShaderEntry {
  hash: string;
  label: string;
  stage: string;
  backend: GraphicsBackend;
  timestamp: string;
}

export function ShaderCompilerView({
  defaultBackend,
  cache,
  onCacheShader,
  onClearCache,
  onLog,
}: {
  defaultBackend: GraphicsBackend;
  cache: CachedShaderEntry[];
  onCacheShader: (entry: CachedShaderEntry) => void;
  onClearCache: () => void;
  onLog: (level: 'info' | 'warn' | 'error', module: string, message: string) => void;
}) {
  const [source, setSource] = useState<string>(SAMPLE_SHADERS.pixelPbr.code);
  const [label, setLabel] = useState<string>(SAMPLE_SHADERS.pixelPbr.label);
  const [backend, setBackend] = useState<GraphicsBackend>(defaultBackend);
  const [outputTab, setOutputTab] = useState<'spirv' | 'glsl' | 'dxil' | 'ir'>('spirv');
  const [result, setResult] = useState<ShaderCompileResult>(() => compileShaderSource(SAMPLE_SHADERS.pixelPbr.code, defaultBackend));

  const runCompile = () => {
    const compiled = compileShaderSource(source, backend);
    setResult(compiled);
    if (compiled.success) {
      onCacheShader({
        hash: compiled.cacheHash,
        label,
        stage: compiled.stage,
        backend,
        timestamp: new Date().toISOString(),
      });
      onLog('info', 'ShaderCompiler', `Compiled ${label} (${compiled.stage}) for ${backend} — hash ${compiled.cacheHash} in ${compiled.durationMs} ms.`);
    } else {
      onLog('error', 'ShaderCompiler', `Compilation failed for ${label}: ${compiled.diagnostics.find((d) => d.severity === 'error')?.message ?? 'Syntax error'}`);
    }
  };

  const loadSample = (key: keyof typeof SAMPLE_SHADERS) => {
    setSource(SAMPLE_SHADERS[key].code);
    setLabel(SAMPLE_SHADERS[key].label);
    const compiled = compileShaderSource(SAMPLE_SHADERS[key].code, backend);
    setResult(compiled);
  };

  return (
    <div>
      <SectionHeader
        title="Shader Compiler"
        subtitle="Parses HLSL source, detects stage and resource bindings, lowers to intermediate representation, validates syntax/semantics, and generates DXIL metadata, SPIR-V disassembly, and GLSL previews."
        action={
          <div className="flex items-center gap-2">
            <select
              aria-label="Target graphics backend"
              value={backend}
              onChange={(e) => setBackend(e.target.value as GraphicsBackend)}
              className="rounded-lg bg-[#171922] border border-[#2a2e3f] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
            >
              <option value="DX12">DirectX 12</option>
              <option value="DX11">DirectX 11</option>
              <option value="Vulkan">Vulkan</option>
            </select>
            <PrimaryButton onClick={runCompile}>
              <Play className="w-4 h-4" />
              Compile Shader
            </PrimaryButton>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className="text-xs text-[#989fb3] mr-1">Samples:</span>
        {(Object.keys(SAMPLE_SHADERS) as Array<keyof typeof SAMPLE_SHADERS>).map((key) => (
          <SecondaryButton key={key} onClick={() => loadSample(key)} className="text-xs py-1.5 px-3">
            {SAMPLE_SHADERS[key].label}
          </SecondaryButton>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Panel className="lg:col-span-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <label htmlFor="hlsl-editor" className="text-sm font-semibold text-white">
              HLSL Source Editor
            </label>
            <span className="text-xs font-mono text-[#989fb3]">
              {result.detectedFormat} · stage: {result.stage}
            </span>
          </div>
          <textarea
            id="hlsl-editor"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            spellCheck={false}
            rows={18}
            className="w-full flex-1 rounded-lg bg-[#090a0f] border border-[#232634] p-3.5 text-xs font-mono leading-relaxed text-[#e4e7f0] focus:outline-none focus:border-[#22d3ee] resize-none"
          />
          <div className="mt-3 text-xs text-[#8b92a8] flex items-center justify-between gap-2">
            <span>Cache key: <span className="font-mono text-[#67e8f9]">{result.cacheHash}</span></span>
            <span className="font-mono tabular-nums">{result.durationMs} ms</span>
          </div>
        </Panel>

        <Panel className="lg:col-span-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0b0c12] border border-[#1d202d]">
              {([
                ['spirv', 'SPIR-V'],
                ['glsl', 'GLSL'],
                ['dxil', 'DXIL Meta'],
                ['ir', 'IR Ops'],
              ] as const).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setOutputTab(id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    outputTab === id ? 'bg-[#1f2333] text-white' : 'text-[#989fb3] hover:text-white'
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
            <span className={`text-xs font-medium ${result.success ? 'text-[#34d399]' : 'text-[#fb7185]'}`}>
              {result.success ? 'Validated' : 'Compile Failed'}
            </span>
          </div>

          <div className="flex-1 rounded-lg bg-[#090a0f] border border-[#1d202d] p-3.5 overflow-auto max-h-[380px]">
            {outputTab === 'ir' ? (
              <table className="w-full text-xs font-mono tabular-nums text-left">
                <thead>
                  <tr className="border-b border-[#232634] text-[#8b92a8]">
                    <th className="py-1 pr-2">ID</th>
                    <th className="py-1 pr-2">Opcode</th>
                    <th className="py-1">Line</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a1c26]">
                  {result.irOps.map((op) => (
                    <tr key={op.id}>
                      <td className="py-1 pr-2 text-[#67e8f9]">%{op.id}</td>
                      <td className="py-1 pr-2 text-white">{op.opcode}</td>
                      <td className="py-1 text-[#989fb3]">{op.line}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <pre className="text-xs font-mono leading-relaxed text-[#c2c7d6] whitespace-pre">
                {outputTab === 'spirv'
                  ? result.spirvDisassembly || 'No SPIR-V output generated due to validation errors.'
                  : outputTab === 'glsl'
                    ? result.translatedGlsl || 'No GLSL output generated due to validation errors.'
                    : result.dxilMetadata || 'No DXIL metadata generated due to validation errors.'}
              </pre>
            )}
          </div>

          {/* Diagnostics & logs */}
          <div className="mt-4 pt-3 border-t border-[#1d202d]">
            <h3 className="text-xs font-semibold text-white mb-2">Compilation Log &amp; Diagnostics</h3>
            <div className="space-y-1 max-h-28 overflow-y-auto text-xs font-mono">
              {result.diagnostics.map((d, i) => (
                <div
                  key={`${d.code}-${i}`}
                  className={
                    d.severity === 'error'
                      ? 'text-[#fb7185]'
                      : d.severity === 'warning'
                        ? 'text-[#fbbf24]'
                        : 'text-[#67e8f9]'
                  }
                >
                  [{d.code}] Line {d.line}: {d.message}
                </div>
              ))}
              {result.logs.map((line, i) => (
                <div key={`log-${i}`} className="text-[#8b92a8]">{line}</div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      {/* Shader Cache */}
      <Panel className="mt-5">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h2 className="text-base font-semibold text-white">Local Shader Cache ({cache.length})</h2>
            <p className="text-xs text-[#989fb3]">Content-addressed cache hashes persisted in local storage. Native DXIL/PSO binaries require dxc.exe on Windows.</p>
          </div>
          {cache.length > 0 ? (
            <SecondaryButton onClick={onClearCache} className="text-xs py-1.5 px-3">
              <Trash2 className="w-3.5 h-3.5" />
              Clear Cache
            </SecondaryButton>
          ) : null}
        </div>
        {cache.length === 0 ? (
          <p className="text-xs text-[#8b92a8]">No cached shaders yet. Click Compile Shader above to populate the cache.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#232634] text-[#989fb3]">
                  <th className="py-2 pr-4">Cache Key</th>
                  <th className="py-2 pr-4">Shader Label</th>
                  <th className="py-2 pr-4">Stage</th>
                  <th className="py-2 pr-4">Backend</th>
                  <th className="py-2">Compiled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b1e29] font-mono">
                {cache.slice(0, 8).map((c) => (
                  <tr key={`${c.hash}-${c.timestamp}`}>
                    <td className="py-2 pr-4 text-[#67e8f9]">{c.hash}</td>
                    <td className="py-2 pr-4 font-sans text-white">{c.label}</td>
                    <td className="py-2 pr-4 text-[#c2c7d6]">{c.stage}</td>
                    <td className="py-2 pr-4 text-[#c2c7d6]">{c.backend}</td>
                    <td className="py-2 text-[#8b92a8]">{new Date(c.timestamp).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
