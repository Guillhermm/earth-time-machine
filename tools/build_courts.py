"""Lay the sports courts of Tabatinga mapped on OpenStreetMap. Usage: python tools/build_courts.py <tabatinga.json> <city folder>

tabatinga.json is the Overpass answer that build_tabatinga.py reads. Writes courts.json, read like landmarks.json: for each
leisure=pitch, its outline in meters around its middle, its long way, and what is played and on what, which pick the paint.
Takes out of palms.bin the coconut palms that build_tabatinga.py drew by lot on a court. Runs after it, as often as wanted.
"""
import json, math, sys
from pathlib import Path

import numpy as np
from matplotlib.path import Path as Outline

city = Path(sys.argv[2])
meta = json.loads((city / 'city.json').read_text())
west, north, WIDTH, DEPTH = meta['west'], meta['north'], meta['width'], meta['depth']
lon_size, lat_size = meta['east'] - west, north - meta['south']
local = lambda lon, lat: np.array([(lon - west) / lon_size * WIDTH, (north - lat) / lat_size * DEPTH])

# Courts OpenStreetMap does not have. The beach volleyball net by the mouth of the Rio Tabatinga, in front of the lawn of the
# Costa Verde: its posts cast shadows on the sand in Esri World Imagery, and a photo from the sand shows the net running
# across the view toward the sea, with the lawn behind it. Placed to within some 5 m: lon, lat, long way in degrees from east,
# length and width of the play.
UNMAPPED = [('courtVolleyMouth', -45.27600, -23.57782, 0, 16, 8, 'beachvolleyball', 'sand')]

courts = []
for way in json.loads(Path(sys.argv[1]).read_text())['elements']:
    tags = way.get('tags', {})
    if tags.get('leisure') != 'pitch' or 'geometry' not in way:
        continue
    line = np.array([local(p['lon'], p['lat']) for p in way['geometry']])
    if np.allclose(line[0], line[-1]):
        line = line[:-1]
    middle = line.mean(0)
    # The long way is that of the longest side.
    sides = np.roll(line, -1, axis=0) - line
    long = sides[np.argmax(np.hypot(*sides.T))]
    turn = math.atan2(long[1], long[0])
    if (line[:, 0] * np.roll(line, -1, axis=0)[:, 1] - np.roll(line, -1, axis=0)[:, 0] * line[:, 1]).sum() < 0:
        line = line[::-1]
    lon, lat = west + middle[0] / WIDTH * lon_size, north - middle[1] / DEPTH * lat_size
    courts.append({'id': f'court{way["id"]}', 'model': 'court', 'lon': round(lon, 6), 'lat': round(lat, 6), 'from': 2001,
                   'line': np.round(line - middle, 2).tolist(), 'long': round(turn, 3), 'sport': tags.get('sport', 'multi'), 'surface': tags.get('surface', 'hard')})
for name, lon, lat, turn, long, wide, sport, surface in UNMAPPED:
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    line = [[round(u * long / 2 * c - w * wide / 2 * s, 2), round(u * long / 2 * s + w * wide / 2 * c, 2)] for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    courts.append({'id': name, 'model': 'court', 'lon': lon, 'lat': lat, 'from': 2001, 'line': line, 'long': round(math.radians(turn), 3), 'sport': sport, 'surface': surface})
palms = np.fromfile(city / 'palms.bin', '<u2').reshape(-1, 2) / 65535 * [WIDTH, DEPTH]
on = np.zeros(len(palms), bool)
for c in courts:
    middle = local(c['lon'], c['lat'])
    on |= Outline(np.array(c['line']) + middle).contains_points(palms, radius=-1.5) | Outline(np.array(c['line']) + middle).contains_points(palms, radius=1.5)
np.round(palms[~on] / [WIDTH, DEPTH] * 65535).astype('<u2').tofile(city / 'palms.bin')
meta['palms'] = int((~on).sum())
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
(city / 'courts.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(c) for c in courts) + '\n]\n')
print(len(courts), 'courts,', int(on.sum()), 'palms taken off them')
