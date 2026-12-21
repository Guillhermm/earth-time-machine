#!/bin/sh
# Renders the app icons from icon.svg and icons/maskable.svg. Needs rsvg-convert and ImageMagick.
set -e
cd "$(dirname "$0")/.."
rsvg-convert -w 192 icon.svg -o icons/icon-192.png
rsvg-convert -w 512 icon.svg -o icons/icon-512.png
rsvg-convert -w 192 icons/maskable.svg -o icons/maskable-192.png
rsvg-convert -w 512 icons/maskable.svg -o icons/maskable-512.png
# iOS rounds the corners itself, so it gets the full-bleed square.
rsvg-convert -w 180 icons/maskable.svg -o icons/apple-touch-icon.png
for size in 16 32 48; do rsvg-convert -w $size icon.svg -o /tmp/favicon-$size.png; done
magick /tmp/favicon-16.png /tmp/favicon-32.png /tmp/favicon-48.png favicon.ico
rm /tmp/favicon-16.png /tmp/favicon-32.png /tmp/favicon-48.png
