import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import type { ChartData } from '../../shared/types';
import { buildChartOption } from './chart-options';

echarts.use([
  BarChart,
  LineChart,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
  CanvasRenderer,
]);

interface ChartProps {
  chart: ChartData;
  label: string;
  /** One color per series. Pass a constant, so that the chart is not redrawn on every render. */
  colors: readonly string[];
  /** What the values are measured in. */
  axis?: string;
  /** Called with the index of the category that was clicked. */
  onSelect?: (index: number) => void;
}

export function Chart({ chart, label, colors, axis, onSelect }: ChartProps) {
  const element = useRef<HTMLDivElement>(null);
  const instance = useRef<echarts.ECharts | null>(null);
  const latest = useRef({ chart, onSelect });
  latest.current = { chart, onSelect };

  useEffect(() => {
    if (!element.current) {
      return;
    }
    const created = echarts.init(element.current);
    instance.current = created;

    // Listening on the whole plot, so that a click anywhere in a column selects it.
    created.getZr().on('click', (event) => {
      const point = [event.offsetX, event.offsetY];
      if (!created.containPixel('grid', point)) {
        return;
      }
      const [x = 0, y = 0] = created.convertFromPixel({ seriesIndex: 0 }, point);
      const index = Math.round(latest.current.chart.kind === 'ranking' ? y : x);
      latest.current.onSelect?.(index);
    });

    const observer = new ResizeObserver(() => created.resize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      created.dispose();
      instance.current = null;
    };
  }, []);

  useEffect(() => {
    instance.current?.setOption(buildChartOption(chart, colors, axis), { notMerge: true });
  }, [chart, colors, axis]);

  return <div ref={element} role="img" aria-label={label} className="h-full w-full cursor-pointer" />;
}
