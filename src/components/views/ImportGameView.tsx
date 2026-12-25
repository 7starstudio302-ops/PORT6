import { useRef, useState } from 'react';
import { FileUp, FolderOpen, ShieldCheck } from 'lucide-react';
import type {
  AnalyzedFile,
  GameProfile,
  GraphicsBackend,
  XboxGeneration,
} from '../../types';
import { classifyFileBytes, formatBytes, summarizeFiles } from '../../engines/fileAnalyzer';
import { synthesizeSampleBinary } from '../../engines/cpuAnalyzer';

interface ImportGameViewProps {
  defaultBackend: GraphicsBackend;
  readOnlyInspection: boolean;
  onImportGame: (game: GameProfile) => void;
}

export function ImportGameView({
  defaultBackend,
  readOnlyInspection,
  onImportGame,
}: ImportGameViewProps) {
  const dirInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [generation, setGeneration] = useState<XboxGeneration>('Xbox One (Durango)');
  const [backend, setBackend] = useState<GraphicsBackend>(defaultBackend);
  const [stagedFiles, setStagedFiles] = useState<AnalyzedFile[]>([]);
  const [scanning, setScanning] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const archForGen = (g: XboxGeneration): GameProfile['architecture'] => {
    if (g.includes('Original')) return 'x86 (Pentium III)';
    if (g.includes('360')) return 'PowerPC 64 (Xenon)';
    if (g.includes('One')) return 'x86-64 (Jaguar)';
    return 'x86-64 (Zen 2)';
  };

  const inspectFileList = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setScanning(true);
    setError(null);

    try {
      const results: AnalyzedFile[] = [];
      for (const file of arr.slice(0, 120)) {
        const slice = file.slice(0, 4096);
        const buf = new Uint8Array(await slice.arrayBuffer());
        const relPath =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        results.push(classifyFileBytes(file.name, relPath, file.size, buf));
      }
      setStagedFiles((prev) => [...prev, ...results]);
      if (!title.trim()) {
        const firstPath =
          (arr[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
        const folderName = firstPath.includes('/')
          ? firstPath.split('/')[0]
          : arr[0].name.replace(/\.[^.]+$/, '');
        setTitle(folderName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect selected files.');
    } finally {
      setScanning(false);
    }
  };

  const loadSyntheticBundle = (kind: 'XBE' | 'XEX2' | 'PE64') => {
    const header = synthesizeSampleBinary(kind);
    const shaderSample = new TextEncoder().encode('vs_5_0\ndcl_input v0, POSITION\nret');
    const configSample = new TextEncoder().encode('{"title":"homebrew","drm":false}');
    const folder =
      kind === 'XBE'
        ? 'openxdk_triangle_test'
        : kind === 'XEX2'
        ? 'xenon_homebrew_cube'
        : 'gdk_dx12_quad_bench';
    const exeName =
      kind === 'XBE' ? 'default.xbe' : kind === 'XEX2' ? 'default.xex' : 'sample_app.exe';
    const files: AnalyzedFile[] = [
      classifyFileBytes(exeName, `${folder}/${exeName}`, 512_000, header),
      classifyFileBytes('main_vs.hlsl', `${folder}/shaders/main_vs.hlsl`, shaderSample.byteLength, shaderSample),
      classifyFileBytes('albedo.dds', `${folder}/textures/albedo.dds`, 262_144, new Uint8Array([0x44, 0x44, 0x53, 0x20, 0x7c, 0, 0, 0])),
      classifyFileBytes('manifest.json', `${folder}/manifest.json`, configSample.byteLength, configSample),
    ];
    setStagedFiles(files);
    setTitle(
      kind === 'XBE'
        ? 'OpenXDK Triangle Sample'
        : kind === 'XEX2'
        ? 'Xenon Homebrew Cube'
        : 'GDK DX12 Quad Benchmark'
    );
    setGeneration(
      kind === 'XBE'
        ? 'Original Xbox (NV2A)'
        : kind === 'XEX2'
        ? 'Xbox 360 (Xenos)'
        : 'Xbox Series X|S (Scarlett)'
    );
    setError(null);
  };

  const handleCommit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a profile title before importing.');
      return;
    }
    if (stagedFiles.length === 0) {
      setError('Select a game directory, upload files, or load a homebrew test bundle first.');
      return;
    }
    const summary = summarizeFiles(stagedFiles);
    const compat =
      summary.encryptedFlags > 0
        ? 'Unsupported'
        : summary.compatibilityPct >= 80
        ? 'Implemented'
        : summary.compatibilityPct >= 50
        ? 'Partial'
        : 'Experimental';

    const profile: GameProfile = {
      id: `game_${Date.now().toString(36)}`,
      title: title.trim(),
      generation,
      architecture: archForGen(generation),
      sourceType: 'Local Directory Scan',
      preferredBackend: backend,
      resolutionScale: '1.5x (1080p)',
      vsync: true,
      shaderCacheEnabled: true,
      cpuMode: generation.includes('360') ? 'Interpreter' : 'Hybrid Analysis',
      controllerProfile: 'XInput Standard',
      compatibility: compat,
      lastAnalyzed: new Date().toISOString().replace('T', ' ').slice(0, 16),
      totalSizeBytes: stagedFiles.reduce((s, f) => s + f.sizeBytes, 0),
      files: stagedFiles,
      summary,
      notes: 'Imported via read-only directory/file inspector.',
    };
    onImportGame(profile);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">Import Game or Homebrew Build</h1>
          <p className="text-sm text-[#9aa4ae] mt-1">
            Inspect files strictly read-only in your browser. Encrypted or DRM-protected payloads are flagged and never bypassed.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#3fb950] whitespace-nowrap">
          <ShieldCheck className="h-4 w-4" />
          <span>{readOnlyInspection ? 'Read-Only Mode Active' : 'Read-Only Default'}</span>
        </div>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files) void inspectFileList(e.dataTransfer.files);
        }}
        className={`rounded-xl border border-dashed p-8 text-center transition-colors ${
          dragActive
            ? 'border-[#3fb950] bg-[#107c10]/10'
            : 'border-[#323a44] bg-[#121519]'
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#1a2027] text-[#3fb950]">
          <FileUp className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-white">
          Drop game files, shaders, or binaries here
        </h2>
        <p className="mt-1 text-xs text-[#8b949e]">
          Inspects up to the first 4 KB of each file locally for magic bytes and entropy. Zero files leave your device.
        </p>

        <input
          ref={dirInputRef}
          type="file"
          multiple
          webkitdirectory=""
          className="hidden"
          onChange={(e) => e.target.files && void inspectFileList(e.target.files)}
        />
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && void inspectFileList(e.target.files)}
        />

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => dirInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#107c10] hover:bg-[#149314] text-white text-sm font-medium transition-colors"
          >
            <FolderOpen className="h-4 w-4" />
            Scan Directory
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1b2027] hover:bg-[#252c35] border border-[#323a44] text-white text-sm font-medium transition-colors"
          >
            <FileUp className="h-4 w-4" />
            Choose Files
          </button>
        </div>

        <div className="mt-6 pt-5 border-t border-[#222830] flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="text-[#76808a] mr-1">Or stage a lawful test bundle:</span>
          <button
            type="button"
            onClick={() => loadSyntheticBundle('XBE')}
            className="px-3 py-1.5 rounded-md bg-[#181d23] hover:bg-[#232933] text-[#c9d1d9] border border-[#2d3540]"
          >
            Original Xbox (XBE)
          </button>
          <button
            type="button"
            onClick={() => loadSyntheticBundle('XEX2')}
            className="px-3 py-1.5 rounded-md bg-[#181d23] hover:bg-[#232933] text-[#c9d1d9] border border-[#2d3540]"
          >
            Xbox 360 (XEX2)
          </button>
          <button
            type="button"
            onClick={() => loadSyntheticBundle('PE64')}
            className="px-3 py-1.5 rounded-md bg-[#181d23] hover:bg-[#232933] text-[#c9d1d9] border border-[#2d3540]"
          >
            Xbox GDK (PE64)
          </button>
        </div>
      </div>

      {/* Profile form & staged inventory */}
      <form onSubmit={handleCommit} className="rounded-xl bg-[#121519] border border-[#252b33] p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#9aa4ae]">Profile Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Homebrew Shader Test"
              className="w-full rounded-lg bg-[#0b0d0f] border border-[#2d3540] px-3 py-2 text-sm text-white placeholder-[#5f6873] focus:border-[#2ea043] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#9aa4ae]">Console Generation</span>
            <select
              value={generation}
              onChange={(e) => setGeneration(e.target.value as XboxGeneration)}
              className="w-full rounded-lg bg-[#0b0d0f] border border-[#2d3540] px-3 py-2 text-sm text-white focus:border-[#2ea043] focus:outline-none"
            >
              <option>Original Xbox (NV2A)</option>
              <option>Xbox 360 (Xenos)</option>
              <option>Xbox One (Durango)</option>
              <option>Xbox Series X|S (Scarlett)</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#9aa4ae]">Target PC Backend</span>
            <select
              value={backend}
              onChange={(e) => setBackend(e.target.value as GraphicsBackend)}
              className="w-full rounded-lg bg-[#0b0d0f] border border-[#2d3540] px-3 py-2 text-sm text-white focus:border-[#2ea043] focus:outline-none"
            >
              <option>Direct3D 12</option>
              <option>Direct3D 11</option>
              <option>Vulkan 1.3</option>
            </select>
          </label>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#f85149]">
            {error}
          </p>
        )}

        <div className="pt-4 border-t border-[#222830]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white">
              Staged Files ({stagedFiles.length})
            </h3>
            {stagedFiles.length > 0 && (
              <button
                type="button"
                onClick={() => setStagedFiles([])}
                className="text-xs text-[#8b949e] hover:text-white"
              >
                Clear staged list
              </button>
            )}
          </div>

          {scanning ? (
            <p className="text-xs text-[#9aa4ae] py-4">Scanning file headers and calculating entropy...</p>
          ) : stagedFiles.length === 0 ? (
            <p className="text-xs text-[#76808a] py-4">
              No files staged yet. Choose a directory, drop files, or load one of the homebrew test bundles above.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#76808a] border-b border-[#1f252c]">
                    <th className="py-2 pr-3 font-medium">File</th>
                    <th className="py-2 px-2 font-medium">Category</th>
                    <th className="py-2 px-2 font-medium">Detected Format</th>
                    <th className="py-2 px-2 text-right font-medium">Size</th>
                    <th className="py-2 pl-2 text-right font-medium">Entropy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f252c]">
                  {stagedFiles.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2 pr-3 font-mono text-[#eceff2] truncate max-w-[260px]">
                        {f.path}
                      </td>
                      <td className="py-2 px-2 text-[#9aa4ae]">{f.category}</td>
                      <td className="py-2 px-2 text-[#c9d1d9]">{f.detectedFormat}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[#9aa4ae]">
                        {formatBytes(f.sizeBytes)}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums text-[#9aa4ae]">
                        {f.entropy.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#107c10] hover:bg-[#149314] text-white text-sm font-medium transition-colors"
          >
            Save to Library & Analyze
          </button>
        </div>
      </form>
    </div>
  );
}
