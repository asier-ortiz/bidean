# Bidean

[![Backend](https://github.com/asier-ortiz/bidean/actions/workflows/backend.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/backend.yml)
[![Frontend](https://github.com/asier-ortiz/bidean/actions/workflows/frontend.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/frontend.yml)
[![End-to-end](https://github.com/asier-ortiz/bidean/actions/workflows/e2e.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/e2e.yml)
[![Release](https://github.com/asier-ortiz/bidean/actions/workflows/release.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/release.yml)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-yellow.svg)](https://conventionalcommits.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**Basque roads right now, from official data.** *Bidean* means "on the way" in Basque.

Live at **[bidean.eus](https://bidean.eus)**, in [Spanish](https://bidean.eus/es),
[Basque](https://bidean.eus/eu) and [English](https://bidean.eus/en).

<p align="center">
  <a href="https://bidean.eus">
    <img src="frontend/public/og-image.png" alt="Bidean. Basque roads, right now." width="600">
  </a>
</p>

---

## About the Project

A mobile-first web app that answers one question in two seconds: *how is my road right now?*

It takes the open data published about the Basque Country's roads and turns it into a page for every
road, town and province, a live map and optional alerts. No accounts, no cookies, no analytics and no
ads.

- **A page per road**, more than 600 of them: the road drawn along its real course, what is on it now
  laid along a strip of its kilometres, its cameras, and where and when things usually happen on it.
- **A page per town and per province**: the incidents within its limits, the works announced, its
  roads and its cameras, on a map with the limit drawn. There are 252 towns and the three provinces.
- **A live map** of the whole Basque Country, with a road search that understands `ap68`, `n 1` or
  `N-I`, and an aerial view to put under it.
- **Live**: pages update by themselves when the traffic feed changes, and a notice appears when
  something happens on a road you follow.
- **Your roads**: follow a road with one tap, both ways or towards one of its ends ("Hacia Bilbao"),
  the whole of it or the stretch you drive, and the home page shows at a glance what is on it. They
  stay in your browser.
- **Your trip**: say from where to where you drive, among the cities, towns, villages and hamlets
  of the Basque Country, the districts of them, and its airports, hospitals, campuses and industrial
  estates, and see which roads the drive takes, each with the kilometres driven on it
  and the way. One button follows them all, each along its stretch: for whoever drives every day
  between two towns and does not know the codes of the roads in between. Bidean works the drive out
  itself, on OpenStreetMap's roads, and is told the two places and nothing else.
- **Alerts** (optional): a Web Push notification of an accident, a breakdown or a closed road on a
  road you follow, in the way you follow it and only on the days and hours you choose: what is
  already there as your hours open, what happens while they last, and when it clears. The way back
  can have hours of its own, in which a road followed towards Bilbao is watched away from it. They
  are offered as a road is followed and from its page, and the first one comes at once, to show
  that they reach the device.
- **Mountain passes**: in winter, what each of the 84 passes allows cars, lorries and articulated
  lorries.
- **Weather warnings**: Euskalmet's official warnings for snow, frost, rain and wind, for today and
  the two days after.
- **History**: where and when incidents happen since 2021, on a calendar, a weekday by hour heatmap
  and a hexagon map, and on each road's page by kilometre.
- **Installable** as an app (PWA), in Spanish, Basque and English.
- **Without a mouse**: the site's [accessibility page](https://bidean.eus/es/accesibilidad) says what
  works with a keyboard, a screen reader or a magnified page, and what does not yet.

---

## How It Works

```mermaid
flowchart LR
    subgraph sources["Public sources"]
        direction TB
        datex["DATEX II live feed<br/>Basque Traffic Directorate"]
        ode["Open Data Euskadi<br/>history, cameras, passes"]
        euskalmet["Euskalmet<br/>weather warnings"]
        osm["OpenStreetMap<br/>road courses, town limits"]
    end

    subgraph server["One server, Docker Compose"]
        direction TB
        api["Spring Boot API<br/>Spring Modulith"]
        db[("PostgreSQL<br/>PostGIS")]
        web["Angular<br/>rendered on the server"]
        caddy["Caddy<br/>HTTPS"]
        obs["Prometheus<br/>Grafana"]
    end

    browser["Browser or<br/>installed app"]
    push["The browser's<br/>push service"]

    datex -- "every 10 min" --> api
    ode --> api
    euskalmet --> api
    osm -- "monthly" --> api
    api <--> db
    api -- "data" --> web
    web -- "pages" --> caddy
    api -- "API, live events" --> caddy
    caddy --> browser
    api -- "Web Push" --> push
    push --> browser
    api -. "metrics" .-> obs
```

One Spring Boot application reads the public sources and keeps what it learns in PostGIS, Angular
renders the pages on the server, and Caddy is the only door to the outside. It all runs on one small
server, from one `compose.yaml`.

### Two feeds, one picture

Neither public feed is enough on its own. The Basque Traffic Directorate's **DATEX II feed** lists
what is active now and nothing else: what has ended simply stops being listed. **Open Data Euskadi's
traffic API** holds the history since 2021 (some 110,000 road incidents), the cameras and the
mountain passes, but no end times.

The live feed publishes every ten minutes, at the same seconds past them. Bidean asks for each
publication as it is due, so that an accident reaches the pages and the alerts within the minute of
being published, and reconciles it with the incidents it already knows: a new situation opens an
incident, an edited one updates it, and one missing from two publications in a row is cleared. That
is how it knows when each one ended, which neither feed says.

The feeds spell the same thing in several ways (`N-I` and `N-1`, `A8` and `A-8`, `Obras`, `Obra` and
`OBRA`), repeat ids across publishers and place one camera near Paris. One module, `feeds`, is the
only one that talks to them, and what leaves it is already normalised.
[docs/data-sources.md](docs/data-sources.md) has what each source holds and every quirk found.

### Putting everything in its place

- **Where a kilometre is.** About two in five live records come with a road and a kilometre but no
  coordinates. An index of kilometre points places them on the map: the official posts of the IGN's
  transport networks first, then where the live feed itself puts a kilometre, then the median
  position of the history's incidents there.
- **Which way.** The feed names where the affected traffic is heading (`BILBAO`, `Irun`, `AMBOS`),
  not a direction along the road. Bidean finds that destination along the road, so that whoever
  follows a road towards Bilbao is not told of works on the other carriageway.
- **Which town.** The feeds name a municipality for a third of the incidents and for no camera, so it
  is worked out from where each thing is, with the municipal limits from OpenStreetMap.
- **Along the road.** OpenStreetMap's ways are merged into one course per road, which draws the road
  as it really runs and lays an incident's stretch along it instead of straight between its ends.

The geometry is shared out between the database and the application. PostGIS stores and indexes it,
reprojects the cameras that are published in UTM (ETRS89, zone 30N), bins the history into hexagons
and answers what lies within a map's bounds. JTS, in Java, merges and simplifies the ways into
courses, measures along them, and tells which town a point is in with prepared geometries behind an
R-tree. Under the map, the aerial view comes from two public tile services (OGC WMTS): the Basque
Government's orthophoto, from geoEuskadi, and the Instituto Geográfico Nacional's satellite picture.

### Live pages and alerts, with no accounts

Every change to an incident (opened, updated, cleared) is published as an event inside the
application, and two modules listen. `live` relays it to the pages people have open, as server-sent
events, so an accident shows within seconds of the reading that found it.

`alerts` does not wait for an incident to begin. After every publication of the feed, and every
minute besides, it asks what is in force on the roads of the browsers whose hours are open, in the
way each follows them, and sends a Web Push notification of what a browser has not heard of. Hours
that open at seven are told of the accident of ten to seven, which nothing would have told them of
when it happened. A notification names the town, the kilometre, the way and the hour ("Zarautz,
km 30 · sentido Bilbao · desde las 07:12") and opens the road's page on that incident, with its
nearest camera. One more is sent if the road comes to be closed, and another when it clears, within
those hours only. While the live feed is silent the alerts are too: what a feed that has stopped
still lists is not passed on as news.

Events are kept in the database until their listener has finished (Spring Modulith's event
publication registry). One that failed is delivered again every five minutes, and dropped after an
hour, when it is no longer news.

Nobody signs up. The roads someone follows stay in their browser, and a subscription to alerts is a
push endpoint, its keys, the roads and the hours, managed with a token only that browser holds. The
encryption and the VAPID signature of the Web Push protocol are written with the JDK's own
cryptography, without a library.

### A modular monolith

One application to deploy, fourteen modules inside. Spring Modulith checks their boundaries: a test
fails the build when a module reaches into another's internals, or when two depend on each other in a
cycle.

| Module | What it does |
|---|---|
| `feeds` | The only module that talks to the outside sources, and an anti-corruption layer: what leaves it has canonical road codes, kilometres and incident types. It also records when each feed last answered |
| `incidents` | What is happening now: reconciles each live publication with the incidents already known, tells which way along the road each one affects, and publishes every change as an event |
| `history` | Every road incident published since 2021, imported by a restartable Spring Batch job: where and when things happen, and where each kilometre point is |
| `roads` | The catalogue of roads that have a page, built from the incidents and cameras seen on each |
| `courses` | The course of each road, from OpenStreetMap, imported once a month |
| `towns` | The municipalities and the ground each covers, from OpenStreetMap: which town something lies in, and which roads run through it |
| `cameras` | The traffic cameras of every Basque publisher, with their latest snapshot served through the API, as several publishers still use plain http, which an https page cannot embed |
| `passes` | The state of the mountain passes, from the Traffic Directorate's winter bulletin |
| `weather` | Euskalmet's official warnings that matter on the road |
| `live` | Relays incident changes to the open pages as server-sent events |
| `trips` | Which roads a drive between two places goes along, asked of Bidean's own routing engine and told by the roads that have a page, with the kilometres driven on each |
| `alerts` | Anonymous Web Push subscriptions, and who is told of what |
| `admin` | Behind a login: the state of each feed, the imports, the live streams and alerts, and the events still waiting for a listener |
| `shared` | A small shared kernel of value objects: road codes, kilometre points, directions |

### Pages drawn on the server

Angular renders every page on the server, so a road's page arrives with its data in it, can be found
by a search engine and shows a picture when its link is shared. In the browser it starts from that
same data and asks for none of it again. Each language has its own addresses
(`/es/carretera/ap-68`, `/eu/errepidea/ap-68`, `/en/road/ap-68`), and a sitemap lists the more than
2,600 pages. If the API is down the pages still come: they say the data is not arriving and try
again.

### Saying what it does not know

Official data has gaps, and the site says where they are instead of filling them in.

- **No speeds.** No public feed says how fast the traffic moves, so Bidean does not pretend to. Under
  a map, a plain link opens Google Maps over the same ground with its traffic layer on, and nothing
  is loaded from Google until it is followed.
- **Durations.** What can be measured is when the publisher withdrew an incident, which is not always
  when the road cleared. So the site gives a median, only with enough cases. It words it as a driver
  would ask, how long incidents usually last, and says what is measured where it is asked for: in
  the title of a card's line, and from a button beside the heading on a road's page.
- **A silent feed.** When the live feed stops publishing, every page warns above its content that
  recent incidents may be missing, and the health endpoint answers `503`.
- **Holes in the history.** The weeks in which nothing was published are shown as gaps, not as quiet
  weeks.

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

---

## Quality and Delivery

- **Backend**: more than 350 tests behind `./mvnw verify`. The integration tests run against a real
  PostGIS, in Testcontainers, and against samples recorded from the real feeds. One test checks the
  modules' boundaries, and another that `api/openapi.json`, the contract the web client is generated
  from, is up to date.
- **Frontend**: lint, formatting, more than 350 unit tests (Vitest) and a build of the three
  languages with server-side rendering. It fails if the API client is not the one generated from the
  contract, or if a text is missing in a language.
- **End to end**: both images are built and the whole stack is started with WireMock in place of the
  feeds. Playwright then drives it as a desktop browser and as a phone, with more than 130 checks:
  among them an accident that appears on an open page and goes when it clears, axe-core against
  WCAG 2.1 AA on every kind of page, and the keyboard's way through them. GitHub runs them in
  Chromium; on a Mac, `make e2e-safari` runs them in WebKit, Safari's engine, as a Mac and as an
  iPhone. See [docs/accessibility.md](docs/accessibility.md).
- **Security**: CodeQL, Dependabot's weekly updates, and Trivy on both images. An image is not
  published while it has a HIGH or CRITICAL vulnerability that has a fix. To report one in Bidean
  itself, see [SECURITY.md](SECURITY.md).
- **Releases**: merging into `main` runs semantic-release, which picks the version from the commit
  types ([Conventional Commits](https://conventionalcommits.org)), tags it, writes
  [CHANGELOG.md](CHANGELOG.md) and publishes a GitHub release. Versions start at 0.x, from a
  `v0.0.0` tag on the first commit. The images go to GHCR with an SBOM and provenance, and the server
  looks for a new release every 15 minutes and moves to it on its own.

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
make e2e-safari        # the same tests in WebKit, Safari's engine (on a Mac)
make down
```

Caddy is the only service with published ports: it serves the pages and `/api`, and never
`/actuator`, whose health and metrics stay on the internal network, as does the routing engine.
`make up` builds the engine's image with the Basque Country's own map, a 70 MB download the first
time.

| Variable | Used by | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | postgis, backend | Database password (required) |
| `BIDEAN_HOST` | caddy, frontend | Public host name; `localhost` by default. With a real domain, Caddy obtains its certificate |
| `BIDEAN_HSTS` | caddy | `Strict-Transport-Security` value: `max-age=0` locally, `max-age=31536000` on a real domain |
| `BIDEAN_ADMIN_PASSWORD` | backend | Opens `/admin` (user `admin`); unset, nobody can log in |
| `BIDEAN_PUSH_PUBLIC_KEY`, `BIDEAN_PUSH_PRIVATE_KEY` | backend | VAPID keys; unset, a pair is generated and kept in the database |
| `BIDEAN_REQUESTS_PER_MINUTE`, `BIDEAN_PAGES_PER_MINUTE` | backend, frontend | What one address may ask in a minute, of the API (1,200) and of pages (120), before it is answered `429` |
| `BIDEAN_PUSH_SUBJECT` | backend | Who push services may contact about the server: the repository by default, the site on a server |
| `BIDEAN_EUSKALMET_LOGIN_ID`, `BIDEAN_EUSKALMET_PRIVATE_KEY_FILE` | backend | The key Euskalmet's API asks for; unset, the pages say nothing of the weather |
| `GRAFANA_ADMIN_PASSWORD`, `GRAFANA_HOST` | grafana, caddy | Grafana's admin, and its host behind Caddy (`grafana.localhost`); locally anonymous visitors can view, on a server nobody without the password |
| `GRAFANA_GITHUB_CLIENT_ID`, `GRAFANA_GITHUB_CLIENT_SECRET`, `GRAFANA_GITHUB_USER` | grafana | On a server, optional: Grafana opens to one GitHub account through GitHub's login, and so behind its two-step verification, and no longer to the password ([docs/deploy.md](docs/deploy.md)) |
| `BIDEAN_IMAGES`, `BIDEAN_VERSION` | compose | Which images to run: the local build (`bidean`, `local`) or a release (`ghcr.io/asier-ortiz`, `0.1.0`) |
| `BIDEAN_POSTGIS_IMAGE` | postgis, the backend's tests | The database's image, where the default will not do: it is the build an Apple Silicon Mac needs, and for amd64 it is stale. A server runs the official one (`compose.prod.yaml`), and so do the tests on GitHub |

### On a server

Deploying is the same `compose.yaml`, with `compose.prod.yaml` on top (Grafana behind the password
only), `BIDEAN_HOST` set to the domain and `BIDEAN_IMAGES`/`BIDEAN_VERSION` pointing at a release.
[docs/deploy.md](docs/deploy.md) has the whole of it: preparing the server
(`infra/server/provision.sh`), the move to each new release on its own and the nightly copy of the
database (`infra/server`, as systemd timers), and what to do when something goes wrong.

What keeps it standing there, in short:

- **Limits**: one address may ask the API for 1,200 requests a minute and the page server for 120
  pages, and hold 100 live streams at once; past that it is answered `429`. Each service has a
  ceiling on its memory: 5 GB between them all, on a server of 8.
- **Health**: `/api/v1/meta/health` is the one to point an uptime monitor at. It answers `200` while
  every feed is fresh and no event is stuck, and `503` otherwise, saying what is wrong.
- **Metrics**: Prometheus and a Grafana dashboard that comes provisioned: how old each feed is, the
  incidents active, the pages open, the notifications sent, the drives asked for, how long the
  routing engine takes and the requests refused.

[docs/operations.md](docs/operations.md) says how each of them works, and why.

---

## Project Structure

```
api/        The OpenAPI contract: written and checked by a backend test, read by the frontend's
            client generator
backend/    Spring Boot API (Maven), one package per application module
frontend/   Angular app with server-side rendering, localized into es, eu and en
router/     The image of the routing engine: OSRM with OpenStreetMap's roads of the Basque Country
            and around, prepared for it. In the stack, where the backend alone asks it
e2e/        Playwright and axe-core tests of the whole stack
infra/      Caddy, Prometheus, Grafana, the WireMock feeds of the end-to-end stack, and the server's
            scripts and timers (infra/server)
docs/       The data sources and their quirks (data-sources.md), accessibility (accessibility.md),
            running it on a server (deploy.md) and its limits, health and metrics (operations.md)
```

---

## License

The source code is licensed under the [MIT License](LICENSE). Traffic data belongs to its publishers
(Open Data Euskadi and the Basque Government Traffic Directorate), and the orthophoto and the
satellite picture to theirs (the Basque Government and the Instituto Geográfico Nacional); all are
used under their terms. Some of that data comes with the code, and it keeps its source's terms, not
the code's licence: what is taken from OpenStreetMap (© OpenStreetMap contributors,
[ODbL](https://www.openstreetmap.org/copyright)), the kilometre posts of the Instituto Geográfico
Nacional (CC BY 4.0), the names of the mountain passes and the samples of the feeds that the tests
read. See [docs/data-sources.md](docs/data-sources.md).
