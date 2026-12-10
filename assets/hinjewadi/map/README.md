# Hinjawadi Phase 1 map snapshot

The surrounding scenery uses public OpenStreetMap ways near 18.58625° N, 73.73665° E. The source was retrieved on 10 December 2026. The downloadable GeoJSON contains 41 building outlines, 43 road and access-lane segments and five green or recreation areas. It retains OSM way IDs, geographic coordinates and selected tags. [Source area](https://www.openstreetmap.org/#map=18/18.58625/73.73665)

**Map data © OpenStreetMap contributors, available under ODbL 1.0.** The derived geographic database is distributed under the same licence. Keep attribution and access to the database when distributing this scene or a rendering of it. [Download the database](../../../apps/web/public/world/hinjewadi-map.json) · [OSM copyright](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

The renderer converts longitude and latitude offsets to metres in an east/south coordinate system. It extrudes the supplied polygon outlines and uses the published height or storey count when present. The sub post office has two tagged storeys. The other included buildings use estimated heights, illustrated façades and roof details. The central promenade is an authored playable space. Three footprint bounds intersect the reserved lot and are omitted from the 3D backdrop, including the sub post office and Saraswat Bank. The remaining 38 outlines are extruded at their mapped positions. All 38 rendered heights are estimates in this snapshot. Satellite imagery and individual device locations are unnecessary.

## Refresh the snapshot

Download the small area once, then run the standard-library importer from the repository root. The application serves the resulting file locally.

```sh
curl --fail --location --user-agent 'PeopleOfPune map importer' \
  'https://api.openstreetmap.org/api/0.6/map.json?bbox=73.7330,18.5835,73.7390,18.5885' \
  -o /tmp/hinjewadi-osm.json
python3 assets/hinjewadi/map/import.py /tmp/hinjewadi-osm.json
```

Review changed OSM ways, the three-landmark route, visible attribution and the rooftop cover before shipping a new snapshot. Update the capture date and counts in this ledger and the guide.
