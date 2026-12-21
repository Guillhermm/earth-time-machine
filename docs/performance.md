# Performance and quality by device

What the city draws on each kind of device, and a measured baseline to compare later versions against. The code that decides it
is in `src/city/main.js` (the mode and the pictures), `src/city/scene.js` (antialiasing and pace) and `src/pace.js` (resolution).

## Modes

| | Normal | Light 1 | Light 2 |
|---|---|---|---|
| When | 4 GB or more, or a browser that does not report its memory (Safari, Firefox) | Under 4 GB (`navigator.deviceMemory`), or after a first WebGL context loss while the city opens | A second loss while the city opens |
| Resolution, pixels per CSS pixel | The screen's density, at most 1.5; drops by steps of 20% down to 0.9 when frames run slow | 0.6, fixed | 0.4, fixed |
| Antialiasing | On | Off | Off |
| Today and the land before the city | WebP, full size, 3264 × 2328 (about 10 m per pixel) | ETC2 at full size where the GPU takes it, otherwise WebP at half size | As Light 1 |
| 1975 and 2000 | Full size, 1632 × 1164 | Full size, ETC2 or WebP | As Light 1 |
| Water map | Full size | Half size | Half size |
| Past grounds load | All while the city opens | When the timeline heads for them; it waits until they are on the GPU | As Light 1 |
| Ground pictures on the GPU | About 100 MB | About 5 MB opening on today with ETC2, 13 MB with every time; 10 to 40 MB with WebP | As Light 1 |
| Data downloaded to open on today | 6.2 MB | 9.2 MB with ETC2 (today.ktx alone is 5.1 MB), 5.1 MB with WebP | As Light 1 |

The resolution never rises again within a visit. The light mode is kept in `sessionStorage`, so it lasts until the tab closes.
GPU memory is worked out from the picture sizes (RGB stored as four bytes a pixel, a third more for mipmaps), not measured.
ETC2 differs from the WebP by a PSNR (peak signal-to-noise ratio) of 37 to 39 dB, about 3 levels in 255 on average, measured
by decoding both on the GPU.

## Devices

| Device | Mode | Resolution |
|---|---|---|
| Mac with a Retina screen | Normal | 1.5 |
| Ordinary 1080p monitor | Normal | 1.0 |
| Android phone, 4 GB or more | Normal | 1.5 |
| iPhone, iPad | Normal until a loss | 1.5 |
| Android phone under 4 GB | Light 1 | 0.6 |
| Android 10 tablet, Mali-T860, 2 GB | Light 1, Light 2 after a loss | 0.6, then 0.4 |

## Baseline, 2026-12-21, commit 43ecd71

MacBook Air M1, 8 GB. Chrome driven through the DevTools protocol, viewport 1400 × 800 at density 2, local server, warm
cache. Frame times are the gaps between `requestAnimationFrame` calls over 4 s, after 4 s of settling at each view, so 16.7 ms
is the 60 Hz ceiling. The three views are the opening view over the whole city (15.5 km away), the Tabatinga mouth from 900 m,
and the same spot from 14 m.

| Mode | Opens in | Resolution reached | Whole city, median / p95 | Tabatinga 900 m | Tabatinga 14 m |
|---|---|---|---|---|---|
| Normal | 10.5 s | 0.9 | 33.4 / 83.5 ms | 32.6 / 66.4 ms | 32.9 / 50.5 ms |
| Light 1 | 8.5 s | 0.6 | 17.5 / 67.0 ms | 16.8 / 66.2 ms | 50.0 / 133.7 ms |
| Light 2 | 8.8 s | 0.4 | 16.7 / 17.4 ms | 16.8 / 50.4 ms | 34.2 / 116.3 ms |

The normal mode starts at 1.5 here and the timed first frames bring it down to 0.9, so this browser draws about 30 frames a
second at 2520 × 1440. A Chrome window on the same Mac draws faster than this automated one; compare a new run with this table
only on the same setup. Near the ground the light modes are no faster than the normal one: there the cost is in the number of
things drawn, not in the pixels, so a lower resolution does not help.

To repeat the run, set `sessionStorage['earth-time-machine-light']` to nothing, `1` or `2`, reload, wait for the loading cover
to go, then time the frames at the three views above. Add a dated row with its commit to this table rather than replacing the
baseline.
