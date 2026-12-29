export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function mean(values: number[]): number | null {
  return values.length === 0 ? null : sum(values) / values.length;
}

/** Percentile with linear interpolation between the two nearest values. `p` runs from 0 to 100. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * (p / 100);
  const lower = Math.floor(position);
  const low = sorted[lower] as number;
  const high = sorted[Math.ceil(position)] as number;
  return low + (high - low) * (position - lower);
}

export function median(values: number[]): number | null {
  return percentile(values, 50);
}

export function percentage(part: number, whole: number): number | null {
  return whole === 0 ? null : (part / whole) * 100;
}
