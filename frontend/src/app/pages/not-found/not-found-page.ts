import { ChangeDetectionStrategy, Component, RESPONSE_INIT, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Seo } from '../../core/seo';

/** Any URL that is not a page; answered with a real 404 status when rendered on the server. */
@Component({
  selector: 'bd-not-found-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <!--
        The road as its own page draws it, and where it ends: the sign of a road that leads nowhere
        and, as its last kilometre, the number a browser is answered with. Beyond, only where a
        road would go. A phone shows the end of it, the same size: the rest is cut off at the left.
      -->
      <svg
        class="road-end"
        viewBox="0 0 576 132"
        preserveAspectRatio="xMaxYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        <path class="beyond" d="M436 79.75H580M436 96.25H580" />
        <path class="asphalt" d="M-20 88H420" />
        <path class="dashes" d="M-24 88H410" />
        <path class="post" d="M420 52V80" />
        <rect class="sign" x="397" y="6" width="46" height="46" rx="5" />
        <rect class="rim" x="399.75" y="8.75" width="40.5" height="40.5" rx="3" />
        <rect class="way" x="414.5" y="24" width="11" height="21" />
        <rect class="stop" x="406" y="14" width="28" height="11" rx="1" />
        <text x="90" y="124">401</text>
        <text x="200" y="124">402</text>
        <text x="310" y="124">403</text>
        <text class="last" x="420" y="124">km 404</text>
      </svg>
      <h1 i18n="@@notFound.heading">Esta página no existe</h1>
      <p i18n="@@notFound.body">
        Puede que el enlace esté mal escrito o que la página ya no exista.
      </p>
      <a routerLink="/" class="button" i18n="@@notFound.home">Ir al mapa</a>
    </section>
  `,
  styles: `
    section {
      display: grid;
      justify-items: start;
      gap: 0.75rem;
      max-width: 36rem;
      margin: 3rem auto;
    }
    h1 {
      margin: 0;
      font-family: var(--bd-font-condensed);
      font-size: 2rem;
    }
    p {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }

    // As tall as it is drawn, whatever the width: its figures are then the size of the strip's own
    // on a road's page. It comes from beyond the left edge and fades out where no road is.
    .road-end {
      width: 100%;
      height: 8.25rem;
      margin-bottom: 0.25rem;
      mask-image: linear-gradient(
        90deg,
        transparent,
        #000 2.5rem,
        #000 calc(100% - 5.5rem),
        transparent
      );
      fill: none;
    }
    // The strip of a road's page (road-strip.scss): the same asphalt, the same dashes.
    .asphalt {
      stroke: #3b3f45;
      stroke-width: 18;
      stroke-linecap: round;
    }
    .dashes {
      stroke: #f5f5f5;
      stroke-width: 2;
      stroke-dasharray: 14 14;
    }
    .beyond {
      stroke: var(--mat-sys-outline);
      stroke-width: 1.5;
      stroke-dasharray: 5 7;
    }
    .post {
      stroke: var(--mat-sys-outline);
      stroke-width: 2;
    }
    // "Calzada sin salida", in the colours the road badges take from the signs.
    .sign {
      fill: var(--bd-sign-blue);
    }
    .rim {
      stroke: #fff;
      stroke-width: 1.5;
    }
    .way {
      fill: #fff;
    }
    .stop {
      fill: var(--bd-sign-red);
    }
    text {
      fill: var(--mat-sys-on-surface-variant);
      font: 600 1rem var(--bd-font-condensed);
      text-anchor: middle;
    }
    .last {
      fill: var(--mat-sys-on-surface);
      font-weight: 700;
    }
  `,
})
export class NotFoundPage {
  constructor() {
    inject(Seo).notFound($localize`:@@notFound.title:Página no encontrada`);
    const response = inject(RESPONSE_INIT, { optional: true });
    if (response) {
      response.status = 404;
    }
  }
}
