import { useState } from 'react';
import { useApp } from '../../app/context';
import { Wordmark } from '../../components/Wordmark';
import { Icon } from '../../components/icons';
import { Button, Notice } from '../../components/ui';
import { errorMessage } from '../../lib/useRequest';

const STEPS = [
  ['Connect', 'Add your Jira, GitLab and PagerDuty tokens. They are encrypted and stay on this Mac.'],
  ['Describe your team', 'Say which Jira project, GitLab projects and PagerDuty services belong to it.'],
  ['Sync', 'History is downloaded once. Later syncs only fetch what changed.'],
];

export function WelcomePage() {
  const { goTo, refresh } = useApp();
  const [error, setError] = useState<string | null>(null);

  const explore = async () => {
    try {
      await window.streamline.setDemoMode(true);
      await refresh();
    } catch (reason) {
      setError(errorMessage(reason));
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center gap-8 py-12 text-center">
      <Wordmark className="h-16" />
      <div>
        <h1 className="text-4xl font-semibold tracking-tight">
          See how your team{' '}
          <span className="text-accent">really flows</span>
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-[15px] text-muted">
          Flow, delivery and quality metrics from Jira, GitLab and PagerDuty, in one place on your desktop.
        </p>
      </div>
      <ol className="grid w-full grid-cols-3 gap-4 text-left">
        {STEPS.map(([title, text], index) => (
          <li key={title} className="card p-4">
            <div className="mb-2 flex size-7 items-center justify-center rounded-full bg-accent/20 font-semibold text-accent-soft">
              {index + 1}
            </div>
            <div className="font-semibold">{title}</div>
            <div className="mt-1 text-muted">{text}</div>
          </li>
        ))}
      </ol>
      <div className="flex gap-3">
        <Button variant="primary" onClick={() => goTo('settings')}>
          Set up my connections
        </Button>
        <Button variant="demo" onClick={() => void explore()}>
          <Icon name="flask" /> Explore with demo data
        </Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
