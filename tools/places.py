"""Where a point of the city lies on the UTM 23S grid of the satellite images, and how the mapped rivers end."""
import numpy as np

# The last stretch of a river beyond OpenStreetMap, lon and lat. The Tabatinga follows the woods and then turns west over
# the flat that the tide leaves wet, as in the Sentinel-2 images of 2025 and 2026.
MOUTHS = {'Rio Tabatinga': [(-45.27637, -23.57842), (-45.27663, -23.57866), (-45.2769, -23.57874), (-45.2772, -23.57878), (-45.2775, -23.5788), (-45.2781, -23.57878)]}
# How wide a river grows over its last meters, from photos taken at the mouth: people wading the Tabatinga there give its
# scale, about 16 m between the woods and the sand. Meters wide at the sea, and over how many meters it widens to that.
WIDENS = {'Rio Tabatinga': (16, 250)}


def wide_at(name, wide, left):
    """The width of a river that has `left` meters still to run to its end."""
    if name not in WIDENS:
        return wide
    mouth, over = WIDENS[name]
    k = np.clip(1 - np.asarray(left, float) / over, 0, 1)
    return wide + (mouth - wide) * k * k * (3 - 2 * k)


def utm(lon, lat):
    a, f = 6378137.0, 1 / 298.257223563
    e2 = f * (2 - f)
    ep = e2 / (1 - e2)
    p, l = np.radians(lat), np.radians(lon + 45)
    n = a / np.sqrt(1 - e2 * np.sin(p) ** 2)
    t, c, q = np.tan(p) ** 2, ep * np.cos(p) ** 2, l * np.cos(p)
    m = a * ((1 - e2 / 4 - 3 * e2**2 / 64) * p - (3 * e2 / 8 + 3 * e2**2 / 32) * np.sin(2 * p) + 15 * e2**2 / 256 * np.sin(4 * p))
    x = 500000 + 0.9996 * n * (q + (1 - t + c) * q**3 / 6)
    y = 1e7 + 0.9996 * (m + n * np.tan(p) * (q**2 / 2 + (5 - t + 9 * c) * q**4 / 24))
    return x, y
