import { type ReactNode, useState } from 'react';
import type { Team } from '../../../shared/schemas';
import { useApp } from '../../app/context';
import { Icon } from '../../components/icons';
import { Button, ConfirmButton, Notice } from '../../components/ui';
import { errorMessage, useRequest } from '../../lib/useRequest';
import { ConnectionCard } from './ConnectionCard';
import { GeneralForm } from './GeneralForm';
import { TeamForm } from './TeamForm';

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}

export function SettingsPage() {
  const { state, dataVersion, refresh } = useApp();
  const settings = useRequest(() => window.streamline.getSettings(), `settings:${dataVersion}`);
  const [editing, setEditing] = useState<Team | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const act = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError(errorMessage(reason));
    }
    await refresh();
  };

  const changed = () => void refresh();

  if (!settings.data) {
    return settings.error ? <Notice tone="error">{settings.error}</Notice> : null;
  }
  const { connections, teams, general } = settings.data;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      {error && <Notice tone="error">{error}</Notice>}
      {!state.encryptionAvailable && (
        <Notice tone="error">The macOS Keychain is not available, so tokens cannot be stored safely.</Notice>
      )}

      <Section
        title="Connections"
        description="Tokens are encrypted with a key held in your macOS Keychain. Streamline only reads from these services."
      >
        {state.demoMode && <Notice tone="info">Leave demo mode to connect your own services.</Notice>}
        <div className="grid grid-cols-3 gap-4">
          {connections.map((connection) => (
            <ConnectionCard
              key={connection.source}
              connection={connection}
              onChanged={changed}
            />
          ))}
        </div>
      </Section>

      <Section title="Teams" description="Each team has its own tickets, projects, services and dashboard.">
        {teams.map((team) => (
          <div key={team.id} className="card flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="font-semibold">{team.name}</div>
              <div className="text-muted">
                {[
                  team.jira.projectKey && `Jira ${team.jira.projectKey}`,
                  `${team.gitlab.projects.length} GitLab projects`,
                  `${team.pagerDuty.serviceIds.length} PagerDuty services`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => setEditing(team)} aria-label={`Edit ${team.name}`}>
                <Icon name="edit" /> Edit
              </Button>
              <ConfirmButton
                label="Delete"
                confirmLabel="Delete team and its data?"
                onConfirm={() => void act(() => window.streamline.deleteTeam(team.id))}
              />
            </div>
          </div>
        ))}
        {editing ? (
          <TeamForm
            key={editing === 'new' ? 'new' : editing.id}
            team={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onDone={() => {
              setEditing(null);
              changed();
            }}
          />
        ) : (
          <div>
            <Button variant="create" onClick={() => setEditing('new')}>
              <Icon name="plus" /> Add team
            </Button>
          </div>
        )}
      </Section>

      <Section title="Working time and sync" description="Durations count working time only.">
        <GeneralForm general={general} onSaved={changed} />
      </Section>

      <Section title="Data" description="Everything is stored in a database on this Mac.">
        <div className="card flex flex-wrap gap-2 p-4">
          <Button variant="demo" onClick={() => void act(() => window.streamline.setDemoMode(!state.demoMode))}>
            <Icon name="flask" />
            {state.demoMode ? 'Leave demo mode' : 'Show demo data'}
          </Button>
          <ConfirmButton
            label="Delete synced data"
            confirmLabel="Delete and download again later?"
            onConfirm={() => void act(() => window.streamline.resetData(false))}
          />
          <ConfirmButton
            label="Erase everything"
            confirmLabel="Erase teams, tokens and data?"
            onConfirm={() => void act(() => window.streamline.resetData(true))}
          />
        </div>
      </Section>
    </div>
  );
}
