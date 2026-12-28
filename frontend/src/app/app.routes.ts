import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router, Routes } from '@angular/router';
import { PAGE_SLUGS, buildLang, pagePath } from './core/locale';
import { parseRoadCode, roadSlug } from './core/road-code';

const lang = buildLang();

/** `/carretera/AP68` and `/carretera/ap-68` are the same page; the first redirects to the second. */
const canonicalRoadCode: CanActivateFn = (route) => {
  const raw = route.paramMap.get('code') ?? '';
  const code = parseRoadCode(raw);
  if (code && roadSlug(code) !== raw) {
    const router = inject(Router);
    return new RedirectCommand(router.parseUrl('/' + pagePath('road', lang, roadSlug(code))));
  }
  return true;
};

/** Page paths are in the language of the build: /es/carretera/ap-68, /eu/errepidea/ap-68… */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home-page').then((m) => m.HomePage),
    data: { page: 'home' },
  },
  {
    path: `${PAGE_SLUGS.road[lang]}/:code`,
    loadComponent: () => import('./pages/road/road-page').then((m) => m.RoadPage),
    canActivate: [canonicalRoadCode],
    data: { page: 'road' },
  },
  {
    path: `${PAGE_SLUGS.town[lang]}/:slug`,
    loadComponent: () => import('./pages/town/town-page').then((m) => m.TownPage),
    data: { page: 'town' },
  },
  {
    path: `${PAGE_SLUGS.province[lang]}/:slug`,
    loadComponent: () => import('./pages/province/province-page').then((m) => m.ProvincePage),
    data: { page: 'province' },
  },
  {
    path: PAGE_SLUGS.roads[lang],
    loadComponent: () => import('./pages/roads/roads-page').then((m) => m.RoadsPage),
    data: { page: 'roads' },
  },
  {
    path: PAGE_SLUGS.near[lang],
    loadComponent: () => import('./pages/near/near-page').then((m) => m.NearPage),
    data: { page: 'near' },
  },
  {
    path: PAGE_SLUGS.trip[lang],
    loadComponent: () => import('./pages/trip/trip-page').then((m) => m.TripPage),
    data: { page: 'trip' },
  },
  {
    path: PAGE_SLUGS.passes[lang],
    loadComponent: () => import('./pages/passes/passes-page').then((m) => m.PassesPage),
    data: { page: 'passes' },
  },
  {
    path: PAGE_SLUGS.data[lang],
    loadComponent: () => import('./pages/data/data-page').then((m) => m.DataPage),
    data: { page: 'data' },
  },
  {
    path: PAGE_SLUGS.about[lang],
    loadComponent: () => import('./pages/about/about-page').then((m) => m.AboutPage),
    data: { page: 'about' },
  },
  {
    path: PAGE_SLUGS.accessibility[lang],
    loadComponent: () =>
      import('./pages/accessibility/accessibility-page').then((m) => m.AccessibilityPage),
    data: { page: 'accessibility' },
  },
  {
    // The same in every language: it is not a page for the public.
    path: 'admin',
    loadComponent: () => import('./pages/admin/admin-page').then((m) => m.AdminPage),
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found-page').then((m) => m.NotFoundPage),
  },
];
