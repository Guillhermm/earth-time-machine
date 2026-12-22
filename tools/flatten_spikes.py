#!/usr/bin/env python3
"""Levels single cells of ground.bin where the surface model read a roof or a crown as ground, on lots where the street photos
show no rise: a correction by eye, not a measurement.
build_city.py calls it, and it runs alone on a built city too. A cell already at or under its height is left as it is."""
import json
from pathlib import Path

import numpy as np

# Longitude, latitude and height in decimeters of each, checked by eye against street photos. The height is that of the
# cells around it, written down so that the result does not depend on what else has touched them.
SPIKES = [(-45.27541, -23.57680, 20), (-45.27569, -23.57681, 18), (-45.27542, -23.57708, 19)]


def level(ground, west, east, south, north):
    rows, cols = ground.shape
    for lon, lat, height in SPIKES:
        cell = int((north - lat) / (north - south) * rows), int((lon - west) / (east - west) * cols)
        ground[cell] = min(ground[cell], height)


if __name__ == '__main__':
    city = Path(__file__).resolve().parent.parent / 'data/city/caraguatatuba'
    meta = json.loads((city / 'city.json').read_text())
    ground = np.fromfile(city / 'ground.bin', '<i2').reshape(meta['ground']['rows'], meta['ground']['cols'])
    level(ground, meta['west'], meta['east'], meta['south'], meta['north'])
    ground.tofile(city / 'ground.bin')
