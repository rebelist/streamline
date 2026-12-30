import { METRICS } from '../../../shared/metrics';
import type { DrillRecord, MetricResult } from '../../../shared/types';
import { useApp } from '../../app/context';
import { Icon } from '../../components/icons';
import { Drawer, EmptyState } from '../../components/ui';
import { formatDate, formatValue } from '../../lib/format';

/** The tickets, merge requests, deployments or incidents behind a number. */
export function DrillDrawer({
  result,
  bucket,
  onClose,
}: {
  result: Extract<MetricResult, { status: 'ok' }>;
  bucket: number | null;
  onClose: () => void;
}) {
  const { state } = useApp();
  const { title, description } = METRICS[result.id];
  // Work in progress has one record per period a ticket was open in; the full list names each ticket once.
  const all =
    result.id === 'wip' ? [...new Map(result.records.map((record) => [record.key, record])).values()] : result.records;
  const records = bucket === null ? all : result.records.filter((record) => record.bucket === bucket);
  const heading = bucket === null ? title : `${title} · ${result.chart.categories[bucket] ?? ''}`;

  const content = (record: DrillRecord) => (
    <>
      <div className="flex items-center gap-2">
        <span className="font-semibold text-accent-soft">{record.key}</span>
        {record.tag && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] text-muted">{record.tag}</span>}
        {record.url && <Icon name="external" size={12} className="text-muted" />}
        <span className="ml-auto font-semibold">
          {record.unit ? formatValue(record.value, record.unit) : ''}
        </span>
      </div>
      <div className="mt-0.5 flex justify-between gap-3 text-muted">
        <span className="truncate">{record.title}</span>
        <span className="shrink-0 text-[11px]">{formatDate(record.at, state.timeZone)}</span>
      </div>
    </>
  );

  return (
    <Drawer title={heading} onClose={onClose}>
      <p className="mb-4 text-muted">{description}</p>
      {records.length === 0 ? (
        <EmptyState title="Nothing here" />
      ) : (
        <ul className="flex flex-col gap-2">
          {records.map((record, index) => (
            <li key={`${record.key}:${record.bucket}:${index}`}>
              {record.url ? (
                <button
                  type="button"
                  className="w-full cursor-pointer rounded-xl border border-line px-3 py-2 text-left hover:border-accent"
                  onClick={() => void window.streamline.openExternal(record.url as string)}
                >
                  {content(record)}
                </button>
              ) : (
                <div className="rounded-xl border border-line px-3 py-2">{content(record)}</div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  );
}
