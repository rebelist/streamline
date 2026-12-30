import type { MetricCategory } from '../../shared/metrics';
import { CATEGORIES } from './category';
import { Icon } from './icons';

export function CategoryIcon({ category, size = 14 }: { category: MetricCategory; size?: number }) {
  return (
    <span className={`shrink-0 ${CATEGORIES[category].textClass}`} title={`${category} metric`}>
      <Icon name={CATEGORIES[category].icon} size={size} />
    </span>
  );
}
