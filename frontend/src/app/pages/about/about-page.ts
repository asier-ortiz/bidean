import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Seo } from '../../core/seo';

/** What Bidean is, where its data comes from, privacy and the unofficial-service notice. */
@Component({
  selector: 'bd-about-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './about-page.html',
  styleUrl: './about-page.scss',
})
export class AboutPage {
  constructor() {
    inject(Seo).update({
      page: 'about',
      title: $localize`:@@about.title:Acerca de Bidean`,
      description: $localize`:@@about.description:Qué es Bidean, de dónde salen sus datos de tráfico y qué hace (y no hace) con los tuyos.`,
    });
  }
}
