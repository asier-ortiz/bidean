import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IncidentType } from '../core/incidents';

/**
 * How many incidents of one kind, in words: "1 accidente", "12 obras". A sentence of its own per kind,
 * since each language counts in its own way ("3 istripu", "istripu 1").
 */
@Component({
  selector: 'bd-type-count',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (type()) {
      @case ('ACCIDENT') {
        <ng-container i18n="@@count.accident">{count(), plural,
          =1 {1 accidente}
          other {{{count()}} accidentes}
        }</ng-container>
      }
      @case ('CLOSURE') {
        <ng-container i18n="@@count.closure">{count(), plural,
          =1 {1 restricción}
          other {{{count()}} restricciones}
        }</ng-container>
      }
      @case ('BREAKDOWN') {
        <ng-container i18n="@@count.breakdown">{count(), plural,
          =1 {1 avería}
          other {{{count()}} averías}
        }</ng-container>
      }
      @case ('OBSTRUCTION') {
        <ng-container i18n="@@count.obstruction">{count(), plural,
          =1 {1 obstáculo}
          other {{{count()}} obstáculos}
        }</ng-container>
      }
      @case ('CONGESTION') {
        <ng-container i18n="@@count.congestion">{count(), plural,
          =1 {1 retención}
          other {{{count()}} retenciones}
        }</ng-container>
      }
      @case ('WEATHER') {
        <ng-container i18n="@@count.weather">{count(), plural,
          =1 {1 aviso meteorológico}
          other {{{count()}} avisos meteorológicos}
        }</ng-container>
      }
      @case ('EVENT') {
        <ng-container i18n="@@count.event">{count(), plural,
          =1 {1 evento}
          other {{{count()}} eventos}
        }</ng-container>
      }
      @case ('ROADWORKS') {
        <ng-container i18n="@@count.roadworks">{count(), plural,
          =1 {1 obra}
          other {{{count()}} obras}
        }</ng-container>
      }
      @default {
        <ng-container i18n="@@count.other">{count(), plural,
          =1 {1 incidencia}
          other {{{count()}} incidencias}
        }</ng-container>
      }
    }
  `,
})
export class TypeCount {
  readonly type = input.required<IncidentType>();
  readonly count = input.required<number>();
}
