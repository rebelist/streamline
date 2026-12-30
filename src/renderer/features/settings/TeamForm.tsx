import { type FormEvent, type ReactNode, useState } from 'react';
import type { Team } from '../../../shared/schemas';
import { defaultTeamConfig } from '../../../shared/team-defaults';
import { Button, Field, Notice, Select, TextField } from '../../components/ui';
import { errorMessage } from '../../lib/useRequest';
import { type TeamFormValues, toFormValues, toTeamConfig } from './team-form-model';

function Group({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-line pt-4">
      <legend className="float-left mb-1 w-full font-semibold">{title}</legend>
      <p className="clear-left mb-3 text-muted">{description}</p>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </fieldset>
  );
}

export function TeamForm({ team, onDone, onCancel }: { team: Team | null; onDone: () => void; onCancel: () => void }) {
  const [values, setValues] = useState<TeamFormValues>(() => toFormValues(team ?? defaultTeamConfig()));
  const [error, setError] = useState<string | null>(null);

  const bind = <K extends keyof TeamFormValues>(field: K) => ({
    value: values[field],
    onChange: (value: TeamFormValues[K]) => setValues((current) => ({ ...current, [field]: value })),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await window.streamline.saveTeam({ id: team?.id, config: toTeamConfig(values) });
      onDone();
    } catch (reason) {
      setError(errorMessage(reason));
    }
  };

  return (
    <form className="card flex flex-col gap-4 p-5" aria-label="Team" onSubmit={(event) => void submit(event)}>
      <h3 className="text-[15px] font-semibold">{team ? `Edit ${team.name}` : 'New team'}</h3>
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Team name" {...bind('name')} placeholder="Rocket" />
      </div>

      <Group title="Jira" description="Which tickets belong to this team, and what its workflow is called.">
        <TextField label="Project key" {...bind('projectKey')} placeholder="SHOP" />
        <TextField label="Board ID" {...bind('boardId')} placeholder="533" hint="Needed for sprints. It is in the board address: rapidView=533." />
        <TextField label="Team field" {...bind('teamField')} hint="The Jira field that names the team." />
        <TextField label="Team value" {...bind('teamValue')} placeholder="Rocket" hint="Leave empty to include the whole project." />
        <TextField label="Issue types" {...bind('issueTypes')} hint="Also the choices of the ticket type filter." />
        <TextField label="Bug types" {...bind('bugTypes')} hint="Counted as escaped defects." />
        <TextField label="In-progress statuses" {...bind('inProgressStatuses')} hint="Include review and testing statuses." />
        <TextField label="Done statuses" {...bind('doneStatuses')} />
        <TextField label="Story points field" {...bind('storyPointsField')} placeholder="Found automatically" />
        <TextField label="Sprint close time" type="time" {...bind('sprintCloseTime')} hint="Optional. Work finished after this on the last day does not count for the sprint." />
      </Group>

      <Group title="GitLab" description="Where this team ships code.">
        <Field label="Projects" hint="One path per line, such as group/api.">
          {(id) => (
            <textarea
              id={id}
              className="field h-24 resize-none"
              spellCheck={false}
              value={values.projects}
              onChange={(event) => bind('projects').onChange(event.target.value)}
            />
          )}
        </Field>
        <div className="flex flex-col gap-3">
          <TextField label="Production environment" {...bind('environment')} />
          <TextField label="Ignored reviewers" {...bind('ignoredReviewers')} hint="Usernames of bots whose comments do not count." />
        </div>
      </Group>

      <Group title="PagerDuty" description="The services whose incidents this team answers for.">
        <TextField label="Service IDs" {...bind('serviceIds')} placeholder="PABC123" hint="The last part of a service's address." />
        <Field label="Real incidents" hint="Choose by priority to leave out monitoring alerts. Sync once first.">
          {(id) => (
            <Select
              id={id}
              label="Real incidents"
              {...bind('incidents')}
              options={[
                { value: 'all', label: 'Every incident' },
                { value: 'prioritized', label: 'Only those with a priority' },
              ]}
            />
          )}
        </Field>
        <TextField label="Priorities that count" {...bind('priorities')} placeholder="P1, P2" hint="Used with priority only. Leave empty for any priority." />
        <Field label="Urgency">
          {(id) => (
            <Select
              id={id}
              label="Urgency"
              {...bind('urgency')}
              options={[
                { value: 'all', label: 'All urgencies' },
                { value: 'high', label: 'High urgency only' },
              ]}
            />
          )}
        </Field>
        <TextField
          label="Failure window (hours)"
          type="number"
          {...bind('failureWindowHours')}
          hint="An incident this soon after a deployment counts as a failed change."
        />
      </Group>

      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary">
          Save team
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
