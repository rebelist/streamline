import { useCallback, useEffect, useState } from 'react';
import type { AppState, SyncProgress } from '../../shared/types';
import { EmptyState, Notice } from '../components/ui';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { SprintsPage } from '../features/sprints/SprintsPage';
import { WelcomePage } from '../features/welcome/WelcomePage';
import { errorMessage } from '../lib/useRequest';
import { AppContext, type Page } from './context';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const TEAM_KEY = 'streamline.team';

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [page, setPage] = useState<Page>('dashboard');
  const [teamId, setTeamId] = useState(() => Number(localStorage.getItem(TEAM_KEY)));
  const [dataVersion, setDataVersion] = useState(0);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setState(await window.streamline.getState());
      setDataVersion((version) => version + 1);
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const stopProgress = window.streamline.onSyncProgress(setProgress);
    const stopChanges = window.streamline.onDataChanged(() => void refresh());
    return () => {
      stopProgress();
      stopChanges();
    };
  }, [refresh]);

  const sync = async () => {
    setSyncError(null);
    setState((current) => current && { ...current, syncing: true });
    try {
      await window.streamline.sync();
    } catch (error) {
      setSyncError(errorMessage(error));
    }
    setProgress(null);
    await refresh();
  };

  if (failure) {
    return (
      <EmptyState title="Streamline could not load">
        <Notice tone="error">{failure}</Notice>
      </EmptyState>
    );
  }
  if (!state) {
    return null;
  }

  const team = state.teams.find((candidate) => candidate.id === teamId) ?? state.teams[0] ?? null;
  const selectTeam = (id: number) => {
    localStorage.setItem(TEAM_KEY, String(id));
    setTeamId(id);
  };

  return (
    <AppContext value={{ state, team, dataVersion, refresh, goTo: setPage }}>
      <div className="backdrop flex h-full">
        <Sidebar page={page} onNavigate={setPage} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar progress={progress} syncError={syncError} onSync={() => void sync()} onSelectTeam={selectTeam} />
          <main className="min-h-0 flex-1 overflow-auto px-6 pb-8">
            {page === 'settings' ? (
              <SettingsPage />
            ) : !team ? (
              <WelcomePage />
            ) : page === 'sprints' ? (
              <SprintsPage key={team.id} team={team} />
            ) : (
              <DashboardPage key={team.id} team={team} />
            )}
          </main>
        </div>
      </div>
    </AppContext>
  );
}
