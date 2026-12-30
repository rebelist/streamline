import type { MetricId } from '../../../shared/metrics';
import type { Widget } from '../../../shared/schemas';

export const GRID_COLUMNS = 12;
const DEFAULT_SIZE = { w: 6, h: 8 };
export const MIN_SIZE = { minW: 3, minH: 6 };

/** Adds the widget at the bottom, or removes it when it is already shown. */
export function toggleWidget(widgets: Widget[], metric: MetricId): Widget[] {
  if (widgets.some((widget) => widget.metric === metric)) {
    return widgets.filter((widget) => widget.metric !== metric);
  }
  const bottom = Math.max(0, ...widgets.map((widget) => widget.y + widget.h));
  return [...widgets, { metric, x: 0, y: bottom, ...DEFAULT_SIZE }];
}

/** Takes positions and sizes from the grid. Returns null when nothing moved. */
export function applyLayout(
  widgets: Widget[],
  layout: readonly { i: string; x: number; y: number; w: number; h: number }[],
): Widget[] | null {
  let changed = false;
  const next = widgets.map((widget) => {
    const item = layout.find((candidate) => candidate.i === widget.metric);
    if (!item || (item.x === widget.x && item.y === widget.y && item.w === widget.w && item.h === widget.h)) {
      return widget;
    }
    changed = true;
    return { metric: widget.metric, x: item.x, y: item.y, w: item.w, h: item.h };
  });
  return changed ? next : null;
}

/** Widgets in reading order: top to bottom, then left to right. */
export function inReadingOrder(widgets: Widget[]): Widget[] {
  return [...widgets].sort((a, b) => a.y - b.y || a.x - b.x);
}
