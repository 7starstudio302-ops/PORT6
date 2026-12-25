import {
  Activity,
  Cpu,
  FolderInput,
  Gamepad2,
  Layers,
  LayoutDashboard,
  Library,
  ScanSearch,
  Settings,
  SquareCode,
  Terminal,
  X,
} from 'lucide-react';
import type { PageId } from '../types';

interface NavGroup {
  label: string;
  items: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'import', label: 'Import Game', icon: FolderInput },
      { id: 'analyzer', label: 'Game Analyzer', icon: ScanSearch },
      { id: 'library', label: 'Game Library', icon: Library },
    ],
  },
  {
    label: 'Translation Engines',
    items: [
      { id: 'shaders', label: 'Shader Compiler', icon: SquareCode },
      { id: 'graphics', label: 'Graphics Translator', icon: Layers },
      { id: 'cpu', label: 'CPU Compatibility', icon: Cpu },
      { id: 'system', label: 'System Compatibility', icon: Gamepad2 },
    ],
  },
  {
    label: 'Diagnostics',
    items: [
      { id: 'performance', label: 'Performance Monitor', icon: Activity },
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'console', label: 'Debug Console', icon: Terminal },
    ],
  },
];

export const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Dashboard',
  import: 'Import Game',
  analyzer: 'Game Analyzer',
  shaders: 'Shader Compiler',
  graphics: 'Graphics Translator',
  cpu: 'CPU Compatibility',
  system: 'System Compatibility',
  library: 'Game Library',
  performance: 'Performance Monitor',
  settings: 'Settings',
  console: 'Debug Console',
};

interface SidebarProps {
  activePage: PageId;
  onSelect: (page: PageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  cachedShaderCount: number;
  gameCount: number;
}

export function Sidebar({
  activePage,
  onSelect,
  mobileOpen,
  onCloseMobile,
  cachedShaderCount,
  gameCount,
}: SidebarProps) {
  const handlePick = (page: PageId) => {
    onSelect(page);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-[#101317] border-r border-[#222830]">
      <div className="flex h-16 items-center justify-between px-5 border-b border-[#222830] shrink-0">
        <button
          type="button"
          onClick={() => handlePick('dashboard')}
          className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2ea043] rounded-md"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#107c10] text-white font-display font-bold text-sm"
          >
            X
          </span>
          <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap">
            XBOX2PC
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-[#8b949e] hover:text-white rounded-md"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-2 text-xs font-medium text-[#76808a]">
              {group.label}
            </div>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                const metaCount =
                  item.id === 'library'
                    ? gameCount
                    : item.id === 'shaders' && cachedShaderCount > 0
                    ? cachedShaderCount
                    : null;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handlePick(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2ea043] ${
                        active
                          ? 'bg-[#107c10]/20 text-[#eceff2] border border-[#2ea043]/40'
                          : 'text-[#9aa4ae] hover:text-white hover:bg-[#181d23] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-[#3fb950]' : 'text-[#76808a]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {metaCount !== null && (
                        <span className="text-xs font-mono tabular-nums text-[#76808a]">
                          {metaCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-5 py-4 border-t border-[#222830] text-xs text-[#76808a] leading-relaxed">
        Read-only compatibility suite. Lawful homebrew and unencrypted test files only.
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Dismiss navigation backdrop"
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
