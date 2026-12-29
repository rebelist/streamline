import { SOURCE_NAMES } from '../../shared/metrics';
import type { SyncReport } from '../../shared/types';
import { Drawer } from '../components/ui';
import { formatDateTime } from '../lib/format';

const TONES = { ok: 'text-success', skipped: 'text-muted', error: 'text-warning' };

interface Props {
  report: SyncReport;
  timeZone: string;
  onClose: () => void;
}

/** What the last sync did for each team and service, with every message in full. */
export function SyncReportDrawer({ report, timeZone, onClose }: Props) {
  return (
    <Drawer title="Last sync" onClose={onClose}>
      <p className="mb-3 text-muted">{formatDateTime(report.finishedAt, timeZone)}</p>
      <ul className="flex flex-col gap-2">
        {report.results.map((result) => (
          <li key={`${result.teamId}:${result.source}`} className="card p-3">
            <div className={`font-semibold ${TONES[result.status]}`}>
              {result.teamName} · {SOURCE_NAMES[result.source]}
            </div>
            <div className="selectable break-words">{result.message}</div>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}
