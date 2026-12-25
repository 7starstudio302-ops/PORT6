import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { COMPATIBILITY_SUBSYSTEMS } from '../../core/compatibilityData';
import type { SupportStatus } from '../../core/types';
import { Panel, SecondaryButton, SectionHeader, StatusText } from '../ui';

const FILTERS: Array<'All' | SupportStatus> = ['All', 'Supported', 'Experimental', 'Missing Dependency', 'Unsupported'];

export function CompatibilityView() {
  const [filter, setFilter] = useState<'All' | SupportStatus>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COMPATIBILITY_SUBSYSTEMS.filter((item) => {
      if (filter !== 'All' && item.status !== filter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.xboxTarget.toLowerCase().includes(q) ||
        item.windowsTarget.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  const counts = useMemo(() => {
    return {
      Supported: COMPATIBILITY_SUBSYSTEMS.filter((s) => s.status === 'Supported').length,
      Experimental: COMPATIBILITY_SUBSYSTEMS.filter((s) => s.status === 'Experimental').length,
      'Missing Dependency': COMPATIBILITY_SUBSYSTEMS.filter((s) => s.status === 'Missing Dependency').length,
      Unsupported: COMPATIBILITY_SUBSYSTEMS.filter((s) => s.status === 'Unsupported').length,
    };
  }, []);

  const exportMarkdown = () => {
    const lines = [
      '# GTA6-PC Compatibility Report',
      '',
      '| Subsystem | Category | Status | Xbox Target | Windows Target | Known Limitation |',
      '| --- | --- | --- | --- | --- | --- |',
      ...COMPATIBILITY_SUBSYSTEMS.map(
        (s) => `| ${s.name} | ${s.category} | ${s.status} | ${s.xboxTarget} | ${s.windowsTarget} | ${s.limitation} |`,
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GTA6-PC-Compatibility-Report.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <SectionHeader
        title="Game Compatibility"
        subtitle="Honest subsystem status across Xbox architecture, graphics, audio, input, timing, and memory interfaces. No title launch claims are fabricated."
        action={
          <SecondaryButton onClick={exportMarkdown}>
            <Download className="w-4 h-4" />
            Export Markdown
          </SecondaryButton>
        }
      />

      <div className="flex flex-wrap items-center gap-6 text-sm mb-6 pb-4 border-b border-[#1d202d]">
        <div><span className="font-mono tabular-nums text-[#34d399] font-semibold mr-1.5">{counts.Supported}</span><span className="text-[#989fb3]">Supported</span></div>
        <div><span className="font-mono tabular-nums text-[#22d3ee] font-semibold mr-1.5">{counts.Experimental}</span><span className="text-[#989fb3]">Experimental</span></div>
        <div><span className="font-mono tabular-nums text-[#fbbf24] font-semibold mr-1.5">{counts['Missing Dependency']}</span><span className="text-[#989fb3]">Missing Dependency</span></div>
        <div><span className="font-mono tabular-nums text-[#fb7185] font-semibold mr-1.5">{counts.Unsupported}</span><span className="text-[#989fb3]">Unsupported</span></div>
      </div>

      <Panel>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0b0c12] border border-[#1d202d]">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === f ? 'bg-[#1f2333] text-white' : 'text-[#989fb3] hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-[#72798f] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter subsystems or notes..."
              aria-label="Filter compatibility subsystems"
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] pl-9 pr-3 py-2 text-sm text-white placeholder-[#697086] focus:outline-none focus:border-[#22d3ee]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#232634] text-xs text-[#989fb3]">
                <th className="py-2.5 pr-4 font-medium">Subsystem</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 pr-4 font-medium">Xbox Target</th>
                <th className="py-2.5 pr-4 font-medium">Windows Target</th>
                <th className="py-2.5 font-medium">Known Limitation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b1e29]">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#151822]/60 transition-colors">
                  <td className="py-3 pr-4 align-top">
                    <div className="font-medium text-white">{item.name}</div>
                    <div className="text-xs text-[#8b92a8] mt-0.5">{item.category} · {item.notes}</div>
                  </td>
                  <td className="py-3 pr-4 align-top text-xs">
                    <StatusText status={item.status} />
                  </td>
                  <td className="py-3 pr-4 align-top text-xs font-mono text-[#c2c7d6]">{item.xboxTarget}</td>
                  <td className="py-3 pr-4 align-top text-xs font-mono text-[#c2c7d6]">{item.windowsTarget}</td>
                  <td className="py-3 align-top text-xs text-[#989fb3] leading-relaxed max-w-xs">{item.limitation}</td>
                </tr>
              ))}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-[#8b92a8]">
                    No subsystems match your current filter.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
