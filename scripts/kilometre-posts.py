#!/usr/bin/env python3
"""
Extracts the kilometre posts of the Basque Country's roads from the IGN's transport networks (IGR-RT),
as the CNIG download centre serves them, one ZIP per province (RT_ARABA_ALAVA_gpkg.zip,
RT_BIZKAIA_gpkg.zip, RT_GIPUZKOA_gpkg.zip), into the small CSV the backend reads.

The CNIG refuses scripted downloads, so the ZIPs are downloaded by hand, once a year or so:
https://centrodedescargas.cnig.es/CentroDescargas/redes-transporte (GeoPackage, by province).

    python3 scripts/kilometre-posts.py ~/Downloads backend/src/main/resources/kilometres/ign-kilometre-posts.csv

Only the standard library: GeoPackage is SQLite, and a post's geometry is a GeoPackage point.
"""
import re
import sqlite3
import struct
import sys
import tempfile
import zipfile
from collections import defaultdict
from pathlib import Path

ROAD = re.compile(r'^([A-Z]{1,3})-?(\d{1,4})-?([A-Z]?)$')

# Where the IGN and the Basque traffic feeds name a road differently, the feeds' name: the posts are
# there to place what the feeds publish. The IGN calls the whole Madrid-Irun road A-1; in Gipuzkoa it
# is the N-1 to the feeds, as on its signs (N-I), and the A-1 is only its stretch in Álava.
FEED_NAMES = {('GIPUZKOA', 'A-1'): 'N-1'}

# A post alone, further than this from every other post of its road, is a mistake in the source: on
# the A-1 a "km 85" stands beside its km 325, and the A-625 and the BI-3931 have swapped one post
# where they meet. A road's own posts come one per kilometre.
ALONE_KM = 10


def road_code(name):
    """The road's code as Bidean writes it (N-121-A is the N-121A); None for a street or a district."""
    match = ROAD.match(name.strip().upper().replace(' ', ''))
    return f'{match[1]}-{match[2]}{match[3]}' if match else None


def point(blob):
    """Longitude and latitude of a GeoPackage point: a header with an optional envelope, then WKB."""
    flags = blob[3]
    envelope = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(flags >> 1) & 0x07]
    wkb = blob[8 + envelope:]
    order = '<' if wkb[0] == 1 else '>'
    return struct.unpack(order + 'dd', wkb[5:21])


def posts(gpkg):
    """Every post at a whole kilometre, by road and kilometre: one per carriageway where there are two."""
    found = defaultdict(list)
    with sqlite3.connect(f'file:{gpkg}?mode=ro', uri=True) as db:
        rows = db.execute("SELECT nombre, numero, geom FROM rt_portalpk_p WHERE tipoporpkd = 'PK'")
        for name, number, geom in rows:
            road = road_code(name or '')
            try:
                km = float(number)
            except (TypeError, ValueError):
                continue
            if road and km == int(km) and km >= 0:
                found[(road, int(km))].append(point(geom))
    return found


def strays(kilometres):
    """The kilometres of a road that stand alone, far from a run of at least three of its posts."""
    ordered = sorted(kilometres)
    runs = [[ordered[0]]]
    for km in ordered[1:]:
        if km - runs[-1][-1] > ALONE_KM:
            runs.append([])
        runs[-1].append(km)
    if max(len(run) for run in runs) < 3:
        return []
    return [run[0] for run in runs if len(run) == 1]


def main(source, target):
    archives = sorted(Path(source).expanduser().glob('RT_*_gpkg.zip'))
    if not archives:
        sys.exit(f'No RT_*_gpkg.zip in {source}')
    merged = defaultdict(list)
    names = []
    with tempfile.TemporaryDirectory() as scratch:
        for archive in archives:
            with zipfile.ZipFile(archive) as content:
                content.extract('red_viaria.gpkg', Path(scratch) / archive.stem)
                info = content.getinfo('red_viaria.gpkg')
            names.append(f'{archive.name} ({info.date_time[0]}-{info.date_time[1]:02d})')
            province = archive.stem.removeprefix('RT_').removesuffix('_gpkg')
            for (road, km), points in posts(Path(scratch) / archive.stem / 'red_viaria.gpkg').items():
                merged[(FEED_NAMES.get((province, road), road), km)].extend(points)
    by_road = defaultdict(list)
    for road, km in merged:
        by_road[road].append(km)
    dropped = sorted((road, km) for road, kilometres in by_road.items() for km in strays(kilometres))
    for key in dropped:
        del merged[key]
    with open(target, 'w', encoding='utf-8') as out:
        out.write("# Kilometre posts of the Basque Country's roads, from the IGN's transport networks (IGR-RT),\n")
        out.write('# posts supplied by the DGT. © Instituto Geográfico Nacional, CC BY 4.0, https://www.ign.es\n')
        out.write(f"# From {', '.join(names)}. Regenerate with `make kilometre-posts`.\n")
        out.write('road,km,longitude,latitude\n')
        for (road, km), points in sorted(merged.items()):
            # Both carriageways' posts: the middle of the road.
            lon = sum(p[0] for p in points) / len(points)
            lat = sum(p[1] for p in points) / len(points)
            out.write(f'{road},{km},{lon:.6f},{lat:.6f}\n')
    print(f'{len(merged)} kilometre posts on {len({road for road, _ in merged})} roads from {len(archives)} files')
    if dropped:
        print('Left out, alone on their road: ' + ', '.join(f'{road} km {km}' for road, km in dropped))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
