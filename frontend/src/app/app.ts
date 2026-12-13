import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Application shell: header, the routed page and the data attribution footer. */
@Component({
  selector: 'bd-root',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="shell-header">
      <span class="brand">Bidean</span>
      <span class="tagline" i18n="@@shell.tagline"
        >Las carreteras vascas, ahora, con datos oficiales.</span
      >
    </header>

    <main class="shell-main">
      <router-outlet />
    </main>

    <footer class="shell-footer">
      <p i18n="@@shell.attribution">
        Datos: Open Data Euskadi y Dirección de Tráfico del Gobierno Vasco (vía DGT NAP). Servicio
        no oficial.
      </p>
    </footer>
  `,
  styleUrl: './app.scss',
})
export class App {}
