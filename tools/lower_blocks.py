#!/usr/bin/env python3
"""Lowers blocks of buildings.bin estimated far taller than the street photos allow: a correction by eye, not a measurement.
build_city.py calls it, and it runs alone on a built city too."""
import json
from pathlib import Path

import numpy as np

# Longitude, latitude and height in meters. Behind Rua Serafim Marquês, 123 to 181 m from its end: estimated at 23 to 34 m,
# where the frames of February 2021 show nothing taller than a few floors.
BLOCKS = [(-45.275225, -23.574248, 11.0), (-45.274810, -23.574382, 11.5), (-45.275445, -23.574395, 6.2),
          (-45.275523, -23.574456, 5.8), (-45.275167, -23.574331, 4.2), (-45.275323, -23.574658, 6.0)]
# Behind the east side of Rua João Manoel, south of Rua Fábio de Oliveira, where the frames of February 2021 show only
# sky and hill over the fronts: estimated at 5.5 to 13 m.
JOAO_MANOEL = [(-45.274175, -23.573373, 3.2), (-45.274454, -23.573225, 3.8), (-45.274307, -23.573238, 3.4), (-45.274161, -23.573251, 4.4),
               (-45.274444, -23.573104, 3.0), (-45.274297, -23.573117, 3.6), (-45.274151, -23.573129, 4.2),
               (-45.274429, -23.572982, 3.1), (-45.274283, -23.572995, 3.5), (-45.274136, -23.573008, 4.0)]
# Only an estimate this tall is wrong there, so that a second run, or a low neighbor, is left alone.
TALL = 16.0
LOW = 5.0


def lower(table, west, east, south, north):
    across = (east - west) * 111320 * np.cos(np.radians((south + north) / 2))
    deep = (north - south) * 110760
    x, z = table[:, 0] / 65535 * across, table[:, 1] / 65535 * deep
    for lon, lat, height, over in [(*b, TALL) for b in BLOCKS] + [(*b, LOW) for b in JOAO_MANOEL]:
        away = np.hypot(x - (lon - west) / (east - west) * across, z - (north - lat) / (north - south) * deep)
        # Later steps of the build trim and shift footprints by a few meters.
        table[(away < 6) & (table[:, 5] > over * 100), 5] = round(height * 100)


if __name__ == '__main__':
    city = Path(__file__).resolve().parent.parent / 'data/city/caraguatatuba'
    meta = json.loads((city / 'city.json').read_text())
    table = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8)
    lower(table, meta['west'], meta['east'], meta['south'], meta['north'])
    table.tofile(city / 'buildings.bin')
