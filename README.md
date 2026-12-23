# Bidean

[![Backend](https://github.com/asier-ortiz/bidean/actions/workflows/backend.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/backend.yml)
[![Frontend](https://github.com/asier-ortiz/bidean/actions/workflows/frontend.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/frontend.yml)
[![End-to-end](https://github.com/asier-ortiz/bidean/actions/workflows/e2e.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/e2e.yml)
[![Release](https://github.com/asier-ortiz/bidean/actions/workflows/release.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/release.yml)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-yellow.svg)](https://conventionalcommits.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Basque roads right now, from official data. *Bidean* means "on the way" in Basque.

> **Status:** work in progress. The project is being built in phases; this README grows with it.

---

## About the Project

A mobile-first web app that answers one question in two seconds: *how is my road right now?*

- **A page per road** (`/es/carretera/ap-68`, `/eu/errepidea/ap-68`, `/en/road/ap-68`): the road drawn
  along its real course (from OpenStreetMap), live incidents laid along it and on a strip of its
  kilometres, the road's cameras, and its black spots, critical hours and how long each kind of
  incident usually stays published. Any incident, tapped anywhere in the app, opens there in place: on the
  strip, on the map and through the camera nearest to it.
- **A page per town** (`/es/localidad/bilbao`, `/eu/herria/bilbao`, `/en/town/bilbao`): the incidents
  within its limits, the works announced, the roads that run through it and its cameras, on a map
  with the town's limit drawn. The feeds name a municipality for a third of the incidents and for no
  camera, so what lies in each of the 252 towns is worked out from where things are, with the
  municipal limits from OpenStreetMap. The search finds a town as it finds a road, and each road's
  page leads to the towns along it.
- **Weather warnings**: Euskalmet's official warnings for snow, frost, rain and wind, by the zones it
  warns by, for today and the two days after, on the home page, on each province's and on the page of
  the passes, in Euskalmet's own words. Bidean forecasts nothing itself. Its API asks who is calling:
  the warnings are read once a key has been given (`BIDEAN_EUSKALMET_PRIVATE_KEY_FILE` and
  `BIDEAN_EUSKALMET_LOGIN_ID`), and until then the pages say nothing of the weather.
- **Where the traffic is slow**: no public feed says how fast the cars are going, so Bidean does not
  pretend to. Under the map of a road, a town and a province, a link opens Google Maps over the same
  ground with its traffic layer on: a plain link, with nothing loaded from Google until it is followed.
- **A page per province** (`/es/provincia/bizkaia`, `/eu/lurraldea/bizkaia`, `/en/province/bizkaia`):
  what is in force in Álava, Bizkaia or Gipuzkoa, the works announced, how its mountain passes are,
  its roads with what is on each and its towns, the largest first, on a map with the province's
  limit. The home page says how many incidents each province has, and each town leads to its own.
- **Mountain passes** (`/es/puertos`, `/eu/mendateak`, `/en/mountain-passes`): in winter, what each of
  the 84 passes allows cars, lorries and articulated lorries, as the Traffic Directorate's bulletin
  says: those that call for caution or chains, or are closed, first, then all of them by province and
  on a map. The bulletin names no pass; each goes by the name the Directorate's own page gives it.
  The home page and each road's page say how theirs are.
- **What matters first**: lists show their most serious incidents (a closed road, then by kind, what
  holds traffic up before what does not) and fold the rest. An accident, a breakdown or an obstacle
  says how long its kind usually stays published, as Bidean has measured it.
  The home page also lists the roads that are going to be closed, day by day, as races and works are
  announced.
- **A live map** of the whole Basque Country, with a legend of what is on it, and a road search that
  understands `ap68`, `n 1` or `N-I`. A closed road has the no-entry sign, whatever closes it, and its
  stretch is drawn dashed; hiding the roadworks leaves it on the map. Incidents published without
  coordinates are placed at their kilometre, through an index of kilometre points learnt from the
  history and from the live feed itself, as precisely as the feed's own coordinates. A button puts an
  **aerial view** under it all, from two public tile services (OGC WMTS): the Basque Government's
  orthophoto, from geoEuskadi, when close enough to see a road, and the satellite picture the
  Instituto Geográfico Nacional serves when the whole region is on the map.
- **Live**: pages update by themselves when the traffic feed changes (server-sent events), and a notice
  appears when something happens on a road you follow.
- **Your roads**: follow a road with one tap, both ways or towards one of its ends ("Hacia Bilbao"),
  and the home page shows at a glance what is on it. They stay in your browser, no accounts. The feed
  names a destination for each incident (`BILBAO`, `Irun`, `AMBOS`); Bidean places it to tell which way
  along the road that is, so works on the other carriageway stay out of your way.
- **Alerts** (optional): turn them on for the roads you follow and Bidean sends a Web Push
  notification when an accident, breakdown or closed road appears on one, in the way you follow it,
  only on the days and hours you choose, and again when it clears. Roadworks stay quiet unless they
  close the road, and works or races announced days ahead speak when they begin. No account: the subscription is anonymous and managed with a token only your browser
  holds. The encryption and VAPID signing of the protocol are implemented with the JDK alone.
- **Installable** as an app (PWA), with an admin area behind Spring Security for imports and health.
- **History** (`/es/datos`): where and when incidents happen since 2021, on a calendar, a weekday by
  hour heatmap and a hexagon map, and on each road's page by kilometre, with how long incidents
  usually stay published. The 110,000 incidents are imported with Spring Batch, and also teach the app where
  each kilometre point is, to place what the live feed publishes without coordinates.
- **Without a mouse**: at each change axe-core checks every kind of page against WCAG 2.1 AA, and
  tests drive the keyboard through the skip link, a change of page and the way back up a page. The
  site's [accessibility page](https://bidean.eus/es/accesibilidad) says what works with a keyboard, a
  screen reader or a magnified page, and what does not yet. See
  [docs/accessibility.md](docs/accessibility.md).
- Spanish, Basque and English.

It combines two public feeds: the Basque Traffic Directorate's **live DATEX II feed** (what is active
now, and when it ends) and **Open Data Euskadi's traffic API** (history since 2020, cameras, mountain
passes). See [docs/data-sources.md](docs/data-sources.md).

---

## Technologies Used

**Backend:** Java 25, Spring Boot 4.2, Spring Modulith (modules, event publication registry), Spring
Data JPA with Hibernate 7 and Hibernate Spatial, PostgreSQL with PostGIS, Flyway, server-sent events,
Spring Batch, Testcontainers.

**Frontend:** Angular 22 (zoneless, signals, server-side rendering with hydration, `@defer`), Angular
Material 3, MapLibre GL with OpenFreeMap tiles and WMTS orthophotos (geoEuskadi, IGN), ECharts,
`@angular/localize`, an API client generated from the OpenAPI contract (ng-openapi-gen), Vitest.

**Operations:** Docker images (a layered Spring Boot jar on a JRE with Java's AOT cache, and the
Node.js server-side renderer), Docker Compose with a memory ceiling for each service, Caddy (HTTPS,
security headers), limits on what one address may ask, Micrometer with Prometheus and Grafana,
structured JSON logs.

**Quality and delivery:** Playwright end-to-end tests against the whole stack with WireMock feeds,
axe-core and the keyboard among them, GitHub Actions, CodeQL, Dependabot, semantic-release from Conventional Commits, images
on GHCR with SBOM and provenance, scanned by Trivy.

---

## Getting Started

Requirements: JDK 25, Node.js 26 (24 works too; CI and the image run 26) and Docker (running).

```bash
make backend    # API on http://localhost:8081 — starts a PostGIS container on its own
                # (see backend/.env.example for the admin password and VAPID keys)
                # Swagger UI, to try the API by hand: http://localhost:8081/swagger-ui.html
make frontend   # web app on http://localhost:4200 (in another terminal; it proxies /api to the API)
make test       # every test suite (integration tests use Testcontainers)
make            # list all tasks
```

### The whole stack in containers

```bash
cp .env.example .env   # set POSTGRES_PASSWORD at least
make up                # https://localhost (Caddy's local certificate: accept it, or run `caddy trust`)
make observability     # the same, plus Prometheus and Grafana on http://localhost:3000
make e2e               # end-to-end tests on a separate stack with WireMock feeds
make down
```

Caddy is the only service with published ports: it serves the pages and `/api`, and never
`/actuator`, whose health and metrics stay on the internal network.

| Variable | Used by | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | postgis, backend | Database password (required) |
| `BIDEAN_HOST` | caddy, frontend | Public host name; `localhost` by default. With a real domain, Caddy obtains its certificate |
| `BIDEAN_HSTS` | caddy | `Strict-Transport-Security` value: `max-age=0` locally, `max-age=31536000` on a real domain |
| `BIDEAN_ADMIN_PASSWORD` | backend | Opens `/admin` (user `admin`); unset, nobody can log in |
| `BIDEAN_PUSH_PUBLIC_KEY`, `BIDEAN_PUSH_PRIVATE_KEY` | backend | VAPID keys; unset, a pair is generated and kept in the database |
| `BIDEAN_REQUESTS_PER_MINUTE`, `BIDEAN_PAGES_PER_MINUTE` | backend, frontend | What one address may ask in a minute, of the API (1,200) and of pages (120), before it is answered `429` |
| `BIDEAN_PUSH_SUBJECT` | backend | Who push services may contact about the server: the repository by default, the site on a server |
| `GRAFANA_ADMIN_PASSWORD`, `GRAFANA_HOST` | grafana, caddy | Grafana's admin, and its host behind Caddy (`grafana.localhost`); locally anonymous visitors can view, on a server nobody without the password |
| `BIDEAN_IMAGES`, `BIDEAN_VERSION` | compose | Which images to run: the local build (`bidean`, `local`) or a release (`ghcr.io/asier-ortiz`, `0.1.0`) |

**Deploying** to a server is the same `compose.yaml`, with `compose.prod.yaml` on top (Grafana behind
the password only), `BIDEAN_HOST` set to the domain and `BIDEAN_IMAGES`/`BIDEAN_VERSION` pointing at a
release. [docs/deploy.md](docs/deploy.md) has the whole of it: preparing the server
(`infra/server/provision.sh`), the move to each new release on its own and the nightly copy of the
database (`infra/server`, as systemd timers), and what to do when something goes wrong. The services'
memory ceilings are sized for a host with 4 GB.

**Limits.** So that one client cannot take the server from the rest, an address may ask the API for
1,200 requests a minute and the page server for 120 pages (each is rendered anew, the dearest thing
there is to ask for), hold 100 live streams at once, and get the admin password wrong ten times in a
quarter of an hour; past that it is answered `429`. The numbers are far above a visitor's needs (the
page with most cameras asks for some 120 things as it opens, and little after), because many share
an address behind a mobile network or an office; an IPv6 address counts by its
/64, and the server's own network is never counted. A camera's snapshot is downloaded from its
publisher once, however many ask for it, and kept in memory until the camera publishes the next one,
ten minutes at most. None of this stops requests spread over thousands of addresses: that is for a
service in front of the server, which Bidean does not bring.
The limits go by the address Caddy sees. On a network without IPv6, Docker hands every visitor who
comes over IPv6 to Caddy with one internal address, which would go uncounted; compose.prod.yaml
gives the server's network IPv6, so that they keep their own.

**Health and version.** From outside, `/healthz` says the page server is up,
`/api/v1/meta/freshness` says how fresh each feed is, and `/api/v1/meta/health` is the one to point
an uptime monitor at: it answers only if the proxy, the API and the database all work, with `200`
while every feed has been read within its own limit, the live feed's publisher has published
within the hour and no module event is stuck, and with `503` otherwise, saying what is wrong. The
pages warn their visitors of the same stale live feed above their content. The monthly imports from OpenStreetMap count among the feeds, and a
feed never set up (Euskalmet's, without a key) does not make it fail. A module event whose listener
did not finish is delivered again every five minutes, and dropped after an hour, when it is no
longer news. `/actuator/health` stays on the internal network, for the containers' own health
checks. The release that is running is shown in the admin area and by `/actuator/info`, internal
too: each image is told its number as the release builds it, and a local build says `local`. Swagger
UI and the API's description are served in development only; the description is in
`api/openapi.json`.

**Metrics** (`/actuator/prometheus`, internal): besides the JVM, HTTP and Spring Batch ones,
`bidean_feed_age_seconds`, `bidean_feed_stale_after_seconds` (each feed's own limit) and
`bidean_feed_failures` per feed, `bidean_incidents_active`,
`bidean_incidents_changes_total` (opened, updated, cleared), `bidean_live_streams`,
`bidean_push_notifications_total` (sent, gone, failed) and `bidean_requests_refused_total` (by the
limit that turned them away: requests, streams, logins). Grafana's dashboard is provisioned from
`infra/grafana`.

**Releases:** merging into `main` runs semantic-release, which picks the version from the commit
types, tags it, writes `CHANGELOG.md` and publishes a GitHub release; the images are then scanned by
Trivy and pushed to GHCR. Versions start at 0.x from a `v0.0.0` tag on the first commit.

---

## Project Structure

```
api/        The OpenAPI contract: written by a backend test, read by the frontend's client generator
backend/    Spring Boot API (Maven), one package per application module
frontend/   Angular app with server-side rendering, localized into es, eu and en
e2e/        Playwright and axe-core tests of the whole stack
infra/      Caddy, Prometheus, Grafana, the WireMock feeds of the end-to-end stack, and the server's
            scripts and timers (infra/server)
docs/       Data sources, design notes and how the server is run (deploy.md)
```

---

## License

The source code is licensed under the [MIT License](LICENSE). Traffic data belongs to its publishers
(Open Data Euskadi and the Basque Government Traffic Directorate), and the orthophoto and the
satellite picture to theirs (the Basque Government and the Instituto Geográfico Nacional); all are
used under their terms. See [docs/data-sources.md](docs/data-sources.md).
