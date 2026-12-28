# syntax=docker/dockerfile:1

# The routing engine: OSRM with its map inside, so that a server only pulls the image and starts it.
# It says which roads a drive between two places goes along, for whoever does not know the codes of
# the roads to follow. Only the backend talks to it; nothing of it is published.

# The map: OpenStreetMap as Geofabrik extracts it every day (ODbL, © OpenStreetMap contributors).
FROM debian:13-slim AS map
RUN apt-get update \
    && apt-get install --yes --no-install-recommends ca-certificates curl osmium-tool \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /map
# Which map. `around`, what a release carries: the Basque Country with some 50 km of its neighbours,
# cut out of Spain, because a drive between two of its towns may leave it (the A-1 crosses Navarre,
# the A-2124 crosses Treviño). `pais-vasco`, Geofabrik's own extract of it: twenty times less to
# fetch, enough to try the engine on a laptop.
ARG EXTRACT=around
# The month the map is of. The build fetches a map anew when this changes, and otherwise keeps the
# one in its cache: the workflow passes the current month.
ARG MAP_MONTH=any
# Cutting Spain takes some 4.3 GB of memory at its peak (every way kept whole across the edge of the
# cut): it is for a build machine, never for the server.
RUN fetch() { curl --fail --location --silent --show-error --retry 5 --retry-delay 15 --output "$2" "$1"; } \
    && echo "Map of ${MAP_MONTH}: ${EXTRACT}" \
    && if [ "$EXTRACT" = "pais-vasco" ]; then \
         fetch https://download.geofabrik.de/europe/spain/pais-vasco-latest.osm.pbf fetched.osm.pbf; \
       else \
         fetch https://download.geofabrik.de/europe/spain-latest.osm.pbf fetched.osm.pbf; \
       fi \
    # The day the map is of, as Geofabrik stamps each file: the engine says it with every answer.
    # Read from the file as fetched, since a cut of it does not keep the stamp.
    && osmium fileinfo --get=header.option.osmosis_replication_timestamp fetched.osm.pbf > map.date \
    && test -s map.date && echo "As of $(cat map.date)" \
    && if [ "$EXTRACT" = "pais-vasco" ]; then \
         mv fetched.osm.pbf map.osm.pbf; \
       else \
         osmium extract --bbox=-4.2,41.9,-1.0,43.6 --strategy=complete_ways --output=map.osm.pbf fetched.osm.pbf \
         && rm fetched.osm.pbf; \
       fi

# The roads prepared for routing: by car, with what a driver may ask to keep off (tolls).
FROM ghcr.io/project-osrm/osrm-backend:v26.11.0-debian AS routes
COPY --from=map /map/ /data/
RUN osrm-extract --profile /opt/car.lua --data_version "$(cat /data/map.date)" /data/map.osm.pbf \
    && osrm-partition /data/map.osrm \
    && osrm-customize /data/map.osrm \
    && rm /data/map.osm.pbf \
    # For any user to read: the engine writes one of its files, the index of where the roads are, for
    # its owner alone, and it runs here as a user who is not root.
    && chmod 644 /data/*

# Runtime: the engine, the prepared roads and a user without privileges.
FROM ghcr.io/project-osrm/osrm-backend:v26.11.0-debian
# The operating system's security fixes as of the build, as in the other two images: the workflow
# refuses an image with fixable HIGH or CRITICAL vulnerabilities.
RUN apt-get update \
    && apt-get upgrade --yes --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system bidean && useradd --system --gid bidean --uid 10001 bidean
COPY --from=routes /data/ /data/
USER bidean
EXPOSE 5000
# Ready when it finds the road nearest to a point in Vitoria-Gasteiz.
HEALTHCHECK --interval=15s --timeout=5s --start-period=1m --start-interval=5s --retries=5 \
    CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/5000 && printf 'GET /nearest/v1/driving/-2.6727,42.8467 HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q '\"Ok\"' <&3"]
# No request takes more than three places, whatever it asks for (a drive has two; the engine refuses
# to start with a ceiling under three), nor more than two ways of making it. Two threads: it answers
# hundreds of drives a second on one.
CMD ["osrm-routed", "/data/map.osrm", "--algorithm", "mld", "--threads", "2", \
     "--max-viaroute-size", "3", "--max-table-size", "3", "--max-matching-size", "3", "--max-trip-size", "3", \
     "--max-alternatives", "2"]
