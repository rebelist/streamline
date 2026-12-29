import { useEffect, useRef, useState } from 'react';
import type { DateRange, Granularity } from '../../shared/schemas';
import { RANGE_PRESETS } from '../lib/date-range';
import { Segmented, Select } from './ui';

const GRANULARITIES: { value: Granularity; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'day', label: 'By day' },
  { value: 'week', label: 'By week' },
  { value: 'month', label: 'By month' },
  { value: 'sprint', label: 'By sprint' },
];

/** Typing a date passes through other dates, such as the year 0002, so it is applied once typing pauses. */
const TYPING_PAUSE_MS = 700;
const isComplete = (date: string) => /^20\d{2}-\d{2}-\d{2}$/.test(date);

function DateField({ label, value, onCommit }: { label: string; value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setDraft(value);
  }
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  });

  useEffect(() => {
    if (draft === value || !isComplete(draft)) {
      return;
    }
    const timer = setTimeout(() => commit.current(draft), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [draft, value]);

  return (
    <input
      type="date"
      aria-label={label}
      className="field !w-36"
      min="2000-01-01"
      max="2099-12-31"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (!isComplete(draft)) {
          setDraft(value);
        } else if (draft !== value) {
          onCommit(draft);
        }
      }}
    />
  );
}

interface RangeControlsProps {
  range: DateRange;
  /** The concrete dates of the range. */
  from: string;
  to: string;
  granularity: Granularity;
  onRange: (range: DateRange) => void;
  onGranularity: (granularity: Granularity) => void;
}

export function RangeControls({ range, from, to, granularity, onRange, onGranularity }: RangeControlsProps) {
  return (
    <>
      <Segmented
        label="Date range"
        value={range.preset}
        options={RANGE_PRESETS}
        onChange={(preset) => onRange(preset === 'custom' ? { preset, from, to } : { preset })}
      />
      {range.preset === 'custom' && (
        <div className="flex items-center gap-2">
          <DateField label="From" value={from} onCommit={(value) => onRange({ preset: 'custom', from: value, to })} />
          <span className="text-muted">to</span>
          <DateField label="To" value={to} onCommit={(value) => onRange({ preset: 'custom', from, to: value })} />
        </div>
      )}
      <Select label="Group by" className="!w-36" value={granularity} options={GRANULARITIES} onChange={onGranularity} />
    </>
  );
}
