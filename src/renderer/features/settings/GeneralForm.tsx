import { type FormEvent, useState } from 'react';
import type { GeneralSettings } from '../../../shared/schemas';
import { Button, Field, Notice, Select, TextField } from '../../components/ui';
import { errorMessage } from '../../lib/useRequest';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function GeneralForm({ general, onSaved }: { general: GeneralSettings; onSaved: () => void }) {
  const [values, setValues] = useState(general);
  const [loaded, setLoaded] = useState(general);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Take over settings that changed elsewhere, such as after erasing, without losing the message.
  if (JSON.stringify(general) !== JSON.stringify(loaded)) {
    setLoaded(general);
    setValues(general);
  }

  const set = <K extends keyof GeneralSettings>(key: K, value: GeneralSettings[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Start afresh, so that a repeated save shows its message for the full time.
    setMessage(null);
    try {
      await window.streamline.saveGeneralSettings(values);
      setMessage({ ok: true, text: 'Saved.' });
      onSaved();
    } catch (error) {
      setMessage({ ok: false, text: errorMessage(error) });
    }
  };

  return (
    <form className="card flex flex-col gap-3 p-5" aria-label="Working time and sync" onSubmit={(event) => void submit(event)}>
      <div className="grid grid-cols-3 gap-3">
        <TextField label="Time zone" value={values.timeZone} onChange={(value) => set('timeZone', value)} />
        <TextField
          label="Public holidays"
          value={values.holidayRegion}
          onChange={(value) => set('holidayRegion', value.toUpperCase())}
          hint="Country code, optionally with region: DE or DE-BY."
        />
        <TextField
          label="Working hours per day"
          type="number"
          value={String(values.workdayHours)}
          onChange={(value) => set('workdayHours', Number(value))}
        />
        <TextField label="Workday starts" type="time" value={values.workdayStart} onChange={(value) => set('workdayStart', value)} />
        <TextField label="Workday ends" type="time" value={values.workdayEnd} onChange={(value) => set('workdayEnd', value)} />
        <Field label="Working days">
          {(id) => (
            <div id={id} className="flex gap-1">
              {DAYS.map((label, index) => {
                const day = index + 1;
                const isOn = values.workDays.includes(day);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={isOn}
                    onClick={() =>
                      set('workDays', isOn ? values.workDays.filter((d) => d !== day) : [...values.workDays, day].sort())
                    }
                    className={`cursor-pointer rounded-lg px-2 py-2 text-[11px] font-medium ${
                      isOn ? 'bg-accent on-accent' : 'bg-surface-2 text-muted'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </Field>
        <TextField
          label="History to load (months)"
          type="number"
          value={String(values.historyMonths)}
          onChange={(value) => set('historyMonths', Number(value))}
          hint="Downloaded once, then kept on this Mac."
        />
        <Field label="Automatic sync" hint="Fetches only what changed, while the app is open.">
          {(id) => (
            <Select
              id={id}
              label="Automatic sync"
              value={values.syncIntervalHours}
              onChange={(value) => set('syncIntervalHours', value)}
              options={[
                { value: 0, label: 'Off — I press Sync now' },
                { value: 1, label: 'Every hour' },
                { value: 4, label: 'Every 4 hours' },
                { value: 24, label: 'Once a day' },
              ]}
            />
          )}
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary">
          Save
        </Button>
        {message && (
          <Notice tone={message.ok ? 'success' : 'error'} onClose={() => setMessage(null)}>
            {message.text}
          </Notice>
        )}
      </div>
    </form>
  );
}
