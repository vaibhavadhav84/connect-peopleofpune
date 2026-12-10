"""Import a bounded OSM Phase 1 snapshot. Run with Python 3 and an OSM map JSON file."""
import json
import sys
from pathlib import Path

origin = [73.73665, 18.58625]
raw = json.loads(Path(sys.argv[1]).read_text())
nodes = {n['id']: [n['lon'], n['lat']] for n in raw['elements'] if n['type'] == 'node'}
features = []
for way in raw['elements']:
    if way['type'] != 'way':
        continue
    tags = way.get('tags', {})
    building = 'building' in tags and tags['building'] != 'no'
    land = (tags.get('landuse') == 'grass' or tags.get('natural') == 'grassland' or tags.get('leisure') in ('pitch','garden','swimming_pool','playground'))
    road = tags.get('highway') in ('primary','secondary','tertiary','residential','unclassified','living_street','service','tertiary_link')
    if not (building or road or land):
        continue
    points = [nodes[i] for i in way['nodes']]
    if (building or land) and (len(points) < 4 or points[0] != points[-1]):
        continue
    if not any(abs(x-origin[0]) < .0019 and abs(y-origin[1]) < .0018 for x,y in points):
        continue
    props = {k:tags[k] for k in ('building','highway','name','height','building:levels','lanes','landuse','natural','leisure','surface') if k in tags}
    features.append(dict(type='Feature', id=f"way/{way['id']}", properties=props,
        geometry=dict(type='Polygon' if building or land else 'LineString',coordinates=[points] if building or land else points)))
result = dict(type='FeatureCollection', attribution='© OpenStreetMap contributors', license='ODbL-1.0',
              origin=origin, features=features)
out = Path(__file__).resolve().parents[3] / 'apps/web/public/world/hinjewadi-map.json'
out.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
print(len(features), 'mapped features')
