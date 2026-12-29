import { METRIC_IDS, type MetricCategory, METRICS, type MetricId } from '../../../shared/metrics';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Drawer } from '../../components/ui';

const CATEGORIES: MetricCategory[] = ['Flow', 'Engineering'];

export function WidgetPicker({
  selected,
  onToggle,
  onClose,
}: {
  selected: MetricId[];
  onToggle: (metric: MetricId) => void;
  onClose: () => void;
}) {
  return (
    <Drawer title="Choose metrics" onClose={onClose}>
      <p className="mb-4 text-muted">Your choice and layout are saved for this team.</p>
      {CATEGORIES.map((category) => (
        <fieldset key={category} className="mb-5">
          <legend className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted uppercase">
            <CategoryIcon category={category} />
            {category}
          </legend>
          <div className="flex flex-col gap-2">
            {METRIC_IDS.filter((id) => METRICS[id].category === category).map((id) => (
              <label
                key={id}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5 hover:border-accent"
              >
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-accent"
                  aria-label={METRICS[id].title}
                  checked={selected.includes(id)}
                  onChange={() => onToggle(id)}
                />
                <span>
                  <span className="block font-semibold">{METRICS[id].title}</span>
                  <span className="block text-muted">{METRICS[id].description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </Drawer>
  );
}
