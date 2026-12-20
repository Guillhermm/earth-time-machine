"""Where a point of the city lies on the UTM 23S grid of the satellite images."""
import numpy as np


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
