import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { EChartsCoreOption, EChartsType } from 'echarts/core';

/**
 * A chart drawn by ECharts, loaded only in the browser and only when a chart is shown. Rendered as
 * SVG and named by its label for screen readers: ECharts' own generated description is in English
 * and lists raw values, and it would replace that label. Every chart in the app also has a table of
 * its data next to it, so no value depends on seeing or hovering. It is drawn again whenever its
 * room changes, wider or narrower.
 */
@Component({
  selector: 'bd-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #canvas class="canvas" role="img" [attr.aria-label]="label()"></div>`,
  styles: `
    :host {
      position: relative;
      display: block;
      height: 16rem;
      transition: opacity 150ms ease;
    }
    :host(.refreshing) {
      opacity: 0.55;
    }
    // Laid over the host, not in its flow: the drawing has the width it was drawn at, in pixels,
    // and in the flow that width would be the least the page around it could take. A window made
    // narrower then stayed as wide as the chart, which never learnt it had to be drawn again.
    .canvas {
      position: absolute;
      inset: 0;
      overflow: hidden;
    }
  `,
  host: { '[class.refreshing]': 'refreshing()' },
})
export class Chart {
  readonly options = input.required<EChartsCoreOption>();
  readonly label = input.required<string>();
  /** Keeps the last chart on screen, dimmed, while new data loads. */
  readonly refreshing = input(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly chart = signal<EChartsType | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(async () => {
      const echarts = await import('./echarts');
      const chart = echarts.init(this.canvas().nativeElement, undefined, { renderer: 'svg' });
      const observer = new ResizeObserver(() => chart.resize());
      observer.observe(this.canvas().nativeElement);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        chart.dispose();
      });
      this.chart.set(chart);
    });

    effect(() => {
      this.chart()?.setOption(this.options(), { notMerge: true });
    });
  }
}
