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
