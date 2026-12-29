# Data sources

Bidean combines two public feeds. Neither is enough on its own: one knows what is active **now** and
when it ends, the other knows the **history**, the cameras and the mountain passes. Everything below
was observed on the live feeds on 12–13 December 2026; the samples used by the tests are in
`backend/src/test/resources/fixtures/`.

## 1. Live state: DATEX II feed of the Basque Traffic Directorate

| | |
|---|---|
| URL | `https://nap.dgt.es/datex2/dt-gv/SituationPublication/all/content.xml` |
| Publisher | Dirección de Tráfico del Gobierno Vasco (DT-GV), through the DGT National Access Point |
| Format | DATEX II v1.0, one `SituationPublication` with every **active** situation (~590 KB) |
| Refresh | `publicationTime` advances every 10 minutes (00:38:38 → 00:48:38), by day and by night; the CDN caches 33 s. On 21 Dec 2026, the day the DGT announced a cyberattack, the feed kept answering with the publication of 13:48 for hours: Bidean counts it as stale once `publicationTime` has not advanced for an hour |
| Licence | The NAP page says *Creative Commons Attribution* in one place and *no licence* in another. We attribute the publisher in the footer and on the about page. |

**Content of one snapshot** (13 Dec 2026, 00:48 CET): 111 situations with 116 records: 82
`MaintenanceWorks` (roadworks), 29 `ConstructionWorks`, 3 `Activities` (athletics, motor sport), 1
`Accident` and 1 `VehicleObstruction` (broken-down vehicle). Works dominate; accidents are few at any
given moment.

**Every record has**:

- a stable situation id (`GUID_823563`) with a version number and version time, so updates can be told apart from new situations;
- `situationRecordCreationTime` and `overallStartTime`; planned works also carry `overallEndTime` (85 of 116);
- a reference point: `roadNumber` (`AP-68`), `referencePointIdentifier` (`AP-68-30`), `referencePointDistance` **in metres** (`30000.0` is km 30) and a named direction (`BILBAO`).

**The weather, and what it is not.** Weather records (`WeatherRelatedRoadConditions`,
`PoorEnvironmentConditions`) carry no more than the condition's code (`snowOnTheRoad`, `icyPatches`,
`denseFog`…), the impact on traffic, the place and the time: no free text, no temperature, no chain
requirement. The web names every code. `NonWeatherRelatedRoadConditions` are fuel, oil, mud or gravel
on the road: Bidean files them as obstructions, as the history files its spills under "Seguridad
vial", not as the weather (on 17 Dec 2026 petrol on the GI-20 at Donostia, with long delays).

**Junctions go by a name of their own where a road's code goes.** Works on the slip roads of a
junction are filed under the road, the kilometre the junction is at and, at times, which slip road or
the junction's name: `GI-20-5`, `N-634-63`, `AP-8-121-E`, `GI-636-10-E`, `GI-20-10-3-1`, `N-I-434`,
`GI-20-7-Enlace Loiola,` and `RAMAL AP8 121 E` were all in the publication of 18 Dec 2026, on 8 of
its 120 situations, with the province `Desconocida`, no coordinates and no municipality. Their
distances are at times the junction's kilometre (`63000.0` on the `N-634-63`) and at times metres
along the slip road (`0.0` to `180.0` on the `GI-20-10-3-1`). Bidean reads the road and the
kilometre from the name, places the works at that kilometre and says they are on the junction
(`junction` in the API, "enlace del km 10" on the web): a slip road closed by works leaves the road
open, so it neither counts as a closed road nor sends an alert. Until 18 Dec 2026 they were incidents
on no road: on no road's page, off the map and in no town.

**Coordinates** come as a TPEG point or a from/to segment on 66 of 116 records. The other 50 only
carry ALERT-C location codes (Spanish location table 17, v2.1), which Bidean does not resolve: those
are placed on the road's kilometre strip and, once the history is loaded, on the map through the
kilometre-point index (see below).

**Lifecycle: the feed only lists what is active, so a situation that disappears has ended.** Of the
32 accidents, breakdowns, spills and landslides the Basque Government recorded on 12 December (REST
history, below), 31 were absent from the publication at 01:25 the following night; the only one left
had started at 23:46. Between publications a situation keeps its id and its version grows with every
edit (one accident was first seen at version 3). At night the feed can go a whole hour without a
change.

**Planned works and events are announced days ahead** with `validityStatus` `active` and a start time
in the future (a cycling race on 26 December was listed on the 13th). The API leaves them out of the
live view unless asked for, and marks them as `upcoming`.

**Direction of travel: the named destination, not the relative direction.** Every record names a
destination (`directionNamed`), typed freely: `BILBAO`, `Bilbao` and `BILBO`; `IRÚN`, `Irun` and
`IRUN`; `EIBAR (POR MALTZAGA)`; `AMBOS` for both ways (48 of the 133 records in a snapshot of 14 Dec
2026); `ASCENDENTE-DONOSTIA`; or nothing. Its `directionRelative` (`positive`, `negative`, `both`)
looks more useful but only repeats the order in which the two kilometre points were typed (primary
before secondary: `positive`; the other way round: `negative`; the same: `both`), and that order
contradicts the destination often: N-1 km 434 to 435 is published `positive` towards `MADRID` and
km 452 to 453 `positive` towards `IRÚN`, although Madrid and Irun lie at opposite ends. Bidean reads
the destination instead and places it: the municipalities of the history (the median position of
their incidents), the junctions the cameras are named after (Kukularra, Asua, Altube…), and the
cities beyond the Basque Country that signs point to (Madrid, Zaragoza, Santander…). A destination by
the road lies at the kilometre the road passes closest to it; one far off lies beyond the road's
nearer end. Comparing that with the incident's own kilometres gives *increasing* or *decreasing*
kilometre points. A destination that cannot be placed (`ENLACE`, `BY-PASS`, `MUGA NAVARRA`, a
district such as Martutene), or one at the incident itself, leaves the direction unknown, which
concerns both ways: on 14 Dec 2026, 52 of 134 live incidents had one direction, 48 both and 34
an unknown one.

**The DATEX feed covers more than the REST API**: a broken-down vehicle and an accident on the BI-30
(the Provincial Council of Bizkaia's network) appear in DATEX and not in the REST history.

## 2. History and reference data: Open Data Euskadi traffic API

| | |
|---|---|
| Base URL | `https://api.euskadi.eus/traffic/v1.0` |
| Publisher | Open Data Euskadi (Basque Government) |
| Licence | Open Data Euskadi publishes under CC BY 4.0 where possible: reuse with attribution |

| Endpoint | What it returns |
|---|---|
| `/incidences?_page=n` | Every incident since 1 Jan 2020, newest id first: 392,663 items, **20 per page, fixed** (`_pageSize` is ignored) |
| `/incidences/byDate/{y}/{m}/{d}` | Incidents active on that day; one spanning several days appears on each of them |
| `/cameras` | 489 traffic cameras |
| `/sources` | The 7 publishers, with Spanish and Basque names |
| `/meters` | 12,639 traffic measurement points (GeoJSON) |

**Publishers** (`sourceId`): 1 Basque Government, 2 Provincial Council of Bizkaia, 3 of Álava, 4 of
Gipuzkoa, 5 Bilbao, 6 Vitoria-Gasteiz, 7 Donostia. In a two-day sample (497 incidents) only 1, 5, 6
and 7 published incidents; 1, 2, 5, 6 and 7 publish cameras.

**`startDate` is local time without an offset** (`2026-12-12T23:46:31` is 23:46:31 CET): the same
event appears in the DATEX feed as `2026-12-12T23:46:31.000+01:00`.

### Road incidents (source 1)

Types: `Obras`, `Seguridad vial` (breakdowns), `Accidente`, `Otras incidencias`, `Meteorológica`
(1,204 since 2021, filed as the weather: cause `Agua`, `Nieve / Hielo`, `Niebla` or `Viento`),
`Vialidad invernal tramos` and `Puertos de montaña`. Levels: `Blanco`, `Amarillo`, `Rojo`, `Negro`.
Kilometre points (`pkStart`, `pkEnd`) are in km. **There is no end date**: the history says when
an incident started, never when it was cleared.

### What the history holds (imported 13 Dec 2026)

The backfill read every day from 1 May 2021 to 13 Dec 2026: **467,244 records**, of which 356,595
were filtered out (city publishers, the mountain pass and winter section bulletins, and the same
incident listed again on each day it was active) and **110,668 road incidents** were kept, on 591
roads: 40,463 roadworks, 24,930 breakdowns, 17,514 accidents, 15,084 obstructions and 12,677 others.
No record had to be skipped as unreadable.

**The publication has gaps.** Before May 2021 there is almost nothing from the Traffic Directorate.
After that, weeks without a single incident are gaps in the publication, not quiet weeks:

| From | To | Days |
|---|---|---|
| 11 Oct 2023 | 23 Oct 2023 | 13 |
| 4 Jun 2024 | 20 Jun 2024 | 17 |
| 12 Dec 2024 | 27 Aug 2025 | 259 |

The API serves them (`/api/v1/history/coverage`) and every page that shows history says so.

**Some roads are not in it.** The AP-8, the GI-20, the BI-30, the A-15 and the A-1 of Álava appear
live in the DATEX feed and hardly or not at all in the Traffic Directorate's history: the AP-8 has
184 incidents since 2021 (8 in the last year) and 23 in force on 17 Dec 2026. Shown as the road's
history, those few would be false. Bidean tells such a road by comparing the two over the same days:
the live feed has published at least five incidents on it since it has been watched (13 Dec 2026),
and the history fewer than a tenth of them. Eleven roads on 17 Dec 2026: A-1, A-15, A-636, AP-8,
BI-20, BI-30, BI-728, GI-20, GI-40, GI-41 and GI-636. The API marks them (`inHistory: false`
in `/api/v1/roads`); their page says that the history leaves the road out and shows, in its place,
what Bidean itself has seen published on it (`/api/v1/incidents/seen`), and the data page names the
roads its figures do not count. Their kilometres are learnt from the live feed instead (below).

That own record is drawn as the history is, once it can be without misleading. Where incidents
happen, by kilometre, from 30 incidents that have begun on the road, roadworks apart: fewer are a
handful of dots. When, by weekday and hour, only once Bidean has watched for four weeks: in its
first days the record has seen some weekdays once and others never, and a chart of it showed empty
Fridays that it simply had not lived through. Until then the page says what is missing and how far
along it is. Month by month stays the history's alone.

**Kilometre-point index.** The official posts of the IGN (section 4) come first; where they say
nothing, two more sources place a road's kilometres:

- **The live feed.** When DATEX gives an incident's coordinates with a whole kilometre, that is where
  the Traffic Directorate puts that kilometre: a point at its kilometre, a stretch at both ends
  (published stretches run from their first kilometre to their last: all 46 checked did, ends within
  4 m of the index). These anchors are preferred, and one is enough. In its first two days the feed
  gave 328 anchors on 78 roads, 97 of them on kilometres the history does not have.
- **The history.** The median position of the incidents published at a single kilometre, trusted
  from two samples.

A history kilometre more than 2 km from both its neighbours, which lie within 2.5 km of each other,
is left out (km 2 of the GI-2638 lay 11 km off). Together, on 15 Dec 2026: 3,117 points on 498 roads,
against 3,034 on 482 from the history alone; the A-15, GI-20, GI-41, BI-30 and N-637 joined, and km
19 of the AP-8 moved 3.3 km to the branch the feed puts it on.

**How precise is a position placed by kilometre?** Measured on the 22 live incidents published with
coordinates on a kilometre the history knew (15 Dec 2026), the history's position lies from the
published one: median 6 m, 75 % within 125 m, 90 % within 270 m. Kilometres are whole numbers in the
history, and where the feed's is whole too the two agree to a few metres: the feed's coordinates
come from the kilometre as well. The larger gaps are on Gipuzkoa roads published with decimals
(GI-3392 km 0.6: 486 m), where the source's kilometre and its coordinates disagree. So the map draws
an incident placed by kilometre as one published with coordinates, and only its popup says how it
was placed.

Placing those incidents along the road's real course, from OpenStreetMap, instead of straight between
two kilometre points, barely changed that (251 m instead of 254, 144 instead of 156): the error is
the source's, not the straight line's. OpenStreetMap would still draw each road exactly at every
zoom; its kilometre posts are too few to help (58 usable in the Basque Country, most in Navarre).
Spain's ALERT-C location table, which would decode the codes some records carry instead of
coordinates, is not published.

### Mountain passes

`Puertos de montaña` is a bulletin, not incidents: in season (November to March; none in July) the
Traffic Directorate re-publishes the state of 85 passes two to seven times a day, with updates of a
pass or two in between. The level field holds the state per class of vehicle:
`T: Cadenas C: Cerrado A: Cerrado` (*turismos*, *camiones*, *articulados*: cars, lorries, articulated
lorries), each `Abierto`, `Precaución`, `Cadenas` or `Cerrado` (the four seen on the snowy days of 18
and 19 Jan and 27 Feb 2023; most days every pass is open, and on 14 and 15 Dec 2026 two called for
caution). The cause is mostly `Desconocida`, on snowy days `Nevando`, `Nieve` or `Nieve / Hielo`. Each
pass has a road, a kilometre range (`0.0` for 40 of the 85) and coordinates but **no name** (the
direction field holds a destination), and a few are listed once per direction.

The API lists a day's incidents publisher by publisher, the Traffic Directorate's newest first, so the
latest bulletin fills the first few pages: the `passes` module reads them every 30 minutes until a whole
bulletin has been read and an older one begins (about seven pages), keeps the latest state of each pass
and merges the two directions of a pass. Before the day's first bulletin, yesterday's last stands; a
bulletin over 36 hours old is not served. The web shows the passes that call for caution or chains, or
are closed, on the home page and the map, every pass of a road on its page, and all of them on a page
of their own (`/es/puertos`), by province and on a map.

**Names.** The Traffic Directorate's own page of the passes
(`apps.trafikoa.euskadi.eus/lfr/web/trafikoa/estado-de-los-puertos`) gives each a name and a road, and
no position; the bulletin gives a road, a kilometre and a position, and no name. On 18 Dec 2026 both
listed the same passes on the same 72 roads: 62 roads with one pass, whose name is the page's, and ten
with two to four, told apart by the kilometre the bulletin gives and, for the two of the BI-2224 that
share even that, by where it places them. The 85 are in
`backend/src/main/resources/passes/official-passes.tsv`, with their names as the page writes them.
Until then a pass was named after the nearest named pass or saddle OpenStreetMap maps within 800 m
(`osm-passes.tsv`, 287 names from the Geofabrik extract of 14 Dec 2026), which named 51 of 81, left 30
to go by their road ("Puerto de la BI-3148 hacia Morga") and called a few by another's name: La Tejera
for the Puerto de Salinas, Bianditz for Artikutza. It still names a pass the list does not hold.

**Positions that are another pass's.** The bulletin gives Barezi (BI-631) the position of Sollube, on
the same road, and Iruzubieta (BI-633, in Bizkaia) that of Iturburu, 32 km away in Gipuzkoa, both with
no kilometre. Iruzubieta goes where OpenStreetMap maps the neighbourhood of that name, 65 m from the
BI-633, where the BI-2224 leaves it. Nothing says where Barezi is (OpenStreetMap has a pass called
Paresi, but on the BI-3123, 3 km from the BI-631): it is listed without a place and left off the map.
It gives Bidania (GI-2634, km 5 to 7) Iturburu's position too, and places Eitzaga (GI-2632, km 11 to
12) at the road's km 6; OpenStreetMap maps Bidania mendatea 306 m from the official post of km 7 and
the Alto de Eizaga 131 m from that of km 12, and both passes go there. Reports were told apart by
their position alone, so Barezi was lost in Sollube and the pass of Elgeta, which the bulletin lists
on the road at either side of it (BI-2632 and GI-2632), was one: they are now told apart by road,
kilometre and position, and the bulletin's 85 reports make 84 passes, the two directions of the
AP-68 at Altube being one.

### Winter road sections

`Vialidad invernal tramos` lists road stretches as a road and a kilometre range, published with the
same bulletins, **with coordinates `0.0, 0.0` and no state**: the same 17 stretches every time, cause
`Desconocida`, no level. Bidean leaves it out: it says where winter maintenance applies, not how the
road is.

### City publishers (sources 5, 6, 7)

Urban street works and events, with `endDate` and a free-text `incidenceName`, their own level scale
(`Ninguna`, `Leve`, `Media`, `Alta`, `Muy Alta`) and meaningless kilometre points (`3.24E7`). They
are out of scope for the road pages.

### Cameras

| Issue | Detail |
|---|---|
| Coordinates | Source 2 (Bizkaia, 159 cameras) stores projected coordinates in the latitude/longitude fields, northing first (`4792953.64`, `507650.15`). They are ETRS89 / UTM zone 30N (EPSG:25830): `ST_Transform` puts the Kukularra junction camera at 43.3048, -2.9608, on the junction itself. |
| Images | 315 `https` URLs, 70 plain `http`, 5 relative paths, 99 without an image. `http` images would be blocked as mixed content on an `https` site, so the backend serves camera images through its own endpoint. |
| Moved image host | The Basque Government's snapshots moved to `apps.trafikoa.euskadi.eus/static/files/tr/camaras/<n>.jpg` (found in the cameras page of its traffic site), while the catalogue still points at `www.trafikoa.eus` and `www.trafikoa.net`, which answer 404. With the new host all 131 of its cameras load, and so do the GI-20 cameras Donostia lists on `trafikoa.net`. The feed rewrites those URLs. |
| Names | Bizkaia labels its cameras (`CCTV 105 - Bilbao Oeste (Miraflores)`, `CCTV 205 - Cámara DOMO en Nudo Asua`) and publishes eleven on the AP-8 under the device's code alone (`SLO_DOM_001D (18) PK 75+500`). The import drops the label; a camera left without a name is named after the town or village it stands by. |
| Old road names | Bizkaia files the Txorierri corridor's 14 cameras under `N-637`, its name before it became the BI-30, which is what the live feed calls it (56 incidents against 3 as N-637, 12 to 17 Dec 2026). The cameras stand 14 to 485 m from the BI-30's official posts at the same kilometres. `RoadCode` reads N-637 as BI-30 (V18 moved what was stored), so the road is one, with its cameras. The A-8 between Larraskitu (km 115) and Trapaga (km 126.5) is officially the BI-10 since the Provincial Council renamed it, and the live feed publishes that stretch under both names (15 incidents as BI-10 and 6 as A-8 in five days). It is one carriageway with the A-8's kilometres; 26 of the A-8's 47 cameras and 4,474 of its 11,224 historical incidents lie on it, published as the A-8, which is what drivers still call it. Bidean keeps it one road, the A-8, reads BI-10 as it (V19 joined what was stored, and the two courses OpenStreetMap maps), and the road's page says where its official name is BI-10 (`otherNames` in `/api/v1/roads/{code}`; the BI-30's says it was the N-637). The autovía between Beasain and Bergara goes by three: the live feed publishes it as the `A-636`, the Provincial Council of Gipuzkoa's name for it; OpenStreetMap and the IGN's kilometre posts call it `AP-636`, a toll being paid on it since January 2022; and the one camera on it is filed under `GI-632`, the name it had before. The AP-636's posts at kilometres 0, 3 and 4 stand within 17 m of where the feed puts the A-636's, and the camera by the second. Under three names the road had a page with an incident and no course, another with a camera, and 23 posts nobody could look up. `RoadCode` reads the other two as the A-636, the name an incident on it comes under (V27 joined what was stored), and its page says both. `RoadNames` holds the three cases. |
| Repeated cameras | Donostia (source 7) lists the GI-20 cameras the Basque Government (source 1) publishes, some of them twice: once on the new host they are the same snapshots, up to three times on the road. The import keeps one camera per picture on each road, the lowest-numbered publisher's (9 of 200). Bizkaia gives one picture (`cam60`) to two Miraflores cameras on the A-8 and the BI-631, 900 m apart; each road keeps its own. |
| Dead city cameras | Bilbao's images answer 404, Vitoria-Gasteiz's redirect to a "no signal" picture and Donostia's own are paths without a host. None of them has a road either, so only road cameras with an image are kept: **200 of 489** (130 Basque Government, 60 Bizkaia, 10 GI-20). Bizkaia lists 99 more cameras with no image URL at all. |
| Snapshot cadence | No camera publishes every minute. The images' `Last-Modified`, watched on 17 Dec 2026, changes every 4 minutes on Bizkaia's cameras and every 10 to 20 on the Basque Government's; 39 of the 200 were over an hour old, 28 over a day, and seven had not changed since 2020 (the four Leioa tunnel cameras on the BI-637, Añorga, Arbuio and Etxabarri Ibiña). The backend asks each image's `Last-Modified` with a HEAD request every two minutes, the API gives it as `imageAt`, and the web shows each snapshot's age, fetches an image again only when there is a new one, and leaves out the cameras that have published nothing for over a day (as does the camera count of the roads list). |
| Kilometre | `016+500` format (km 16.5) |

## 3. Road courses: OpenStreetMap

The course of each road comes from OpenStreetMap (© OpenStreetMap contributors, available under the
[ODbL](https://www.openstreetmap.org/copyright)), read through the Overpass API: every way in the
Basque Country (`ISO3166-2=ES-PV`) of a class from `motorway` to `residential` that carries a `ref`.
Slip roads carry no road's code and are left out. A way's `ref` may name several roads that share it
(`N-I;A-15`), and it counts for each.

- **Size and pace.** On 15 Dec 2026 the query returned 17,148 ways (18 MB of JSON) in 44 s; merged
  where nothing else meets them and simplified to about 2 m, they make the courses of 793 roads. The
  backend imports them at startup when it has none, and again a month after the last import, checked
  every night. A failed import keeps the courses there were. The public Overpass instances turn
  queries away when busy, so the client retries with a long back-off (30 s, doubling).
- **Coverage.** 576 of the 621 roads in Bidean's catalogue have a course, including 235 of the 265
  with no kilometre trace; most of the others are local roads of Álava (A-4xxx). OpenStreetMap
  hyphenates the letter of a branch road (`N-121-A` for the N-121A), which `RoadCode` reads as one
  code with the feeds' spelling (801 roads on 17 Dec 2026).
- **Gaps.** Where two roads share a carriageway OpenStreetMap may give it only one code: the middle
  of the GI-2634 is mapped as the GI-631 alone, leaving a 4.6 km gap in its course. Ways whose ends lie
  within 75 m (roundabouts, junctions, carriageways parting) are joined.

**Places.** The same import reads every city, town, village and hamlet with a name (1,269 on 17 Dec
2026, written as the feeds write bilingual names: `Arrasate/Mondragón`). A road whose history names
fewer than two municipalities along it is named after the places at the ends of its course: the two
ends farthest apart, each after the nearest town or village within 2 km, else the nearest hamlet
within 1.5 km, else the nearest town or village within 10 km; the end nearer the road's first
kilometre comes first. Villages rather than municipalities, because many roads of Álava join villages
of one municipality. Roads without a name went from 175 of 623 to 7 (those without a course), and
roads named after a single place from 270 to 160.

**Districts.** With the places come the districts of cities and towns as OpenStreetMap maps them:
every suburb, quarter and neighbourhood with a name (1,604 on 29 Dec 2026: 107, 137 and 1,360). They
name no road's end, and are kept in a table of their own, `trip_place`, which a version from before
them does not read. They are there for a drive to start or end at
([section 6](#6-the-roads-of-a-drive-openstreetmap-again-through-a-routing-engine)): a city is many
kilometres across, and from a district of it a drive often takes other roads than from the city's
own place. Over 38,000 pairs of drives to the
24 largest municipalities, one from a district and one from its municipality's own place, about half
differed by a road, and more than a quarter by two kilometres or more of one (29 Dec 2026, on the
engine with the Basque Country's own map). A district called as another place of its municipality no
farther than a kilometre from it, or as one of another kind no farther than three, is taken for that
place mapped a second time and left out: Abetxuko, a hamlet of Vitoria-Gasteiz and a suburb of it
580 m away; a dozen in all.

**What is driven to.** The same request brings what a drive often ends at that nobody lives in, each
with the box it lies within and no more of its shape: the airports with a code for passengers'
flights (three), every hospital with a name (47), the universities at least 300 m across, which are
campuses and not a faculty in a street (11 of 48), and the industrial land with a name at least
500 m across, which is an estate, a port or a plant as large as one and not a workshop (227 of
468); 29 Dec 2026. A drive to one ends in the middle of its box, but for an airport, where it ends
at the terminal: the middle of Bilbao's grounds is its runway, the nearest road from there is a lane
on the far side from the terminal, and a drive from it takes none of the airport's own road, the
N-633. One with no municipality around it is left out, as a dock out in a bay is. They are kept
with the districts.

**Other names.** Each place and district comes with what else OpenStreetMap calls it, in Spanish or
Basque or in neither (`name:es`, `name:eu`, `alt_name`, `old_name`, `loc_name`, `short_name`): 653
of the 2,873 places and districts had another name on 29 Dec 2026. The search of places finds each
by any of them, after the places that go by what was typed, and shows the one that found it under
the name it goes by: Casco Viejo is Zazpikaleak there, the name the old town of Bilbao goes by, Romo
is Erromo, and the Hospital Universitario de Cruces is Gurutzetako Unibertsitate Ospitalea.

The history may name the towns of one part of a road only: the A-1's were Armiñón to Vitoria-Gasteiz
(its kilometres 328 to 353), and the road goes on to kilometre 391, so its page said "Armiñón –
Vitoria-Gasteiz" and offered to follow it "towards Vitoria-Gasteiz" to someone driving away from it.
An end more than 8 km past the history's last town is named after the place at the road's last
kilometre point (Egino), unless that is one of its towns under another spelling. Five roads of the
178 the history names: A-1, AP-8 (to Ortuella), N-240, A-2622 and A-3226. Not after the end of the
course, which may leave the Basque Country: the A-1's is by Etxegarate, in Gipuzkoa.

**Municipalities.** A page for each town (`/es/localidad/bilbao`) needs to know what lies within it,
and the feeds barely say: of the 123 incidents active on 18 Dec 2026 they named a municipality for
39, one only for works that cross several, and none for a camera. So the limits of the 252
municipalities of Araba, Bizkaia and Gipuzkoa come from OpenStreetMap too: the boundary relations of
administrative level 8 that carry a code of the National Statistics Institute (`ine:municipio`),
whose first two digits tell the province and leave out the neighbours that share a limit, the
Treviño enclave and the common lands no municipality holds (the *parzonerías*). The answer brings
each limit as the ways that draw it (112,000 points in all, in 40 to 60 s); they are joined into the
ground each town covers and kept whole, so that neighbours share their limit to the metre, and only
the outline sent to the map is simplified (20 m). It is an import of its own, monthly like the
roads', a quarter of an hour after it.

- **What is in a town.** An incident is in the towns its position lies in or its stretch runs
  through (of the 129 active that day, 81 in one town, 29 in two and 9 in three to five), joined to
  the one the feed names: the publisher's word counts where a point falls a few metres across a
  limit. Ten had neither a position nor a name. Eight of them were works on a junction's slip
  roads, which the feed files under a name that was not read as a road (above); the other two were
  left off the map because their kilometre point lies beyond what OpenStreetMap maps of their road
  (the BI-3144's course ends at km 32, and a landslide at km 33 was in no town while the official
  post of that kilometre stands in Gatika). An incident left off the map is now in the town its
  kilometre point is in: a point too far from the mapped road to draw on is near enough to tell
  the town. With both, on 18 Dec 2026 no incident was left without a town. A camera is in
  the town it stands in. A road runs through a town when more than 200 m of its course lie inside,
  so that one which follows the limit stays its neighbour's: 18 roads for Bilbao, 45 for
  Vitoria-Gasteiz with the lanes between its villages.
- **Provinces.** A province is its towns: its ground is theirs put together (so an enclave another
  province holds within it, such as Treviño in Álava, is a hole in it), its incidents are those in
  any of its towns (a stretch across a provincial limit is in both), its cameras those within that
  ground and its roads those whose course runs through it: 232 for Álava, 204 for Bizkaia and 175 for
  Gipuzkoa on 18 Dec 2026, with 6, 35 and 72 incidents. An incident in no town is in the province the
  feed gives it, which it writes in several ways (`Alava-Araba`, `BIZKAIA`, `Desconocida` for
  none). A province's page goes by its official name as a URL writes it, as a town's does
  (`/es/provincia/araba-alava`), and is found under its other names (`alava`, `vizcaya`).
- **Names.** A town goes by OpenStreetMap's `name`, which is the official one (`Donostia/San
  Sebastián`, `Vitoria-Gasteiz`), and its slug is that name as a URL writes it
  (`donostia-san-sebastian`). It is also found under its Spanish and Basque names and each name of a
  bilingual one (`/localidad/donostia` leads to it), as long as no other town could be meant. The
  feeds spell towns their own way (`Donostia-San Sebastián`, `ARRASATE/MONDRAGÓN`,
  `Salvatierra/Agurain` for Agurain/Salvatierra) and still use names that changed years ago
  (`Legutiano` for Legutio, `Arrankudiaga`, `Garay`, `Bidegoian`); OpenStreetMap keeps those as
  `old_name` and `alt_name`, which are read too. Every name the history and the live feed have used
  for a Basque municipality (249 and 137) resolves to one of the 252; those that do not are in
  Burgos and Cantabria. The API gives a town under the name its page goes by wherever it names
  one, an incident's municipality and the towns along a road, so that a card does not say
  `Donostia-San Sebastián` on the page of `Donostia/San Sebastián`.

The official alternatives were weighed first. Each Provincial Council publishes its own catalogue, in
its own format (Álava none that is open), and the IGN's transport networks (IGR-RT), which gather
every road of Spain, leave the denomination of the provincial roads empty (`Desconocido`).

**The Basque Country's outline.** Every map dims what lies outside the Basque Country, which no
feed covers, so that a neighbour's road without incidents is not read as clear. The outline is
OpenStreetMap's relation 349042 (`ISO3166-2=ES-PV`), from Geofabrik's extract of 14 Dec 2026,
simplified to within 44 m and shipped with the web app (`frontend/src/app/map/euskadi.ts`, 50 KB,
8 KB compressed, loaded with the map's library). Its holes are the enclaves of Treviño (Burgos) and
Villaverde de Trucíos (Cantabria), dimmed too: their roads are not in the feeds either.

## 4. Official kilometre posts: the IGN's transport networks

The IGN's Reference Geographic Information on Transport Networks (IGR-RT, © Instituto Geográfico
Nacional, CC BY 4.0) holds the kilometre posts of every catalogued road, supplied by the DGT. The CNIG
serves it by province (GeoPackage, layer `rt_portalpk_p`, posts of type `PK`, edition of July 2026)
and refuses scripted downloads, so the three Basque files are downloaded by hand, once a year or so,
and `make kilometre-posts DIR=…` turns them into `backend/src/main/resources/kilometres/
ign-kilometre-posts.csv` (128 KB): one row per road and whole kilometre, at the middle of both
carriageways' posts, with the road written as `RoadCode` writes it (`N-121-A` is the N-121A).

- **Coverage.** 4,244 posts on 677 roads, against the 3,141 on 498 roads Bidean's index had learnt
  from the history and the feed; about 1,600 of them, and 220 roads, it did not have.
- **Corrections.** The script names a road as the feeds do where the IGN differs: the IGN calls the
  whole Madrid–Irun road A-1, and its 50 posts in Gipuzkoa (km 405–454) are the N-1's to the feeds,
  a median of 30 m from where the history had put those kilometres. It also leaves out a post that
  stands alone, more than 10 km from every other post of its road: six mistakes in the source (an
  "A-1 km 85" beside the A-1's km 325; one post swapped between the A-625 and the BI-3931 where they
  meet; A-2522 km 20, A-3108 km 362 and BI-3724 km 17). With them the A-1's strip ran from km 85 to
  454, and its ten cameras fell on one mark.
- **Another numbering.** A road's posts are left out of the index when they count its kilometres
  from elsewhere than the feeds do, more than 30 km from every kilometre the history knows on it:
  the A-3100, once the N-1, keeps the N-1's posts (km 363 to 374) and is published from km 12 to 24;
  the A-4104 likewise.
- **Agreement.** On the 2,634 kilometres both have, a median of 13 m apart, 75 % within 32 m: the
  index was right, but for a tail (5 % over 560 m) of misplaced points. The IGN's posts lie in line
  with their neighbours, but for the six left out. Live positions the DGT publishes at a whole kilometre lie a median of
  17 m from the post, but 10 % over 350 m: they are where the incident is, the kilometre rounded.
- **Use.** The backend loads the CSV at startup and rebuilds the kilometre index, preferring the
  official post to the feed's, and the feed's to the history's median. On 17 Dec 2026 the index grew
  to 4,703 points on 719 roads, and every live incident with a road and a kilometre got a position
  (11 had none, 10 of them with no road at all, against 17).

**How Bidean uses them.** A road's page draws its course, exact at every zoom, instead of its rough
kilometre trace. A stretch the feed publishes as a straight line between its ends is laid along the
course, junction to junction; when the ends are not on one joined piece of it, the stretch goes
kilometre point by kilometre point, along the course where both lie on it and straight across a gap.
A point placed by its kilometre is put on the course.

Of the kilometre index's points on roads with a course, 87 % lie within 25 m of it and 94 % within
300 m; the rest, up to kilometres away, are not where the road is. So where a road's course is known,
a point placed by its kilometre more than 300 m from it, or a stretch with fewer than 80 % of its
kilometre points on it, is left off the map (the incident stays in the road's list and strip): of the
live incidents on 16 Dec 2026, four went, all of which had been drawn 350 m to 1.3 km from their
road. Of the 69 others placed by kilometre or traced, 62 now lie wholly on the course and 5 along it
but for a gap.

## 5. The picture under the map: geoEuskadi's orthophoto and the IGN's satellite mosaic

The map can show an aerial view under its marks, in place of the base map's ground and roads. Two
public tile services (OGC WMTS) give it, both in the tiling scheme web maps share
(`GoogleMapsCompatible`: EPSG:3857, tiles of 256 px), so MapLibre reads them as plain raster tiles.
Neither asks for a key, and both answer any website (`Access-Control-Allow-Origin: *`). Probed on
23 Dec 2026.

| | geoEuskadi (Basque Government) | Instituto Geográfico Nacional |
|---|---|---|
| Capabilities | `https://www.geo.euskadi.eus/WMTS_ORTO` | `https://www.ign.es/wmts/pnoa-ma?request=GetCapabilities&service=WMTS` |
| Layer | `U11_WMTS_ORTO`, style `default` | `OI.OrthoimageCoverage`, style `default` |
| A tile | RESTful: `…/MapServer/WMTS/tile/1.0.0/U11_WMTS_ORTO/default/GoogleMapsCompatible/{TileMatrix}/{TileRow}/{TileCol}` | Key and value: `…/wmts/pnoa-ma?service=WMTS&request=GetTile&…&TileMatrix=&TileRow=&TileCol=` |
| Matrices | 0 to 18 | 0 to 19 |
| What it holds | The Basque Government's orthophoto, on a wider backdrop | Sentinel-2 below a scale of some 1:70,000, the national orthophoto (PNOA) above |
| Kept by browsers | A day (`max-age=86400`) | A year (`max-age=31536000`) |
| Terms | CC BY 4.0 on geoEuskadi's site ("unless stated otherwise"), the source named where it can be seen as "Eusko Jaurlaritza / Gobierno Vasco. geoEuskadi" | The service's own `AccessConstraints`: "CC BY 4.0 scne.es"; no fees |

- **geoEuskadi's coverage.** Every matrix over the Basque Country and the rectangle around it
  (Miranda de Ebro, Treviño, Hendaye and Logroño are in it); the rest of Spain down to matrix 14, from
  a backdrop of its own; farther away, or closer in outside the rectangle, a blank PNG of 160 bytes
  with status 200, never a 404. Where its tiles are blank the base map shows through.
- **Why two.** geoEuskadi's small scales are a dark mass of woods inside the bright frame of that
  backdrop: with the whole region on the map, the Basque Country was the darkest thing on it. The
  IGN's Sentinel-2 mosaic is even all over. So the satellite picture is drawn until zoom 11, where a
  valley fills the map, and the photo from there on; the satellite stays half a zoom further in only
  as a ground for the photo's tiles to load over.
- **The licence's version.** The Basque Government's page on its cartography and orthophotos, last
  changed in 2020, still says CC BY 3.0; geoEuskadi's own site and Open Data Euskadi's legal notice
  say 4.0. Both ask for the same thing: the source named.
- **Who asks for the tiles.** The visitor's browser, straight from the two services and only while
  the aerial view is switched on, which it is not as a map opens. The page's Content-Security-Policy names
  both hosts, and the privacy note says they then receive the visitor's address as the base map's
  server does.

## 6. The roads of a drive: OpenStreetMap again, through a routing engine

Which roads a drive between two places goes along comes from OpenStreetMap too, worked out by OSRM,
the Open Source Routing Machine (BSD 2-Clause), which Bidean runs itself: an image of its own
(`router/Dockerfile`, published as `bidean-router`) carries the engine and the map prepared for it.
Only the backend asks it, for `/api/v1/trips`: the ground for a page where a visitor says from where
to where they drive and is shown the roads to follow, which today they have to know by their codes.

- **The map.** Geofabrik's daily extract of Spain (`download.geofabrik.de`, 1.4 GB), of which the
  Basque Country and some 50 km around it are kept: longitude -4.2 to -1.0, latitude 41.9 to 43.6,
  184 MB. The margin is there because a drive between two Basque towns may leave the Basque Country:
  from Vitoria-Gasteiz to Oyón it is 58.5 km through Navarre, and 60.4 km on a map that ends at the
  border. France is not in it. The engine says with every answer which day its map is of.
- **Where it is made.** In GitHub Actions (`.github/workflows/router.yml`): on the third of each
  month, when asked, and when the recipe changes. Never on the server: cutting Spain takes 4.3 GB of
  memory at its peak, and preparing the roads 1.7 GB. It is no part of a release, so that a download
  from Geofabrik never stands between a fix and the server.
- **What it weighs**, measured on 28 Dec 2026 with OSRM 26.11.0: 377 MB of prepared roads; 248 MB
  of memory once started, and 527 MB at the most while eight clients asked at once; 328 drives a
  second on one core.
- **What it is asked.** A drive between two points by car (`route`), whose steps each carry the code
  of their road (`ref`: `N-622`, `AP-68`), the same codes the rest of Bidean goes by; the same drive
  off the toll roads (`exclude=toll`); and another way of making it, when there is one. Every build
  is put those questions before it is published (`router/check.sh`), and has to answer that
  Vitoria-Gasteiz to Amurrio takes the N-622, and that Vitoria-Gasteiz to Bilbao off the toll roads
  takes no `AP-`.
- **How its answer is read.** A drive comes as steps, each along one way of the map. Bidean keeps
  the roads it has a page for, each as one stretch from where the drive joins it to where it leaves
  it, and gives each end the road's kilometre point nearest to it, which says how much of the road is
  driven and which way. A road driven for less than half a kilometre is left out, and so are the
  streets, the slip roads and the roads without a page, counted together as the rest of the drive.
  The engine is asked for two other ways besides its first choice (asked for one, it found none from
  Bilbao to Donostia/San Sebastián, where asked for two it found one), and a second way is told only
  when it goes along other roads.
  Each stretch comes with the line it is driven along, as the engine drove it, for a map to draw it
  by. Drawing it along Bidean's own course of the road was tried first, and of the 26 stretches of
  eight drives it left five undrawn or half drawn and one drawn too long: a road's course is broken
  at its roundabouts, and has one carriageway only where the map gives the other another code.
  The rest of the drive, its streets, its slip roads and the roads Bidean has no page for, comes as
  one more line, for the map to draw the drive whole, thin and dashed where there is nothing to
  follow. At first it came with none, and a drive looked cut short wherever it took a road nothing
  was ever published about: from Bilbao to Gernika-Lumo the line stopped at Amorebieta-Etxano, 13 km
  of the BI-635 away. Those roads are named too, with what is driven of each. No instruction comes
  with any of it, nor the name of a street: Bidean tells which of its roads a drive takes, and is no
  route planner.
- **Whose names count.** The feeds', since it is under them that an incident is published. The
  map's codes are read as any feed's (its `N-I` is the N-1, its `N-637` the BI-30, its `BI-10` the
  A-8), and then checked against the kilometre points: a stretch is told under the name the map
  gives it only where that road's kilometre points lie along it, and otherwise under the name of the
  road whose kilometre points do. The first drives tried against the real kilometre points, on
  28 Dec 2026, on the map of the 26th, showed why:
  - Eastbound from Bilbao the map writes A-8 on one carriageway for 40 km. The A-8's kilometre
    points go no farther than its kilometre 106, and the AP-8's carry on from there: the drive to
    Donostia/San Sebastián is told as the A-8 from 115.2 to 106 and the AP-8 from 106 to 27.1.
  - Between Donostia/San Sebastián and Irun the map writes AP-1 and AP-8 on one carriageway, and
    the AP-1's kilometre points are 45 km away: it is told as the AP-8 alone.
  - Westbound from Donostia/San Sebastián 47 km of the AP-8 carried `DO` for a code. A stretch of
    two kilometres or more with no code is told as the road whose kilometre points lie along it,
    within 300 m of both its ends; shorter ones are streets and slip roads, and are not looked at.
  - Towards Durango the N-240 is driven for 12.4 km out of Vitoria-Gasteiz, and the kilometre
    points found at the two ends of that are 6.4 apart. Where they do not span about what was
    driven, the road counts as a whole: more is then told of than is driven, never less. And where
    an end lies off the line of the kilometre points, its kilometre is moved outwards by as much:
    the N-622 towards Amurrio, joined 330 m before its fourth kilometre point, the first it has, is
    told from 3.7.
  - Between Beasain and Bergara the map writes AP-636, which Bidean has no page under: the live
    feed publishes that autovía as the A-636, and a camera on it is filed as the GI-632, the name
    it had. The first drive somebody else tried, from Vitoria-Gasteiz to Beasain, told nothing of
    its last 22 km. The posts did not move with the names: a code with no page is read as the road
    with one that shares two or more of its kilometre posts, the same number within 100 m, and its
    own posts count as that road's. On the real kilometre points that read ten codes as another:
    the AP-636 as the A-636, which is one road by name too (see "Old road names" above), and nine
    stretches the Provincial Council of Bizkaia renumbered, known by their posts alone (its
    BI-3215 is the feeds' BI-2235, its BI-3724 and BI-734 their N-634). Between the 59 largest
    places the map drove 5.7 % of its kilometres under a code with no page, and 4.2 of those
    points were such roads, 3.6 the AP-636 alone. What is left is roads nothing was ever published
    about, such as the BI-635 from Amorebieta-Etxano to Gernika-Lumo: there is nothing to follow on
    them, and they are counted with the streets.
  - From Vitoria-Gasteiz to Donostia/San Sebastián off the toll roads the map writes A-1 for 93 km,
    and N-I for 91 the other way. The A-1's kilometre points end at the border of Álava, at its
    kilometre 391; the feeds call the road N-1 in Gipuzkoa, from its kilometre 405; and Navarra's
    14 km between the two have no kilometre point of any road of Bidean's. The first day the page
    was out that drive was told as the A-1 as a whole, and the N-1, the road with the most
    incidents in the history, not at all. A road that changes its name beyond a stretch that
    is nobody's is now told under each name as far as that road's kilometre points go, found by
    walking the line that is driven, and what lies between under neither: the A-1 from 355.6 to
    391, the N-1 from 405 to 447.6, and 14 km with the streets. Where nothing carries on beyond
    the last kilometre point, as on the A-8 into Cantabria, the road still counts as a whole.
- **What it refuses.** A request of more than three places, whatever it asks for: a drive has two,
  and the engine does not start with a ceiling under three.
- **What it is never asked.** About a point somebody chose: `/api/v1/trips` takes two places by
  their slugs, among the cities, towns, villages and hamlets imported from OpenStreetMap, the
  districts of them and what is driven to, and a
  visitor's position never reaches the server.
- **Licence.** OpenStreetMap's data is © OpenStreetMap contributors, under the
  [ODbL](https://www.openstreetmap.org/copyright), and so is the database made from it that the
  image carries: anybody may take it from there under the same terms.

## TLS: the Basque public-sector certificate authority

`api.euskadi.eus`, `www.trafikoa.eus` and `www.vitoria-gasteiz.org` serve certificates that chain up to
**Izenpe.com**, the root of the Basque public-sector CA. Browsers and macOS trust it; **the JDK's
trust store does not include it**, so a Java client fails with `PKIX path building failed` while curl
works. Bidean does not switch validation off: its outbound HTTP clients use an SSL bundle with the
JDK's roots plus the Izenpe.com root (SHA-256 `25:30:CC:8E:…:53:1F`, pinned by a test).

## Data quality issues found

| Issue | Example | Handling |
|---|---|---|
| Ids repeat across publishers | `incidenceId` 1 exists for source 1 and source 5 | Key is `(sourceId, incidenceId)` |
| Same type, several spellings | `Obras`, `Obra`, `OBRA` | Mapped to one enum |
| Province spellings | `Bizkaia`/`BIZKAIA`, `Alava-Araba`/`Araba/Álava`/`ARABA` | Mapped to one enum |
| Road code spellings | `AP-1 ` (trailing space), `A8`/`A-8`, `N - 637`, `N-I`/`N-1`, `N-121-A`/`N-121A` (OpenStreetMap) | `RoadCode` normalises them |
| Municipality spellings | DATEX and REST at times write Etxebarri (Bizkaia) as `Etxebarri, Ant S. Esteban-Etxebarri D. E.`; Etxebarria, near Markina, is another town | Both feeds' readers write it `Etxebarri` |
| Unknown position as zero | `latitude: "0.0"` | Treated as missing |
| Position in the wrong place | Camera `1:128` (A-1, Abetxuko) at latitude `48.87984`, near Paris, instead of 42.88 | Positions outside the Basque Country and its surroundings are stored as unknown |
| Same event, different classification | DATEX `Accident` ↔ REST `Otras incidencias` / `Otros` (AP-68 km 30, 23:46:31) | DATEX type wins for live incidents |

## Weather warnings: Euskalmet

| | |
|---|---|
| Base URL | `https://api.euskadi.eus/euskalmet` (a demo server, `api.sandbox.euskadi.eus`, answers without a key with the warnings of 19 Oct 2022) |
| Publisher | Euskalmet, the Basque weather agency (Basque Government, Department of Security), on Open Data Euskadi |
| Access | A key pair asked for at `https://api.euskadi.eus/opendata-apikey/`. Each request carries a JWT signed with the private key (RS256), with the claims the key application's instructions give: `aud` `met01.apikey` (Euskalmet, of the initiatives a key opens), `iss` `od00` (the application that issues the keys), `version` `1.0.0`, `exp`, and the owner by the fingerprint that comes with the key (`loginId`). The key comes once, as a private key and a public key in PEM and the fingerprint in a text file, and cannot be recovered |
| Limits and licence | Not published where they could be found on 18 Dec 2026: the API's page, its guide and Open Data Euskadi's legal note say nothing of quotas, and the API's own description carries placeholders for its terms and licence. The key application shows a key's validity (from the day it was asked for, with no end) and counts the requests made with it for each initiative, without naming a ceiling. Bidean makes 24 requests each time it reads (the six zones' lists and the three days of each), and 30 before the day's first issue, when it asks for the day before as well: some 1,200 to 1,450 a day at one reading every half hour (`bidean.weather.poll-interval`). Open Data Euskadi's datasets are under CC BY 4.0 or a free reuse licence, with the source cited |

Euskalmet warns by zone, seven of them: the coast and the interior of Bizkaia and of Gipuzkoa, the
centre of Álava (`TRANSITION`), its south along the Ebro (`CORE`) and the sea. For each it issues, a
few times a day, what it warns of for that day and the two after:
`/alerts/zones/{zone}/forecast/at/{yyyy}/{mm}/{dd}` lists the days issued for, and each of those gives
a level for the zone's day (`GREEN`, `YELLOW`, `ORANGE`, `RED`) and a warning for each cause, with the
cause (`SNOW`, `LOW_TEMPERATURES_FROST`, `INTENSE_PRECIPITATIONS`, `WIND_ON_EXPOSED_ZONES`,
`FOREST_FIRE_RISK`, `SEA_COAST_RISK_GALE`…) and the warning in words, in Spanish and Basque. The
words carry what the fields do not: the warning's own level ("Aviso Amarillo", "Alerta Naranja",
"Alarma Roja"), its hours and where within the zone. The answers come in ISO-8859-1.

A warning for more than one zone comes once for each, with the same words. The first reading of the
real service, on 18 Dec 2026, brought 16 warnings that were three: wind over the whole country the
next day (six), wind again the day after (six) and persistent rain on the Cantabrian side (the four
zones of Bizkaia and Gipuzkoa). The web shows each once and says where it is for in as few words as
say it (the whole country, a province when both its zones have it, a zone otherwise), with the hours
its words give.

Bidean reads the six zones on land every half hour and keeps the warnings that matter on the road:
snow, frost, intense and persistent rain, wind (the two kinds the service tells apart, as one) and
what it files under other causes. The state of the sea, heat and the risk of forest fires are left
out. Each warning takes its level from its own words, since the level the service gives is that of
the zone's most serious warning, which may be the sea's. Before a zone's first issue of the day, what
was issued the day before for today and after stands. Warnings not read for three hours are not
served: one lifted since would be worse than none, and the API tells not knowing from there being
none. While no key has been given nothing is read, and the pages say nothing of the weather. Bidean
forecasts nothing itself: a modelled forecast at a pass is not an official word, and may contradict
the bulletin of the passes.

## What no public feed says: how fast the traffic moves

The feeds publish what happens on a road (an accident, works, a closed stretch), and a traffic jam
only when the Traffic Directorate records one as an incident. None says how fast the cars are going.
Open Data Euskadi's `/flows` gives counts of vehicles every fifteen minutes, but on 18 Dec 2026 only
from the meters of the city councils of Vitoria-Gasteiz and Bilbao, and without speeds (a sample of
140 of that day's 22,484 measurements). The maps that draw traffic by speed take it from phones on
the move, which no open source gives.

So Bidean does not draw it, and says where it is drawn: under the map of a road, a town and a
province, a link opens Google Maps over the same ground with its traffic layer on
(`https://www.google.com/maps/@?api=1&map_action=map&center=…&zoom=…&layer=traffic`, the address
Google documents for links to its maps). It is a plain link: no key, nothing loaded from Google
until it is followed, in another tab or, on a phone, in the app.

## How Bidean uses them

- **Live incidents** come from the DATEX publications, each asked for as it is due: twenty seconds
  after the publisher's ten minutes are up, and at every tick of twenty more until it comes
  (`PollCadence`). Before, the feed was asked every five minutes and no more, and a publication
  waited up to five to be read. The fourteen accidents, breakdowns and obstacles in force on
  25 Dec 2026 had been first seen between a few seconds and ten minutes after they began. The feed
  is still asked every five minutes besides, whatever its clock says: with nothing read yet, after a
  read that failed, once a publication is two minutes late, or should the publisher take to another
  pace, it is read as often as it always was. A situation that is missing from two consecutive
  publications is marked as cleared; that gives each incident a real duration.
- **How late an incident is heard of** is measured from then on (`bidean_incidents_publication_lag`):
  from the start the publisher gives an unplanned incident to the publication it is first seen in.
  It says nothing of how long the publisher took to learn of it, which no feed tells.
- **Typical durations** can only be measured from those observations (the REST history has no end
  times), so they accumulate from the day ingestion starts and are shown only with enough samples.
  An incident that cleared across a silence of the feed (its publisher stopped, or Bidean could not
  read it) ended at some unknown time in it, and is left out of them.
- **What a duration measures** is when the publisher withdrew the incident, which is not always when
  the road cleared. In the first two days watched in production (20–21 Dec 2026), 84 of the 131
  incidents that cleared went in groups of three or more in one publication, and at 03:58 on 21 Dec
  thirteen accidents, breakdowns and obstacles on twelve roads went at once, after six to fourteen
  hours: a night's sweep, not thirteen roads clearing together. Those late withdrawals make the long tail, so
  Bidean gives only the median, which they hardly move, and words it as how long incidents "stay
  published". It does not try to say whether an incident will still be there by a given time.
- **A silent feed is said so.** While the feed is unread for half an hour, or read fine but with a
  `publicationTime` over an hour old, every page warns above its content that recent incidents may
  be missing and others that have cleared may still show, the footer says so too, and
  `/api/v1/meta/health` answers `503`.
- **History, mountain passes and cameras** come from the REST API.
- **The aerial view** is off as a map opens and one choice for all the maps of a visit. Over it the
  base map's names are painted white with a dark edge, what lies outside the Basque Country is
  shaded as on the dark map, and a road's own line lets the road show through from zoom 13 in.
- **Long stretches** are published as a straight line between their first and last kilometre
  points (GI-2634 km 0–38 crosses the hills). The API traces them through the kilometre-point index
  when it can; the map draws the rest, if longer than 3 km, as their two ends.
- **Kilometre-point index**: the official posts of the IGN's transport networks, then where the live
  feed places each kilometre it gives coordinates for, then the median position of the history's
  incidents at each kilometre. It places coordinate-less records (DATEX ALERT-C only, winter sections)
  on the map, at the post itself.
