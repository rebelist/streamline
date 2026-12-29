import type { ChartData } from '../../shared/types';
import { formatValue } from '../lib/format';

const AXIS_TEXT = '#a1a1a6';
const GRID_LINE = 'rgba(161, 161, 166, 0.12)';
const WARNING = '#fde047';

const fade = (color: string) => ({
  type: 'linear',
  x: 0,
  y: 0,
  x2: 0,
  y2: 1,
  colorStops: [
    { offset: 0, color: `${color}66` },
    { offset: 1, color: `${color}00` },
  ],
});

const barFill = (color: string) => ({
  type: 'linear',
  x: 0,
  y: 0,
  x2: 0,
  y2: 1,
  colorStops: [
    { offset: 0, color },
    { offset: 1, color: `${color}55` },
  ],
});

/** Translates the chart of a metric into an ECharts option. `colors` follow the order of the series. */
export function buildChartOption(chart: ChartData, colors: readonly string[], axisName = '') {
  const isRanking = chart.kind === 'ranking';
  const type = chart.kind === 'line' || chart.kind === 'area' ? 'line' : 'bar';
  const hasLegend = chart.series.length > 1;

  const nameStyle = { color: AXIS_TEXT, fontSize: 11 };
  const categoryAxis = {
    type: 'category',
    data: chart.categories,
    boundaryGap: type === 'bar',
    inverse: isRanking,
    axisLine: { lineStyle: { color: GRID_LINE } },
    axisTick: { show: false },
    axisLabel: { color: AXIS_TEXT, fontSize: 11, hideOverlap: true },
  };
  const valueAxis = {
    type: 'value',
    minInterval: chart.unit === 'count' ? 1 : undefined,
    // The axis does not stretch for a reference line by itself.
    max: chart.reference
      ? ({ max }: { max: number }) => {
          const value = chart.reference?.value ?? 0;
          return max < value ? Math.ceil(value) : undefined;
        }
      : undefined,
    splitLine: { lineStyle: { color: GRID_LINE } },
    axisLabel: { color: AXIS_TEXT, fontSize: 11 },
    // The unit is written beside the axis: above it, or below for the sideways ranking chart.
    name: axisName,
    nameTextStyle: { ...nameStyle, align: isRanking ? 'center' : 'left' },
    nameLocation: isRanking ? 'middle' : 'end',
    nameGap: isRanking ? 24 : 12,
  };

  return {
    animationDuration: 500,
    color: [...colors],
    grid: { left: 4, right: 12, top: hasLegend || chart.reference || (axisName && !isRanking) ? 32 : 12, bottom: axisName && isRanking ? 22 : 2, containLabel: true },
    legend: hasLegend
      ? { top: 0, right: 0, itemWidth: 10, itemHeight: 10, icon: 'circle', textStyle: { color: AXIS_TEXT, fontSize: 11 } }
      : undefined,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: type === 'bar' ? 'shadow' : 'line', shadowStyle: { color: 'rgba(255, 255, 255, 0.05)' } },
      backgroundColor: '#222224',
      borderColor: '#2e2e31',
      textStyle: { color: '#f4f4f5', fontSize: 12 },
      confine: true,
      valueFormatter: (value: unknown) => formatValue(typeof value === 'number' ? value : null, chart.unit),
    },
    xAxis: isRanking ? valueAxis : categoryAxis,
    yAxis: isRanking ? categoryAxis : valueAxis,
    series: chart.series.map((series, index) => {
      const color = colors[index % colors.length] as string;
      const base = { name: series.name, type, data: series.values };
      if (type === 'bar') {
        const { reference } = chart;
        return {
          ...base,
          // Bars beyond the reference line stand out in the warning color.
          data: reference
            ? series.values.map((value) =>
                value !== null && value > reference.value ? { value, itemStyle: { color: WARNING } } : value,
              )
            : series.values,
          markLine: reference && {
            silent: true,
            symbol: 'none',
            lineStyle: { color: WARNING, type: 'dashed', width: 1.5 },
            label: {
              color: WARNING,
              fontSize: 10,
              position: 'start',
              formatter: `${reference.label} ${formatValue(reference.value, chart.unit)}`,
            },
            data: [{ xAxis: reference.value }],
          },
          barMaxWidth: isRanking ? 14 : 28,
          itemStyle: {
            color: isRanking ? color : barFill(color),
            borderRadius: isRanking ? [0, 7, 7, 0] : [6, 6, 0, 0],
          },
        };
      }
      return {
        ...base,
        smooth: 0.3,
        connectNulls: true,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { width: 2.5, type: index === 0 ? 'solid' : 'dashed' },
        areaStyle: index === 0 ? { color: fade(color) } : undefined,
      };
    }),
  };
}
