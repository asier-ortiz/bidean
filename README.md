# Bidean

[![Backend](https://github.com/asier-ortiz/bidean/actions/workflows/backend.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/backend.yml)
[![Frontend](https://github.com/asier-ortiz/bidean/actions/workflows/frontend.yml/badge.svg)](https://github.com/asier-ortiz/bidean/actions/workflows/frontend.yml)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-yellow.svg)](https://conventionalcommits.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Basque roads right now, from official data. *Bidean* means "on the way" in Basque.

> **Status:** work in progress. The project is being built in phases; this README grows with it.

---

## About the Project

A mobile-first web app that answers one question in two seconds: *how is my road right now?*

- **A page per road** (`/es/carretera/ap-68`, `/eu/errepidea/ap-68`, `/en/road/ap-68`): live incidents
  on a strip of its kilometres, the road's cameras, and (coming) its black spots, critical hours and
  how long each kind of incident usually lasts.
- **A live map** of the whole Basque Country, and a road search that understands `ap68`, `n 1` or `N-I`.
- **Live**: pages update by themselves when the traffic feed changes (server-sent events), and a notice
  appears when something happens on one of your trips.
- **My trips** (`/es/trayectos`): save the stretches you drive often and see at a glance what is on
  them. They stay in your browser, no accounts; share one by link or QR code.
- **Alerts** (optional): turn them on for a trip and Bidean sends a Web Push notification when an
  accident, breakdown or closure appears on it, only on the days and hours you choose, and again when
  it clears. No account: the subscription is anonymous and managed with a token only your browser
  holds. The encryption and VAPID signing of the protocol are implemented with the JDK alone.
- **Installable** as an app (PWA), with an admin area behind Spring Security for imports and health.
- **History** (`/es/datos`): where and when incidents happen since 2021, on a calendar, a weekday by
  hour heatmap and a hexagon map, and on each road's page by kilometre, with how long incidents
  usually last. The 110,000 incidents are imported with Spring Batch, and also teach the app where
  each kilometre point is, to place what the live feed publishes without coordinates.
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
Material 3, MapLibre GL with OpenFreeMap tiles, ECharts, `@angular/localize`, an API client generated
from the OpenAPI contract (ng-openapi-gen), Vitest.

**Tooling:** Docker, GitHub Actions, Conventional Commits.

---

## Getting Started

Requirements: JDK 25, Node.js 24 and Docker (running).

```bash
make backend    # API on http://localhost:8081 — starts a PostGIS container on its own
                # (see backend/.env.example for the admin password and VAPID keys)
make frontend   # web app on http://localhost:4200 (in another terminal; it proxies /api to the API)
make test       # every test suite (integration tests use Testcontainers)
make            # list all tasks
```

---

## Project Structure

```
api/        The OpenAPI contract: written by a backend test, read by the frontend's client generator
backend/    Spring Boot API (Maven), one package per application module
frontend/   Angular app with server-side rendering, localized into es, eu and en
docs/       Data sources and design notes
```

---

## License

The source code is licensed under the [MIT License](LICENSE). Traffic data belongs to its publishers
(Open Data Euskadi and the Basque Government Traffic Directorate) and is used under their terms; see
[docs/data-sources.md](docs/data-sources.md).
