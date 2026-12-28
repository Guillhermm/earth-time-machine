# Performance and quality by device

What the city draws on each kind of device, and a measured baseline to compare later versions against. The code that decides it
is in `src/city/main.js` (the mode and the pictures), `src/city/scene.js` (antialiasing and pace), `src/pace.js` (resolution
and detail steps) and `src/city/budget.js` (how far near detail reaches).

## Modes

| | Normal | Light 1 | Light 2 |
|---|---|---|---|
| When | 4 GB or more, or a browser that does not report its memory (Safari, Firefox) | Under 4 GB (`navigator.deviceMemory`), or after a first WebGL context loss while the city opens | A second loss while the city opens |
| Resolution, pixels per CSS pixel | The screen's density, at most 1.5. While the camera moves it drops by steps of 20% down to 0.9 when frames run slow; at rest it goes back up | 0.6, fixed | 0.4, fixed |
| Antialiasing | On | Off | Off |
| Today and the land before the city | WebP, full size, 3264 × 2328 (about 10 m per pixel) | ETC2 at full size where the GPU takes it, otherwise WebP at half size | As Light 1 |
| 1975 and 2000 | Full size, 1632 × 1164 | Full size, ETC2 or WebP | As Light 1 |
| Water map | Full size | Half size | Half size |
| Near detail (`src/city/budget.js`) | Detailed trees to 64 m, leafy trees to 165 m, fine rocks to 130 m, rich buildings to 500 m, sun shadows from 900 m down, from five 2048 maps (40 MB) and two ground pictures (18 MB); light 1 two 1024 maps (4 MB) and smaller pictures (4.5 MB) | Every distance at 70% | At 50%, and no sun shadows |
| Giving up detail while the camera moves | Three steps, once the resolution is at 0.9 and frames still average over 45 ms: distances at 70%, then at 50%, then no sun shadows. All back at rest | One step, to the Light 2 detail, and it does not come back | None left to give up |
| Past grounds load | All while the city opens | When the timeline heads for them; it waits until they are on the GPU | As Light 1 |
| Ground pictures on the GPU | About 100 MB | About 5 MB opening on today with ETC2, 13 MB with every time; 10 to 40 MB with WebP | As Light 1 |
| Data downloaded to open on today | 6.2 MB | 9.2 MB with ETC2 (today.ktx alone is 5.1 MB), 5.1 MB with WebP | As Light 1 |

Frames between 25 and 45 ms lower only the resolution, so a large screen that merely misses 60 frames a second keeps its detail.
In the normal mode, on the city and the planet alike:

- **At rest.** After 400 ms with no movement of the camera, no flight and no change of time, the picture is drawn with all the
  resolution and detail, whatever moving frames lost, as long as a frame stays under 120 ms (about 8 a second). Past that the
  resolution drops first, down to 0.9, and only then detail.
- **Moving.** The first moving frame goes back to the resolution and detail that keep the movement smooth.
- **Recovery.** What moving frames lost comes back after 4 s of comfortable frames, one step at a time: detail at an average
  under 34 ms (it is lost past 45), then resolution under 22 ms. What a picture at rest lost comes back under 70 ms. A step
  lost again within 15 s doubles the next wait, up to 4 minutes, so a machine on the edge settles. A screen capped at 30 frames
  a second (low power mode) gets back detail but not moving resolution.
- **At the opening**, the resolution drops a step only when three timed frames in a row are all late.

iPhones, iPads, Android phones with 4 GB or more and computers all run the normal mode, so all of the above applies to them.
The light modes, for devices short of memory or after a lost context, keep their fixed resolution, moving or not, and take back
nothing.

Memory is saved apart from that. An iPhone does not report its memory, so it is told by its form (touch, coarse pointer, a
screen side under 500 CSS pixels) and keeps the normal mode's resolution, antialiasing, shade and reach, with its pictures as
the light modes take them: ETC2, the water map at half size, and the past grounds fetched when the time heads for them. The two frames after each
of those goes up are not counted by the pace, in any mode.

A change of resolution draws into a part of the canvas, from its bottom left corner, that a CSS transform stretches over the
screen (`fit` in `src/pace.js`). The canvas is only made again when the window changes: doing it on every stop and start
stalled for 0.1 to 0.2 s while the GPU drained its queue. On the MacBook Air M1, timed to the last pixel at the ramp and in
Rua Raimundo Muniz, the first frame after a change takes within 2 ms of a steady one. The frames already queued still cost
what they did, so while a frame at rest takes over 50 ms the city gives the GPU one at a time (a fence after each), and a
movement waits for one still frame at most. Below that they queue as usual, and the first 0.3 s of a movement or less runs at
the pace of the still picture.

The light mode is kept in `sessionStorage`, so it lasts until the tab closes.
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
cache. The frame times in this table date from before the sharp picture at rest; a view held still is now drawn at 1.5. Frame times are the gaps between `requestAnimationFrame` calls over 4 s, after 4 s of settling at each view, so 16.7 ms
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

## Measuring

`node tools/measure.mjs` opens Chrome by itself, without a window, at 1400 × 800 and density 2, measures four fixed views in
the three modes (the three above and a fourth inside the headland forest, 14 m up), and compares the result with `test/performance-baseline.json`. It exits with 1 when the draw calls or the
triangles of a view, or of one step of the frame, grew by more than a tenth; `--save` makes the run the new baseline, and
`--modes 0` measures the normal mode alone. Run it before committing a change to what the city draws, and save the baseline
with the commit when the growth is meant. `--shots <folder>` saves a picture of each view, motion stilled, and `--root <folder>`
measures another copy of the site, such as a `git worktree` of an older commit: together they show whether a change altered
the picture, pixel by pixel. It serves the site itself and hands the page a hook to place the camera; the hook is
written into `src/city/main.js` as it is served, so it never ships. Pictures come back from the page in slices, because Node's
WebSocket drops a reply over 4 MiB; a lost connection, or 120 s without a reply, ends the run with an error.

Only the draws are judged. They are the same on any machine and from one run to the next, while times on a laptop swing with
its clock, its heat and whatever else is running: two runs minutes apart gave the same step 0 ms and 15 ms. The tool prints the
whole frame's time and each step's CPU time for reference. It does not time the steps on the GPU: Apple's GPUs, like the Mali
in phones, draw by tiles and paint all of a frame's draws together at its end, so a step has no time of its own there.

## What the frame is made of, 2026-12-21

From the saved baseline, normal mode. The CPU spends 1 to 4 ms on a frame, so the cost is on the GPU.

| View | Calls | Triangles | Largest steps by triangles |
|---|---|---|---|
| Whole city | 869 | 1.51 M | buildings 1.06 M in 789 calls, sea and ground 0.22 M |
| Tabatinga 900 m | 249 | 1.53 M | trees and palms 0.87 M, sea and ground 0.30 M |
| Tabatinga 14 m | 722 | 3.35 M | trees and palms 1.03 M, shadows 0.71 M, buildings 0.47 M, sea and ground 0.45 M, rocks 0.37 M |
| Headland forest 14 m | 246 | 2.84 M | trees and palms 1.63 M, shadows 0.69 M |

The light modes draw the same triangles near the ground, which is why a lower resolution does not make them faster there.
The table above predates the sun maps, so its shadow step no longer exists. The four maps of what stays put are cached: a still view redraws none of them, and a moving one at most one a frame (the four together are about 330 calls and 3 M triangles). The fifth, of the strollers and boats, which never stand still, is drawn on every frame, still view or not, in the normal mode below 60 m over the ground: 7 calls and 0.02 M triangles at Tabatinga 14 m, plus clearing and storing its 2048 texel square.

## Changes and what they bought

| Date | Change | Picture | Effect |
|---|---|---|---|
| 2026-12-23 | Cached sun depth maps replace the flattened shadow pass | Shadows on walls and objects, dappled under leaves | Six eye-height views: 341 to 654 calls → 256 to 568, 2.80 to 3.94 M triangles → 1.86 to 2.76 M |
| 2026-12-21 | The fine rock mesh is drawn only for the rocks within reach, picked out of their blocks each frame, instead of for every rock of a block within reach | Identical, pixel by pixel, in all four views | Tabatinga 14 m: rocks 0.72 M → 0.37 M triangles |
| 2026-12-21 | The light modes bring the coarser near things in sooner, with tree grids sized to their rings; the second drops the shadows | Normal mode identical; in the light modes trees past about 45 m (light 1) or 32 m (light 2) are the coarser ones | Tabatinga 14 m: 3.25 M → 2.86 M (light 1), 2.22 M (light 2); forest 14 m: 2.74 M → 2.16 M, 1.67 M |
| 2026-12-21 | Any device, not only those in a light mode, gives up near detail while running, once the resolution is at its floor and frames still average over 45 ms | Unchanged on a device that keeps above about 22 frames a second | Forest 14 m with frames held at 60 ms: 2.74 M → 1.67 M |
| 2026-12-21 | Understory of saplings and shrubs within 36 m under a forest (25 m in light 1, 18 m in light 2), not in the shadows | The forest stops looking like a park: litter floor, young trees between the trunks | Tabatinga 14 m: 3.25 M → 3.35 M, 16 more calls; forest 14 m: 2.74 M → 2.84 M; light 2 forest 1.67 M → 1.70 M |
| 2026-12-21, tried and undone | Smaller grid parts for the near trees, so whole parts fall outside the ring | Identical | 0.18 M fewer triangles for 153 more draw calls; not worth it on phones, where each call costs the driver |
| 2026-12-21, tried and undone | The coarser crown for the shadows of the near trees | Visibly different shadows under the trees | Forest 14 m: 0.13 M fewer triangles |
| 2026-12-23 | The walls of the modeled streets lay their depth before the ground, and only their leaf card triangles are drawn by the program that discards | Identical | Rua Raimundo Muniz at 1400 × 800, density 2: about 28.9 → 24.4 ms, for 0.2 M more triangles |
| 2026-12-24 | The modeled streets are shaped only around the visitor and freed when far (`streets.js`) | Identical once a street is in; one that arrives in view dissolves in | Safari engine, 1280 × 800 at density 2, opening view: 707 → 582 MB, peak 1264 → 1083 MB, one run each |
| 2026-12-27 | The street landed on is shaped and put on the card first, a worker takes the next street as soon as it answers, several small ones go up in one frame, and the dissolve takes 0.4 s instead of 0.6 | Identical once a street is in | Jump from the opening view to Rua Raimundo Muniz, Chrome at 1400 × 800, density 2: the 23 streets within 25 m of the point are in after 1.1 s instead of 1.8 to 1.9 s, all 70 after 3.0 s instead of 3.6 to 3.9 s |
| 2026-12-27 | Loose ground is solid where its cover is full and discards only at its rim; solid surfaces are seen through a program with no discard | Identical | Not measured in this form |

## Planned: pictures in tiles of space and time

Not built. The whole city fits one 3264 × 2328 picture at Sentinel-2's 10 m per pixel, so tiles would buy nothing yet; they are
for when a source finer than that is added, which first needs an open source whose license allows a derived model.

- A coarse picture of the whole city stays on the GPU, as now. A finer window follows the camera: one texture of fixed size,
  updated tile by tile with `texSubImage2D` as the camera moves (a clipmap with wrap-around addressing), so memory stays the
  same whatever the size of the source.
- Tiles are addressed by position, level and time. A time stores only the tiles that differ from the time before it, and a
  missing tile is read from the nearest time that has it.
- Moving along the timeline blends two times at most, so at most two windows are ever resident, and the next time's tiles
  inside the view are fetched while the current one is shown.
- The budget of `src/city/budget.js` decides the window's size and level for each device, as it decides how far near detail
  reaches now.

Ready to start when a finer source is chosen: the tool, the baseline and the pixel comparison above are what it will be judged
by.
