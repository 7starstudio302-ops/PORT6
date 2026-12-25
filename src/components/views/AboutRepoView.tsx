import { useEffect, useState } from 'react';
import { Download, FileCode, FolderGit2 } from 'lucide-react';
import { Panel, SecondaryButton, SectionHeader } from '../ui';

interface RepoFile {
  path: string;
  language: string;
  summary: string;
  sizeBytes: number;
  content: string;
}

interface ArtifactInfo {
  name: string;
  available: boolean;
  sizeBytes: number;
  sha256: string | null;
  downloadUrl: string | null;
  description: string;
}

export function AboutRepoView() {
  const [files, setFiles] = useState<RepoFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('README.md');
  const [artifacts, setArtifacts] = useState<ArtifactInfo[]>([]);
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/repo/files').then((r) => r.json()),
      fetch('/api/artifacts/manifest').then((r) => r.json()),
    ])
      .then(([repoRes, artRes]) => {
        setFiles(repoRes.files || []);
        setNote(repoRes.buildEnvironmentNote || '');
        setArtifacts(artRes.artifacts || []);
        if (repoRes.files?.[0]) setSelectedPath(repoRes.files[0].path);
      })
      .catch(() => {
        setError('Unable to load repository blueprint from server API.');
      });
  }, []);

  const selected = files.find((f) => f.path === selectedPath) ?? files[0] ?? null;

  return (
    <div>
      <SectionHeader
        title="About &amp; Repository Artifacts"
        subtitle="Inspect the native Windows 10/11 x64 C++20 DXGI/D3D12 engine, .NET 8 WPF desktop launcher, Inno Setup script, and GitHub Actions windows-build.yml workflow."
      />

      {/* Release Artifacts */}
      <Panel className="mb-6">
        <div className="flex flex-col gap-1 mb-4">
          <h2 className="text-base font-semibold text-white flex items-center gap-2 whitespace-nowrap">
            <FolderGit2 className="w-4 h-4 text-[#ff6ba3] shrink-0" />
            Release Artifacts &amp; Checksums
          </h2>
          {note ? <span className="text-xs text-[#989fb3]">{note}</span> : null}
        </div>
        {error ? <p className="text-xs text-[#fb7185] mb-3">{error}</p> : null}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#232634] text-xs text-[#989fb3]">
                <th className="py-2 pr-4 font-medium">Artifact</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">SHA-256</th>
                <th className="py-2 text-right font-medium">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b1e29]">
              {artifacts.map((art) => (
                <tr key={art.name}>
                  <td className="py-3 pr-4">
                    <div className="font-mono text-white text-xs">{art.name}</div>
                    <div className="text-xs text-[#8b92a8] mt-0.5">{art.description}</div>
                  </td>
                  <td className={`py-3 pr-4 text-xs whitespace-nowrap font-medium ${art.available ? 'text-[#34d399]' : 'text-[#fbbf24]'}`}>
                    {art.available ? `Ready (${(art.sizeBytes / 1024).toFixed(1)} KB)` : 'Requires windows-latest CI'}
                  </td>
                  <td className="py-3 pr-4 text-[11px] font-mono text-[#989fb3] max-w-[220px] truncate">
                    {art.sha256 ?? 'Generated on windows-latest runner'}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {art.available && art.downloadUrl ? (
                      <a
                        href={art.downloadUrl}
                        download={art.name}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#171922] border border-[#2a2e3f] px-3 py-1.5 text-xs font-medium text-white hover:border-[#22d3ee] transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </a>
                    ) : (
                      <span className="text-xs text-[#72798f] whitespace-nowrap">See windows-build.yml</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Repository Browser */}
      <Panel className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-semibold text-white">Native Windows Repository Browser ({files.length} files)</h2>
          <a href="/api/artifacts/GTA6-PC-Source.zip" download="GTA6-PC-Source.zip">
            <SecondaryButton className="text-xs py-1.5 px-3">
              <Download className="w-3.5 h-3.5" />
              Download GTA6-PC-Source.zip
            </SecondaryButton>
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-lg bg-[#0b0c12] border border-[#1d202d] max-h-[420px] overflow-y-auto divide-y divide-[#171923]">
            {files.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => setSelectedPath(f.path)}
                className={`w-full text-left px-3 py-2.5 text-xs transition-colors cursor-pointer flex items-start gap-2 ${
                  selectedPath === f.path ? 'bg-[#1a1f2d] text-white' : 'text-[#989fb3] hover:text-white hover:bg-[#141722]'
                }`}
              >
                <FileCode className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#22d3ee]" />
                <div className="min-w-0">
                  <div className="font-mono truncate">{f.path}</div>
                  <div className="text-[11px] text-[#72798f] truncate">{f.summary}</div>
                </div>
              </button>
            ))}
          </div>
          <div className="lg:col-span-8 flex flex-col min-w-0">
            {selected ? (
              <>
                <div className="flex items-center justify-between text-xs text-[#989fb3] mb-2">
                  <span className="font-mono text-[#67e8f9]">{selected.path}</span>
                  <span className="font-mono tabular-nums">{selected.language} · {selected.sizeBytes} B</span>
                </div>
                <pre className="flex-1 rounded-lg bg-[#090a0f] border border-[#1d202d] p-4 text-xs font-mono leading-relaxed text-[#d4d8e5] overflow-auto max-h-[392px]">
                  {selected.content}
                </pre>
              </>
            ) : (
              <p className="text-xs text-[#8b92a8] p-4">Select a repository file to inspect.</p>
            )}
          </div>
        </div>
      </Panel>

      <Panel>
        <h2 className="text-sm font-semibold text-white mb-2">Honest Windows Build Disclosure</h2>
        <p className="text-xs text-[#989fb3] leading-relaxed">
          This preview host runs Linux without MSVC, .NET 8 Windows Desktop SDK, or Inno Setup 6, so no fake <code className="font-mono text-[#c2c7d6]">GTA6-PC-Setup.exe</code> or Linux-wrapped portable ZIP is served. Push this repository to GitHub to run <code className="font-mono text-[#c2c7d6]">.github/workflows/windows-build.yml</code> on <code className="font-mono text-[#c2c7d6]">windows-latest</code> (or run <code className="font-mono text-[#c2c7d6]">build-windows.ps1</code> locally on Windows 10/11 x64) to compile, test, package, and checksum all four release files.
        </p>
      </Panel>
    </div>
  );
}
