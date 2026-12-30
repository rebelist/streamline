import type { Team } from '../../shared/schemas';
import { Select } from './ui';

/** The saved choice, or null for all types when nothing is chosen or the team no longer has that type. */
export const chosenType = (team: Team, saved: string | null | undefined): string | null =>
  team.jira.issueTypes.find((type) => type === saved) ?? null;

/** Narrows the ticket metrics to one of the issue types in the team settings. */
export function TicketTypeSelect({
  team,
  value,
  onChange,
}: {
  team: Team;
  value: string | null;
  onChange: (type: string | null) => void;
}) {
  const options = [{ value: '', label: 'All types' }, ...team.jira.issueTypes.map((type) => ({ value: type, label: type }))];
  return (
    <Select
      label="Ticket type"
      className="!w-40"
      value={value ?? ''}
      options={options}
      onChange={(type) => onChange(type || null)}
    />
  );
}
