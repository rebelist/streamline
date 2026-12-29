import { useState } from 'react';
import type { SourceName } from '../../../shared/metrics';
import type { ActionResult, ConnectionView } from '../../../shared/types';
import { useApp } from '../../app/context';
import { Icon } from '../../components/icons';
import { Button, ConfirmButton, Notice, TextField } from '../../components/ui';
import { errorMessage } from '../../lib/useRequest';

const SOURCES: Record<SourceName, { title: string; placeholder: string; hint: string }> = {
  jira: {
    title: 'Jira',
    placeholder: 'https://jira.your-company.com',
    hint: 'Data Center: your avatar → Profile → Personal Access Tokens.',
  },
  gitlab: {
    title: 'GitLab',
    placeholder: 'https://gitlab.com',
    hint: 'Preferences → Access tokens. The read_api scope is enough.',
  },
  pagerduty: {
    title: 'PagerDuty',
    placeholder: 'https://api.pagerduty.com',
    hint: 'A read-only REST API key, or a user token from your profile.',
  },
};

export function ConnectionCard({ connection, onChanged }: { connection: ConnectionView; onChanged: () => void }) {
  const { state } = useApp();
  const { title, placeholder, hint } = SOURCES[connection.source];
  const [baseUrl, setBaseUrl] = useState(connection.baseUrl);
  const [token, setToken] = useState('');
  const [result, setResult] = useState<ActionResult | null>(null);
  const [isBusy, setBusy] = useState(false);

  // The saved address can differ from what was typed, for example without a trailing slash.
  const [savedUrl, setSavedUrl] = useState(connection.baseUrl);
  if (connection.baseUrl !== savedUrl) {
    setSavedUrl(connection.baseUrl);
    setBaseUrl(connection.baseUrl);
  }

  const input = () => ({ source: connection.source, baseUrl, token: token || undefined });

  const run = async (action: () => Promise<ActionResult>) => {
    setBusy(true);
    setResult(null);
    try {
      setResult(await action());
    } catch (error) {
      setResult({ ok: false, message: errorMessage(error) });
    }
    setBusy(false);
  };

  const save = () =>
    run(async () => {
      await window.streamline.saveConnection(input());
      setToken('');
      onChanged();
      return { ok: true, message: 'Saved.' };
    });

  const remove = () =>
    run(async () => {
      await window.streamline.removeConnection(connection.source);
      onChanged();
      return { ok: true, message: 'Removed.' };
    });

  return (
    <section className="card flex flex-col gap-3 p-4" aria-label={`${title} connection`}>
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold">
          <Icon name="link" className={connection.hasToken ? 'text-success' : 'text-muted'} />
          {title}
        </h3>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            connection.hasToken ? 'bg-success/15 text-success' : 'bg-surface-2 text-muted'
          }`}
        >
          {connection.hasToken ? 'Connected' : 'Not connected'}
        </span>
      </div>
      <TextField label="Server address" value={baseUrl} onChange={setBaseUrl} placeholder={placeholder} />
      <TextField
        label="API token"
        type="password"
        value={token}
        onChange={setToken}
        placeholder={connection.hasToken ? 'Saved. Leave empty to keep it.' : 'Paste your token'}
        hint={hint}
      />
      <div className="mt-auto flex flex-wrap gap-2">
        <Button variant="primary" disabled={isBusy || state.demoMode} onClick={() => void save()}>
          <Icon name="check" /> Save
        </Button>
        <Button disabled={isBusy || state.demoMode} onClick={() => void run(() => window.streamline.testConnection(input()))}>
          <Icon name="pulse" /> Test
        </Button>
        {connection.hasToken && (
          <ConfirmButton label="Remove" confirmLabel="Really remove?" disabled={isBusy} onConfirm={() => void remove()} />
        )}
      </div>
      {result && (
        <Notice tone={result.ok ? 'success' : 'error'} onClose={() => setResult(null)}>
          {result.message}
        </Notice>
      )}
    </section>
  );
}
