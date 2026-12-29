import { useState } from 'react';
import type { SyncProgress } from '../../shared/types';
import { Icon } from '../components/icons';
import { Button, Select } from '../components/ui';
import { formatDateTime } from '../lib/format';
import { useApp } from './context';
import { SyncReportDrawer } from './SyncReportDrawer';

interface TopBarProps {
  progress: SyncProgress | null;
  syncError: string | null;
  onSync: () => void;
  onSelectTeam: (id: number) => void;
}

export function TopBar({ progress, syncError, onSync, onSelectTeam }: TopBarProps) {
  const { state, team } = useApp();
  const [isReportOpen, setReportOpen] = useState(false);
  const hasProblems = state.lastReport?.results.some((result) => result.status === 'error') ?? false;

  const status = () => {
    if (syncError) {
      return <span className="text-danger">{syncError}</span>;
    }
    if (state.syncing) {
      return progress ? `${progress.teamName}: ${progress.message}` : 'Syncing…';
    }
    if (state.demoMode) {
      return 'Showing made-up data';
    }
    if (!state.lastSyncAt) {
      return 'Not synced yet';
    }
    return (
      <button
        type="button"
        className={`hover:underline ${hasProblems ? 'text-warning' : ''}`}
        onClick={() => setReportOpen(true)}
      >
        {hasProblems ? 'Last sync had a problem · See details' : `Synced ${formatDateTime(state.lastSyncAt, state.timeZone)}`}
      </button>
    );
  };

  // The dot sums up the state of the data: red failed, yellow needs a look, green is up to date.
  const dot = syncError
    ? 'bg-danger'
    : state.demoMode || hasProblems
      ? 'bg-warning'
      : state.syncing || !state.lastSyncAt
        ? 'bg-muted'
        : 'bg-success';

  return (
    <>
      <header className="window-drag flex h-16 shrink-0 items-center gap-4 px-6">
        {team && (
          <Select
            label="Team"
            className="!w-56 font-semibold"
            value={team.id}
            options={state.teams.map((option) => ({ value: option.id, label: option.name }))}
            onChange={onSelectTeam}
          />
        )}
        <span aria-hidden="true" className={`ml-auto size-2 shrink-0 rounded-full ${dot}`} />
        <div role="status" className="-ml-2 max-w-md truncate text-xs text-muted">
          {status()}
        </div>
        {team && !state.demoMode && (
          <Button variant="primary" disabled={state.syncing} onClick={onSync}>
            <Icon name="sync" className={state.syncing ? 'animate-spin' : ''} />
            {state.syncing ? 'Syncing' : 'Sync now'}
          </Button>
        )}
      </header>
      {isReportOpen && state.lastReport && (
        <SyncReportDrawer report={state.lastReport} timeZone={state.timeZone} onClose={() => setReportOpen(false)} />
      )}
    </>
  );
}
