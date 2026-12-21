"""Build data/planet/ice.webp: where northern ice stood 21,000 years ago, longitude by latitude, 35 N to the pole.

Usage: python tools/build_ice.py <NADI-1 shapefile> <DATED-1 shapefile> <Gowan 2021 margin> <output file>
NADI-1 (21ka_cal_OPTIMAL, degrees) covers North America and DATED-1 (TS21_mc, polar equal area) Eurasia.
Greenland and Iceland, which the other two leave out, come from Gowan 2021 (PANGAEA.905800,
margins/North_America/20000.gmt, GMT text polygons in degrees), the time step nearest 21,000 years.
"""
import struct, sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

WIDE, SOUTH, FINE = 2048, 35, 4
TALL = round(WIDE * (90 - SOUTH) / 360)


def rings(path):
    raw = Path(path).read_bytes()
    at = 100
    while at < len(raw):
        size = struct.unpack('>i', raw[at + 4:at + 8])[0] * 2
        body = raw[at + 8:at + 8 + size]
        at += 8 + size
        if struct.unpack('<i', body[:4])[0] not in (5, 15, 25):
            continue
        parts, points = struct.unpack('<2i', body[36:44])
        starts = [*struct.unpack(f'<{parts}i', body[44:44 + 4 * parts]), points]
        xy = np.frombuffer(body, '<f8', points * 2, 44 + 4 * parts).reshape(-1, 2)
        yield [xy[a:b] for a, b in zip(starts, starts[1:])]


def paint(path, size, place):
    """Outer rings run clockwise and holes the other way."""
    sheet = Image.new('L', size)
    pen = ImageDraw.Draw(sheet)
    every = [ring for shape in rings(path) for ring in shape if len(ring) > 3]
    turn = [np.sum((r[1:, 0] - r[:-1, 0]) * (r[1:, 1] + r[:-1, 1])) for r in every]
    for wanted, ink in ((True, 255), (False, 0)):
        for ring, t in zip(every, turn):
            if (t > 0) == wanted:
                pen.polygon([tuple(p) for p in place(ring)], fill=ink)
    return np.asarray(sheet)


def margin(path, size, place):
    """GMT text polygons; Gowan's margins have no holes."""
    sheet = Image.new('L', size)
    pen = ImageDraw.Draw(sheet)
    ring = []
    for line in [*Path(path).read_text().splitlines(), '>']:
        if line.startswith(('>', '#')):
            if len(ring) > 3:
                pen.polygon([tuple(p) for p in place(np.array(ring))], fill=255)
            ring = []
        elif line.strip():
            ring.append([float(v) for v in line.split()[:2]])
    return np.asarray(sheet)


big = (WIDE * FINE, TALL * FINE)
degrees = lambda p: np.column_stack([(p[:, 0] + 180) / 360 * big[0], (90 - p[:, 1]) / (90 - SOUTH) * big[1]])
america = paint(sys.argv[1], big, degrees)

# Greenland and Iceland's side of Baffin Bay and Nares Strait.
SIDE_OF_ISLANDS = np.array([(-55, 55), (-60, 62), (-60.5, 68), (-66, 72), (-74, 75.5), (-74, 79), (-62, 82), (-62, 86), (-3, 86), (-9.5, 70), (-9.5, 62), (-30, 58)])
side = Image.new('L', big)
ImageDraw.Draw(side).polygon([tuple(p) for p in degrees(SIDE_OF_ISLANDS)], fill=255)
islands = np.minimum(margin(sys.argv[3], big, degrees), np.asarray(side))

REACH, SIDE = 6.2e6, 6200
eurasia = paint(sys.argv[2], (SIDE, SIDE), lambda p: np.column_stack([(p[:, 0] + REACH) / (2 * REACH) * SIDE, (REACH - p[:, 1]) / (2 * REACH) * SIDE]))
lon = np.radians((np.arange(big[0]) + 0.5) / big[0] * 360 - 180)
lat = np.radians(90 - (np.arange(big[1]) + 0.5) / big[1] * (90 - SOUTH))[:, None]
a, e2 = 6378137.0, 0.00669437999014
e, s = e2 ** 0.5, np.sin(lat)
q = lambda s: (1 - e2) * (s / (1 - e2 * s * s) - np.log((1 - e * s) / (1 + e * s)) / (2 * e))
away = a * np.sqrt(np.maximum(q(1.0) - q(s), 0))
col = np.clip((away * np.sin(lon) + REACH) / (2 * REACH) * SIDE, 0, SIDE - 1).astype(int)
row = np.clip((REACH + away * np.cos(lon)) / (2 * REACH) * SIDE, 0, SIDE - 1).astype(int)
both = np.maximum(np.maximum(america, islands), eurasia[row, col])
Image.fromarray(both).resize((WIDE, TALL), Image.BOX).save(sys.argv[4], quality=90, method=6)
print('share of the map', round(float((both > 0).mean()), 3), 'million km2', round(float(((both > 0) * np.cos(lat)).sum() * (np.pi * 2 / big[0]) * (np.radians(90 - SOUTH) / big[1]) * 6371 ** 2 / 1e6), 1))
