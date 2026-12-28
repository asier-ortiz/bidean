# Limits, health and metrics

How a running Bidean keeps one visitor from taking the server from the rest, how it reports its own
health, and how it is measured. [deploy.md](deploy.md) has how it is put on a server and kept there.

## Limits

So that one client cannot take the server from the rest, an address may ask the API for 1,200
requests a minute and the page server for 120 pages (each is rendered anew, the dearest thing there
is to ask for), hold 100 live streams at once, and get the admin password wrong ten times in a
quarter of an hour; past that it is answered `429`.

The numbers are far above a visitor's needs (the page with most cameras asks for some 120 things as
it opens, and little after), because many share an address behind a mobile network or an office; an
IPv6 address counts by its /64, and the server's own network is never counted.

A camera's snapshot is downloaded from its publisher once, however many ask for it, and kept in
memory until the camera publishes the next one, ten minutes at most.

None of this stops requests spread over thousands of addresses: that is for a service in front of
the server, which Bidean does not bring.

The limits go by the address Caddy sees. On a network without IPv6, Docker hands every visitor who
comes over IPv6 to Caddy with one internal address, which would go uncounted; `compose.prod.yaml`
gives the server's network IPv6, so that they keep their own.

Each service also has a ceiling on its memory (`mem_limit` in `compose.yaml`), so that one of them
growing, under a burst of requests or by a fault, is restarted on its own instead of taking the
machine and the rest with it. They add up to 5 GB, Prometheus and Grafana included, on a server
of 8.

Nothing reaches the routing engine from outside: it publishes no port and Caddy routes nothing to
it, and only the backend asks it. It runs as a user without privileges on a read-only file system,
with one core of the server's four at most, refuses a request of more than three places
([data-sources.md](data-sources.md)) and writes no request down.

What reaches it through the backend is kept small too. An address may ask for 30 drives in ten
minutes (`/api/v1/trips`), and is answered `429` past that; the server's own network is not counted,
as in the other limits. The engine is asked four questions at once at the most, whoever asks: a fifth
waits half a second for a turn and is answered `503` if none comes, as is any drive while the engine
takes more than two seconds or does not answer. A drive worked out is kept for a day, 20,000 of them
at the most, so that the same two places asked for again do not reach the engine. And a drive is
asked for between two places the backend knows, by their slugs: never between coordinates.

## Health and version

From outside, three addresses say how it is:

- `/healthz` says the page server is up.
- `/api/v1/meta/freshness` says how fresh each feed is.
- `/api/v1/meta/health` is the one to point an uptime monitor at. It answers only if the proxy, the
  API and the database all work, with `200` while every feed has been read within its own limit,
  the live feed's publisher has published within the hour and no module event is stuck, and with
  `503` otherwise, saying what is wrong.

The pages warn their visitors of the same stale live feed above their content, and the alerts send
nothing while it lasts: they tell of what is in force, and a feed that has stopped still lists what
was. The monthly imports from OpenStreetMap count among the feeds, and a feed never set up
(Euskalmet's, without a key) does not make it fail.

A module event whose listener did not finish is delivered again every five minutes, and dropped
after an hour, when it is no longer news.

`/actuator/health` stays on the internal network, for the containers' own health checks. The release
that is running is shown in the admin area and by `/actuator/info`, internal too: each image is told
its number as the release builds it, and a local build says `local`.

Swagger UI and the API's description are served in development only; the description is in
`api/openapi.json`.

## Metrics

`/actuator/prometheus` is internal too. Besides the JVM, HTTP and Spring Batch metrics, it gives:

| Metric | What it says |
|---|---|
| `bidean_feed_age_seconds` | Seconds since each feed was last read successfully |
| `bidean_feed_stale_after_seconds` | Each feed's own limit: the seconds without a successful read after which it counts as stale |
| `bidean_feed_failures` | Each feed's failed reads in a row |
| `bidean_incidents_active` | Incidents active now, in force or announced |
| `bidean_incidents_changes_total` | Incidents opened, updated and cleared by the live feed |
| `bidean_incidents_publication_lag_seconds` | From the start of an accident, a breakdown, an obstacle or a queue to the publication it was first seen in: how late the pages and the alerts hear of it |
| `bidean_live_streams` | Pages connected to the live stream |
| `bidean_push_notifications_total` | Notifications by outcome: sent, gone, failed |
| `bidean_requests_refused_total` | Requests turned away, by the limit that did it: requests, streams, logins, trips |
| `bidean_trips_total` | Drives asked for, by how each went: served by the routing engine, cached, refused to an address over its limit, or unavailable |
| `bidean_trips_engine_seconds` | How long the routing engine takes to work out a drive |

Grafana's dashboard is provisioned from `infra/grafana`.

## Releases

Merging into `main` runs semantic-release, which picks the version from the commit types, tags it,
writes `CHANGELOG.md` and publishes a GitHub release; the images are then scanned by Trivy and
pushed to GHCR. Versions start at 0.x from a `v0.0.0` tag on the first commit.

On a server, a timer looks for a new release every 15 minutes and moves to it on its own
([deploy.md](deploy.md)).
