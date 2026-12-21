# The city model

[README](../README.md) · [Shared code](shared.md) · [Planet](planet.md) · [City](city.md) · [Data pipeline](data-pipeline.md) · [Deploy](deploy.md)

| File | Job |
|---|---|
| `src/city/timeline.js` | The times on offer and the blend between them |
| `src/city/relief.js`, `src/city/relief-worker.js` | Invented ground for the times whose relief nobody has measured, shaped in a worker so the arrival flight does not stall |
| `src/city/swell.js`, `src/city/swell-worker.js` | When each wave crest reaches each point of the bay, and how sheltered it is, computed once in the background |
| `src/city/palms.js` | Where the beach palms stand and the shape of one |
| `src/city/trees.js` | The shape of the broad-leaved trees, the drawings of their leaves, and the places where none may stand |
| `src/city/shapes.js` | Boxes, rods, balls, bent sheets and cut-out fronts that the models are made of |
| `src/city/landmarks.js` | The main church, the squares, the pedestrian street, the monuments, the seafront of the Centro (walks, median, lamp posts, the roof of the Praça da Cultura) and that of Martim de Sá (walk, square with the sail sculpture and kiosk), modeled one by one, the coconut palms set in rows, the groves whose trees are listed one by one, such as the woods by the Rio Tabatinga, and the granite ledge on its bank |
| `src/city/beach.js` | The shape of umbrellas, tables and people, and leaving out those that fall where a landmark keeps the ground clear |
| `src/city/boats.js` | The boats moored in the bay, each in a fine make for near and a light one for far |
| `src/city/rocks.js` | Where the rocks of the shore lie and the ball they are cut from |
| `data/city/caraguatatuba/water.webp`, `streams.bin`, `bridges.bin` | The waterline at 8 m, the rivers and their bridges, made by `tools/build_water.py` |
| `src/city/cull.js` | Leaves out what the camera cannot see and draws shared corners once |
| `src/city/camera.js` | Gaze, limits, flights between places, and the ground under the pointer that drags and zoom hold on to |
| `src/city/scene.js`, `src/city/shaders.js`, `src/city/landmark-worker.js` | Ground, water, buildings, streets, plants and dinosaurs in WebGL 2. The scene is built in steps that let the loading bar move: the shaders compile on the driver's own threads where it can, and the landmarks are shaped in a worker meanwhile. Before the arrival flight a few views along it are drawn under the cover, so the driver's first-time setup does not stall it, and one frame is timed to its last pixel to pick the resolution, which then holds until the flight is over; the swell goes to the GPU in bands of rows, one band a frame |
| `src/city/streams.js` | Gives each stretch of river the two stretches before and the two after it, so neighbors draw the same water where they overlap |
| `src/city/main.js`, `src/city/strings.js` | Controls and text, in Portuguese and English |
| `data/city/caraguatatuba/beach.bin` | Boats where a satellite saw them, umbrellas and people by rule, made by `tools/build_beach.py` |
| `data/city/caraguatatuba/walls.bin`, `gates.json` | Walls, hedges and gates of the gated communities, made by `tools/build_gates.py` |
| `data/city/caraguatatuba/pools.json`, `lawn.webp`, `palms.bin` | Swimming pools, lawns and coconut palms of Tabatinga and the terrace on its headland, made by `tools/build_tabatinga.py`, which also puts the mapped houses of Costa Verde in place |
| `data/city/caraguatatuba/` | Ground, buildings, streets, growth and colors, made by `tools/build_city.py`, and the ground of 1975 and 2000, made by `tools/build_years.py`, the buildings on the Tabatinga headland, put right by `tools/build_landmarks.py`, and the rocky shore, made by `tools/build_shore.py`; `views.json` and `landmarks.json`, with the place, heading and years of each landmark, are written by hand, except the walks and medians of the seafront, and the walk, square and coconut grove of Martim de Sá, which `tools/build_seafront.py` lays from the street map, and the woods and the granite ledge by the Rio Tabatinga, which `tools/build_bank_woods.py` lays between the river and the road and along the foot of the headland |

Up close, fronts are worked out per pixel from the size of each building: windows, doors, shops and balconies are holes the view goes into, so they have depth without extra triangles or images. Buildings within 500 m also get eaves, parapets, machine rooms and water tanks. Shadows on the ground are the same shapes flattened along the sunlight, and they do not climb walls. None of this copies a real front, except for the main church, modeled after photos.

One wind moves the city: the same gusts cross the trees, ruffle the water and go with the clouds, whose shadows fall on the ground. Waves follow the eikonal equation over the measured seabed, so their crests turn toward each beach and wrap around islands. Close to the viewer the sea is a real surface that rises and falls with them, and closed bays get less of it. On sand each crest runs up the beach as a sheet that slows down, then the sea draws it back, thinner and see-through, carrying streaks of foam, while the next crests keep coming; the sand it leaves is dark and shiny for a few seconds and the highest reach keeps a thin line of foam. Where the shore is rock each crest comes back, as in a mirror, climbs the boulders, drains off them and throws spray. The wave height is shading, not geometry. With reduced motion on, everything stands still.

The ground has one point every 28 m, too coarse for a waterline, so the shore and the wide rivers are drawn per pixel from `water.webp`, a map of distances. Narrower rivers are strips laid over the ground, which is lowered to meet them so that water never climbs. Each strip knows its neighbors and draws the river as a smooth curve through the mapped points, since the map's corners are not the river's; it finds where the eye's ray meets the water, so the strips agree where they overlap. The water drifts with the current, mirrors the sky and the woods of the bank, and shows the sandy bed through its tea color where it is shallow. At each mouth the sea goes up the river in a funnel and the strip fades into it.

Known limits: the width of most rivers is an estimate, and their banks are flat; building heights are a satellite estimate, capped at 60 m; footprints that merge a whole block are cut into regular lots; fronts, sidewalks, trees, palms, people, umbrellas, the shape of each rock and the forest floor up close are illustration. From 66 million years back the relief is invented and the card says so.
