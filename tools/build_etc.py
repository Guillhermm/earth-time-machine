"""Write ETC2 copies of the satellite pictures, for phones and tablets short of graphics memory.
Usage: python tools/build_etc.py <city folder>

Each <name>.webp of PICTURES gets a <name>.ktx beside it: KTX 1, COMPRESSED_RGB8_ETC2, every mipmap level down to 1 x 1,
at the full size of the picture. A GPU keeps ETC2 as it is, half a byte a pixel against the four an RGB picture takes once
decoded, so the light mode draws the full picture in an eighth of the memory. Needs pillow, numpy and etcpak; its decoder
crashes on macOS, so the result is checked in the browser rather than here.
"""
import struct, sys
from pathlib import Path

import etcpak
import numpy as np
from PIL import Image

PICTURES = ['today', 'before', 'y1975', 'y2000']
ETC2_RGB8, RGB = 0x9274, 0x1907


def level(image):
    """ETC2 blocks of one level; the encoder works on whole 4 x 4 blocks, so the edges are repeated out to them."""
    w, h = image.size
    pixels = np.asarray(image.convert('RGBA'))
    padded = np.pad(pixels, ((0, -h % 4), (0, -w % 4), (0, 0)), mode='edge')
    return etcpak.compress_etc2_rgb(padded.tobytes(), padded.shape[1], padded.shape[0])


def ktx(image):
    size = image.size
    w, h = size
    levels = []
    while True:
        levels.append(level(image))
        if w == 1 and h == 1:
            break
        w, h = max(1, w // 2), max(1, h // 2)
        image = image.resize((w, h), Image.BOX)
    head = b'\xabKTX 11\xbb\r\n\x1a\n' + struct.pack('<13I', 0x04030201, 0, 1, 0, ETC2_RGB8, RGB, *size, 0, 0, 1, len(levels), 0)
    return head + b''.join(struct.pack('<I', len(data)) + data for data in levels)


city = Path(sys.argv[1])
for name in PICTURES:
    picture = Image.open(city / f'{name}.webp').convert('RGB')
    data = ktx(picture)
    (city / f'{name}.ktx').write_bytes(data)
    print(f'{name}: {picture.width} x {picture.height}, {len(data) / 1e6:.2f} MB')
