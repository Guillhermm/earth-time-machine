"""Cut the NASA Blue Marble into the two images the planet uses.

Usage: python build_planet.py <world 5400x2700.jpg> <tile B2 21600x21600.jpg> <output_dir>

Both come from Blue Marble: Next Generation, topography and bathymetry, September 2004.
Tile B2 covers 90 W to 0 and the equator to 90 S, at 240 pixels per degree.
"""
import json
import sys

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
REGION = {"west": -51, "east": -40, "south": -29, "north": -18}


def main():
    world, tile, out = sys.argv[1:4]
    Image.open(world).convert("RGB").resize((4096, 2048), Image.LANCZOS).save(f"{out}/world.webp", quality=84, method=5)
    box = [(REGION["west"] + 90) * 240, -REGION["north"] * 240, (REGION["east"] + 90) * 240, -REGION["south"] * 240]
    Image.open(tile).convert("RGB").crop(box).resize((2048, 2048), Image.LANCZOS).save(f"{out}/region.webp", quality=82, method=5)
    with open(f"{out}/region.json", "w") as f:
        json.dump(REGION, f)
        f.write("\n")


if __name__ == "__main__":
    main()
