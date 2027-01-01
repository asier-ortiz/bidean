# Running Bidean on a server

One server runs the whole of `compose.yaml`, Prometheus and Grafana included. It looks for a new
release every 15 minutes and moves to it on its own, copies the database every night, and installs
the operating system's security updates by itself. Day to day there is nothing to do; this page is
for setting a server up, and for the days when something goes wrong.

| What | Where |
| --- | --- |
| Server | Contabo Cloud VPS 4: 4 vCPU (x86), 8 GB, 100 GB, in the EU, Ubuntu 26.04 LTS, with the provider's daily Auto Backup (10 days) |
| Domain and DNS | `bidean.eus` at OVHcloud, with its DNS zone |
| Site | `https://bidean.eus` (`www.` redirects to it) |
| Grafana | `https://grafana.bidean.eus`, through GitHub's login |
| Files | the repository at `/opt/bidean`, checked out at the running release's tag, with its `.env` |
| Database copies | `/var/backups/bidean`, the last seven nights |

## Setting up a server

As root on a fresh server, from a machine whose SSH key is meant to manage it.

1. **Your SSH key**, while passwords still work: `ssh-copy-id root@SERVER`.
2. **The system**: `scp infra/server/provision.sh root@SERVER: && ssh root@SERVER bash provision.sh`.
   It sets the name and time zone, 2 GB of swap, security updates with a reboot at 04:30 when one
   needs it, Docker, a firewall open only to SSH and the web, SSH with keys only, and logs (the
   containers' among them) kept in the journal for two weeks, as the privacy notes say. Open a new
   SSH session before closing the old one.
3. **DNS**, in the domain's zone: `A` (the server's IPv4) and `AAAA` (its IPv6) records for the domain
   itself, `www` and `grafana`. Remove the registrar's own records for those names, if it made any.
4. **The repository**: `git clone https://github.com/asier-ortiz/bidean.git /opt/bidean`. It is
   public, and so are its images on GHCR: the server needs no key and no token to read either.
5. **`.env`**: `cd /opt/bidean && cp .env.example .env && chmod 600 .env`, then set:

   ```
   BIDEAN_HOST=bidean.eus
   BIDEAN_HSTS=max-age=31536000
   GRAFANA_HOST=grafana.bidean.eus
   BIDEAN_PUSH_SUBJECT=https://bidean.eus
   BIDEAN_IMAGES=ghcr.io/asier-ortiz
   BIDEAN_VERSION=0.17.0
   COMPOSE_FILE=compose.yaml:compose.prod.yaml
   COMPOSE_PROFILES=observability
   ```

   and three passwords: `POSTGRES_PASSWORD` (long and random, `openssl rand -hex 24`; nobody types
   it), `BIDEAN_ADMIN_PASSWORD` (for `/admin`) and `GRAFANA_ADMIN_PASSWORD` (for Grafana). The last
   two are for login pages that anybody can reach, under a user name anybody can guess: make them
   long too, and use them nowhere else. Grafana's page can be put behind GitHub's login, and its
   two-step verification, in place of the password: see [Grafana](#grafana). `BIDEAN_VERSION` is the
   release to start with; the updates rewrite it.

   With `COMPOSE_FILE` and `COMPOSE_PROFILES` there, a plain `docker compose` in `/opt/bidean` always
   means the production stack.
6. **Euskalmet's key** (optional, for the weather warnings): copy the private key to
   `/etc/bidean/euskalmet-private-key.pem`, then `chown 10001 /etc/bidean/euskalmet-private-key.pem`
   and `chmod 400` it, and set `BIDEAN_EUSKALMET_PRIVATE_KEY_FILE` to that path and
   `BIDEAN_EUSKALMET_LOGIN_ID` to its fingerprint in `.env`.
7. **The first start**, at the tag of that release:
   `git checkout v0.17.0 && docker compose pull && docker compose up --detach --no-build --wait`.
   Caddy gets the certificates as soon as DNS points at the server. The first hours, the backend
   imports the official history and the roads' courses on its own.
8. **The timers**:

   ```
   cp infra/server/*.service infra/server/*.timer /etc/systemd/system/
   systemctl daemon-reload
   systemctl enable --now bidean-update.timer bidean-backup.timer
   ```

9. **An uptime monitor** (UptimeRobot or similar, every 5 minutes, mail on each change of state),
   two checks:
   - `https://bidean.eus/healthz`, the site: it answers `200` while the proxy and the page server
     are up.
   - `https://bidean.eus/api/v1/meta/health`, the data: it answers `200` only while the API, the
     database and every feed are well, the live feed's publisher included: it fails too when the feed
     answers but has published nothing for an hour. Then the site is up but what it shows may be
     old, and there may be nothing to do but wait for the source.

## Day to day

```
cd /opt/bidean
docker compose ps                         # what runs, and whether it is healthy
docker compose logs --tail 100 backend    # a service's last lines
docker stats --no-stream                  # what each service uses, of its ceiling
systemctl list-timers 'bidean-*'          # when the next update check and copy run
journalctl -u bidean-update -n 20         # what the last update checks did
journalctl -u bidean-backup -n 5          # the last copies
journalctl --since -1h                    # everything the server wrote down in the last hour
```

Logs, the containers' included, are kept in the journal for two weeks and then deleted: the About
page tells visitors so. Keep it that way when adding anything that writes logs.

- **Releases** arrive on their own: `bidean-update` (every 15 minutes) checks out the newest tag and
  pulls its images, and if they are not published yet it stays where it is and tries again later.
  It then starts them and waits for them to be healthy, once more if the first go is not, since a
  service that is late stops compose before it starts those that wait for it. If both fail,
  `journalctl -u bidean-update` says why, and `docker compose up --detach --no-build --wait` starts
  what is left once the slow one is ready. To look now: `systemctl start bidean-update`. While a
  release starts, the pages are down only for the seconds their own server takes; the API, and with
  it the data, for as long as the backend takes, from half a minute to three on a busy evening. The
  pages say the data is not coming and try again on their own.
- **The routing engine's map** is the one in the image `compose.prod.yaml` names, by a tag that
  says its month (`2026.12.3`: December 2026, the workflow's third run). GitHub builds a new image
  on the third of each month (`.github/workflows/router.yml`), and the server moves to it with the
  release that follows a change of that tag. `docker compose images router` says which one runs.
  Its package on GHCR has to be public, like the other two: a server that cannot pull one of a
  release's images stays on the release it runs.
- **The database** runs the official PostGIS image, which `compose.prod.yaml` names by a tag that
  moves: it is built anew every week, with PostgreSQL's latest minor release, and the server takes
  the week's build with whatever release comes next, the database restarting in a second or two.
  `docker compose exec postgis postgres --version` says what runs. Three things go with it:
  - PostGIS's own SQL in the database moves only when asked. `bidean-update` asks after each release
    when it differs from the library. By hand:
    `docker compose exec postgis psql -U bidean -d bidean -c 'SELECT postgis_extensions_upgrade()'`.
  - The notes of a minor release of PostgreSQL sometimes ask for indexes of some kind to be rebuilt,
    as 18.7's did for kinds this database does not have. All of them, which takes seconds:
    `docker compose exec postgis psql -U bidean -d bidean -c 'REINDEX DATABASE bidean'`.
  - The tag is built only while its PostGIS is the current one, and nothing says when that ends: the
    tag stays, with its last build. GitHub looks every week (`.github/workflows/database-image.yml`)
    and fails once the image is a month old. That is the day to move the tag in `compose.prod.yaml`
    to the next PostGIS (`18-3.7-alpine` to `18-3.8-alpine`), and never its first number by itself:
    that one is PostgreSQL's major, which does not start on another's data.
- **Going back** to an earlier release: set `BIDEAN_VERSION` in `.env`, `git checkout` its tag and
  `docker compose up --detach --no-build`. Only if the newer one changed nothing in the database: a
  release's migrations do not undo themselves.
- **The system** updates itself and reboots at 04:30 when an update needs it; the containers come
  back on their own.
- **Docker** is not among the automatic updates, because updating it restarts every container. Once
  a month or so:
  `apt-get update && apt-get install --only-upgrade docker-ce docker-ce-cli containerd.io docker-compose-plugin`.
- **Disk**: `df -h /` and `docker system df`. Old images are removed after each update.

## Copies of the database

`bidean-backup` saves a copy each night at 03:30 in `/var/backups/bidean` and keeps the last seven;
the provider's daily backup of the whole disk carries them off the server. Most of the data can be
imported again from its sources; what cannot is the live incidents recorded since the server
started (from which typical durations come) and the visitors' alert subscriptions.

To put a copy back, with the site stopped meanwhile:

```
cd /opt/bidean
docker compose stop caddy frontend backend
docker compose exec -T postgis dropdb -U bidean bidean
docker compose exec -T postgis createdb -U bidean bidean
docker compose exec -T postgis pg_restore -U bidean -d bidean --no-owner --exit-on-error \
  < /var/backups/bidean/bidean-YYYY-MM-DD.dump
docker compose up --detach --no-build --wait
```

If the whole server is lost: restore the provider's backup from its panel, or set up a new server as
above and put the latest copy back before the first start.

## Grafana

`https://grafana.bidean.eus`, through GitHub's login, set up as below. Until that is done, and again
if it is undone, the way in is the user `admin` and its password. `GRAFANA_ADMIN_PASSWORD` is read
only when Grafana first starts; to change it later:
`docker compose exec grafana grafana cli admin reset-admin-password 'NEW PASSWORD'`.

Grafana has no two-step verification of its own. GitHub's guards it once GitHub's login is the one
way in:

1. **An OAuth app** in GitHub, under Settings > Developer settings > OAuth Apps: the homepage URL is
   Grafana's address (`https://grafana.bidean.eus`) and the authorization callback URL the same with
   `/login/github` after it. Generate a client secret for it.
2. **`.env`**: `GRAFANA_GITHUB_CLIENT_ID` and `GRAFANA_GITHUB_CLIENT_SECRET`, the app's, and
   `GRAFANA_GITHUB_USER`, the one GitHub account that gets in, by its user name as GitHub writes it.
3. **Grafana again**: `docker compose up --detach --no-build grafana`.

The login page then has GitHub's button and nothing else. The account named gets in as the server's
administrator, and Grafana writes it down the first time; any other GitHub account is turned away,
and nothing is kept of it. The password opens nothing, through the form or through the API. Should
GitHub's login not work (a wrong secret, a name mistyped), empty `GRAFANA_GITHUB_CLIENT_ID` and start
Grafana again as in step 3: the password is the way in once more.

## Locked out

Without a working SSH key, the provider's emergency console still opens the server with the root
password: switch VNC on in the provider's panel, log in, add a key to `/root/.ssh/authorized_keys`,
and switch VNC off again.
