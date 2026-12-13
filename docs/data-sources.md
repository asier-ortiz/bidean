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
| Refresh | `publicationTime` advances every 10 minutes (00:38:38 → 00:48:38); the CDN caches 33 s |
| Licence | The NAP page says *Creative Commons Attribution* in one place and *no licence* in another. We attribute the publisher in the footer and on the about page. |

**Content of one snapshot** (13 Dec 2026, 00:48 CET): 111 situations with 116 records: 82
`MaintenanceWorks` (roadworks), 29 `ConstructionWorks`, 3 `Activities` (athletics, motor sport), 1
`Accident` and 1 `VehicleObstruction` (broken-down vehicle). Works dominate; accidents are few at any
given moment.

**Every record has**:

- a stable situation id (`GUID_823563`) with a version number and version time, so updates can be told apart from new situations;
- `situationRecordCreationTime` and `overallStartTime`; planned works also carry `overallEndTime` (85 of 116);
- a reference point: `roadNumber` (`AP-68`), `referencePointIdentifier` (`AP-68-30`), `referencePointDistance` **in metres** (`30000.0` is km 30) and a named direction (`BILBAO`).

**Coordinates** come as a TPEG point or a from/to segment on 66 of 116 records. The other 50 only
carry ALERT-C location codes (Spanish location table 17, v2.1), which Bidean does not resolve: those
are placed on the road's kilometre strip and, once the history is loaded, on the map through the
kilometre-point index (see below).

**Lifecycle**: *being verified by comparing snapshots taken every 10 minutes. So far a new accident
appeared with version 3 (it had been updated twice before the next publication) and an accident
created at 23:46 was still active an hour later.*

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

Types: `Obras`, `Seguridad vial` (breakdowns), `Accidente`, `Otras incidencias`, `Vialidad invernal
tramos` and `Puertos de montaña`. Levels: `Blanco`, `Amarillo`, `Negro` (and presumably `Rojo`).
Kilometre points (`pkStart`, `pkEnd`) are in km. **There is no end date**: the history says when
an incident started, never when it was cleared.

### Mountain passes

85 passes are re-published as a bulletin twice a day (07:30 and 18:05 on 12 Dec) as
`Puertos de montaña`, with the status per vehicle class in the level field:
`T: Abierto C: Abierto A: Abierto` (*turismos*, *camiones*, *articulados*: cars, lorries,
articulated lorries). Each has a road and coordinates but **no pass name** (the direction field holds a
destination). A `/puertos` page is feasible from the latest bulletin; naming the passes needs a small
curated catalogue.

### Winter road sections

`Vialidad invernal tramos` gives the state of road stretches as a road and a kilometre range, published
with the same bulletins, **with coordinates `0.0, 0.0`**.

### City publishers (sources 5, 6, 7)

Urban street works and events, with `endDate` and a free-text `incidenceName`, their own level scale
(`Ninguna`, `Leve`, `Media`, `Alta`, `Muy Alta`) and meaningless kilometre points (`3.24E7`). They
are out of scope for the road pages.

### Cameras

| Issue | Detail |
|---|---|
| Coordinates | Source 2 (Bizkaia, 159 cameras) stores projected coordinates in the latitude/longitude fields, northing first (`4792953.64`, `507650.15`). They are ETRS89 / UTM zone 30N (EPSG:25830): `ST_Transform` puts the Kukularra junction camera at 43.3048, -2.9608, on the junction itself. |
| Images | 315 `https` URLs, 70 plain `http`, 5 relative paths, 99 without an image. `http` images would be blocked as mixed content on an `https` site, so the backend serves camera images through its own endpoint. |
| Kilometre | `016+500` format (km 16.5) |

## Data quality issues found

| Issue | Example | Handling |
|---|---|---|
| Ids repeat across publishers | `incidenceId` 1 exists for source 1 and source 5 | Key is `(sourceId, incidenceId)` |
| Same type, several spellings | `Obras`, `Obra`, `OBRA` | Mapped to one enum |
| Province spellings | `Bizkaia`/`BIZKAIA`, `Alava-Araba`/`Araba/Álava`/`ARABA` | Mapped to one enum |
| Road code spellings | `AP-1 ` (trailing space), `A8`/`A-8`, `N - 637`, `N-I`/`N-1` | `RoadCode` normalises them |
| Unknown position as zero | `latitude: "0.0"` | Treated as missing |
| Same event, different classification | DATEX `Accident` ↔ REST `Otras incidencias` / `Otros` (AP-68 km 30, 23:46:31) | DATEX type wins for live incidents |

## How Bidean uses them

- **Live incidents** come from DATEX snapshots fetched every 5 minutes. A situation that is missing
  from two consecutive snapshots is marked as cleared; that gives each incident a real duration.
- **Typical durations** can only be measured from those observations (the REST history has no end
  times), so they accumulate from the day ingestion starts and are shown only with enough samples.
- **History, mountain passes and cameras** come from the REST API.
- **Kilometre-point index**: the history holds hundreds of thousands of incidents with a road, a
  kilometre and coordinates. The median position per road and kilometre gives an index that places
  coordinate-less records (DATEX ALERT-C only, winter sections) on the map.
