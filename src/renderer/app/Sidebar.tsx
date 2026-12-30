import { Icon, type IconName } from '../components/icons';
import { Wordmark } from '../components/Wordmark';
import { type Page, useApp } from './context';

const ITEMS: { page: Page; label: string; icon: IconName }[] = [
  { page: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { page: 'sprints', label: 'Sprints', icon: 'sprints' },
  { page: 'settings', label: 'Settings', icon: 'settings' },
];

export function Sidebar({ page, onNavigate }: { page: Page; onNavigate: (page: Page) => void }) {
  const { state } = useApp();

  return (
    <nav className="window-drag flex w-52 shrink-0 flex-col gap-1 border-r border-line bg-surface/60 px-3 pt-11 pb-4">
      <Wordmark className="mb-6 ml-2 h-[26px] self-start" />
      {ITEMS.map((item) => (
        <button
          key={item.page}
          type="button"
          aria-current={item.page === page ? 'page' : undefined}
          onClick={() => onNavigate(item.page)}
          className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
            item.page === page
              ? 'bg-accent/35 font-semibold text-white'
              : 'font-medium text-muted hover:bg-surface-2 hover:text-ink'
          }`}
        >
          <Icon name={item.icon} className={item.page === page ? 'text-accent-soft' : ''} />
          {item.label}
        </button>
      ))}
      <div className="mt-auto px-2 text-[11px] text-muted">
        {state.demoMode && (
          <div className="mb-2 rounded-lg border border-warning/30 bg-warning/10 px-2 py-1.5 font-medium text-warning">
            Demo data
          </div>
        )}
        Version {state.version}
      </div>
    </nav>
  );
}
