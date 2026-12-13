import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../api/api';
import { importDays } from '../../api/fn/admin/import-days';
import { me } from '../../api/fn/admin/me';
import { resubmitEvents } from '../../api/fn/admin/resubmit-events';
import { status } from '../../api/fn/admin/status';
import { Formats } from '../../core/format';
import { reloadOnLiveRevision } from '../../core/live';
import { currentLang } from '../../core/locale';
import { Now } from '../../core/now';
import { Seo } from '../../core/seo';
import { Icon } from '../../shared/icon';

/**
 * The administrator's page: log in, see how the feeds, imports, live streams and alerts are doing,
 * import days again and redeliver waiting events. Rendered in the browser only: it depends on a
 * session cookie the server-side render never has.
 */
@Component({
  selector: 'bd-admin-page',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.scss',
})
export class AdminPage {
  private readonly api = inject(Api);
  private readonly http = inject(HttpClient);
  protected readonly now = inject(Now);
  protected readonly formats = new Formats(currentLang());

  protected readonly user = rxResource({ stream: () => this.api.invoke(me) });
  protected readonly loggedIn = computed(() => this.user.hasValue());
  protected readonly status = rxResource({
    params: () => (this.loggedIn() ? true : undefined),
    stream: () => this.api.invoke(status),
  });

  protected readonly username = signal('admin');
  protected readonly password = signal('');
  protected readonly loginFailed = signal(false);
  protected readonly importFrom = signal('');
  protected readonly importTo = signal('');
  protected readonly notice = signal<'imported' | 'resubmitted' | 'failed' | null>(null);

  constructor() {
    inject(Seo).notFound($localize`:@@admin.title:Administración`);
    reloadOnLiveRevision(() => {
      if (this.loggedIn()) {
        this.status.reload();
      }
    });
  }

  protected async login(event: Event): Promise<void> {
    event.preventDefault();
    this.loginFailed.set(false);
    try {
      // A form post, as Spring Security expects; Angular adds the XSRF-TOKEN cookie as a header.
      await firstValueFrom(
        this.http.post(
          '/api/v1/admin/login',
          new HttpParams().set('username', this.username()).set('password', this.password()),
        ),
      );
      this.password.set('');
      this.user.reload();
    } catch (error) {
      this.loginFailed.set(error instanceof HttpErrorResponse);
    }
  }

  protected async logout(): Promise<void> {
    await firstValueFrom(this.http.post('/api/v1/admin/logout', null)).catch(() => undefined);
    this.user.reload();
  }

  protected async importRange(event: Event): Promise<void> {
    event.preventDefault();
    await this.act('imported', () =>
      firstValueFrom(
        this.api.invoke(importDays, { body: { from: this.importFrom(), to: this.importTo() } }),
      ),
    );
  }

  protected async resubmit(): Promise<void> {
    await this.act('resubmitted', () => firstValueFrom(this.api.invoke(resubmitEvents)));
  }

  protected since(iso: string | null): string {
    return iso ? this.formats.relativeTime(iso, this.now.value()) : '—';
  }

  protected duration(start: string | null, end: string | null): string {
    if (!start || !end) {
      return '—';
    }
    const minutes = (Date.parse(end) - Date.parse(start)) / 60_000;
    return minutes < 1 ? `${Math.round(minutes * 60)} s` : this.formats.duration(minutes);
  }

  private async act(
    success: 'imported' | 'resubmitted',
    action: () => Promise<unknown>,
  ): Promise<void> {
    this.notice.set(null);
    try {
      await action();
      this.notice.set(success);
      setTimeout(() => this.status.reload(), 3000);
    } catch {
      this.notice.set('failed');
    }
  }
}
