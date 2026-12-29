# OpenStreetMap fixture

`roads.json` is an Overpass API answer, cut down to the roads the end-to-end tests use (AP-68, GI-20,
BI-637, GI-631, BI-30, N-636 and BI-3602), taken on 15 December 2026. `places.json` holds the cities,
towns, villages and hamlets around them, from the Geofabrik extract of 14 December 2026, and seven
districts of Donostia/San Sebastián and of Barakaldo (Gros, Amara, Amara Berri, Altza and Antiguo;
Cruces and Lutxana) as OpenStreetMap had them on 29 December 2026, each with the other names it
has there (Alza for Altza, Gurutzeta for Cruces). And nine of the places people drive to within those
two municipalities and Zalla, with the box each lies within, as the same query answers: four
hospitals, the campus of Ibaeta and four industrial estates.
`towns.json` holds six municipalities from the same extract, as the boundary relations Overpass
answers with, their limits simplified to some thirty metres: Barakaldo, Donostia/San Sebastián,
Orozko, Zalla and Zuia, where the incidents of the DATEX fixture are, and Zambrana, at the end of the
AP-68's course.

© OpenStreetMap contributors. The data is available under the Open Database Licence (ODbL 1.0):
https://www.openstreetmap.org/copyright
