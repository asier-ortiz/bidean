import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CONTACT_EMAIL } from '../../core/contact';
import { Seo } from '../../core/seo';

/**
 * What a visitor who uses a keyboard, a screen reader or a magnified page can expect of Bidean, what
 * does not work for them yet, how it is checked, and where to write when something fails. Every line
 * of it says what was seen to hold: a change that makes one untrue has to change the page too.
 */
@Component({
  selector: 'bd-accessibility-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './accessibility-page.html',
  styleUrl: './accessibility-page.scss',
})
export class AccessibilityPage {
  protected readonly contact = CONTACT_EMAIL;

  constructor() {
    inject(Seo).update({
      page: 'accessibility',
      title: $localize`:@@accessibility.title:Accesibilidad`,
      description: $localize`:@@accessibility.description:Qué se ha comprobado para usar Bidean con teclado, lector de pantalla o la página ampliada, qué no llega todavía y cómo avisar de un problema.`,
    });
  }
}
