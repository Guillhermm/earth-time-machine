# Earth Time Machine

The Earth in 3D, through time, with one real place you can go into: Caraguatatuba, on the coast of São Paulo. Turn the planet, take it from today back to 4.5 billion years ago and watch the continents move, then click Caraguatatuba to land there at that same time.

Inside, fly over the whole city or stand on its beaches, and take the city back as well: it shrinks, the forest returns, the sea leaves, and then mountains, lava, desert and ice take its place.

Search finds cities, continents, neighborhoods and moments. A city with no 3D model yet is still shown on the globe, where it was at each time. At every time, "How we know" lists each claim on screen as evidence, reconstruction, hypothesis or illustration, with how it was dated and the source.

Status: prototype, one city in 3D, English and Portuguese. Spanish, German and French are planned.

Cities can be pinned to the globe from search, one by one or all at once. Pinned cities lead the list, and when names would cover each other only the more important one is written. Caraguatatuba starts pinned; while it is unpinned, clicking its region does not enter the city. Pins stay in this browser's local storage and are not part of shared links.

`/` opens the planet and `/city.html` the city. They pass each other the time, the language and the destination in the address: `?time=pangaea&lang=pt`; without `lang=pt` they open in English, plus `place` or `continent` for the planet and `spot` for the city.

## Where the idea came from

The idea came from a conversation between Guilherme Almeida Zeni and his friend Kaue Melo about the philosophy of science: what a hypothesis is, and what happens when science is treated as absolute truth that cannot be questioned, when hypotheses so often carry what people already believe. They used geology as the object of that discussion. That is why each claim on screen says whether it is evidence, reconstruction, hypothesis or illustration.

## Run

```sh
npm start   # http://127.0.0.1:8444
npm test
```

No build step and no dependencies. It needs Node 24 for the tests, Python 3 for the local server and a browser with WebGL 2.

## What both pages share

| File | Job |
|---|---|
| `src/shell.js`, `src/shell-strings.js`, `styles/app.css` | Search, timeline, evidence panel, help, buttons, the credit line at the foot of both pages and the licenses in the credits panel |
| `src/search.js` | What can be found, and how it is matched. Nothing is sent anywhere |
| `src/pace.js` | Lowers the resolution when frames take too long |
| `src/evidence.js` | The claims behind each time, their level, how they were dated and their source |
| `src/pins.js` | Which cities are pinned to the globe, and which names fit. The city page does not use it |
| `src/places.js`, `data/places.json` | The cities on offer, and where each one was every 5 million years, made by `tools/build-places.mjs` |
| `src/address.js` | What the planet and the city hand each other |
| `src/context.js` | Cancels a lost WebGL context and reloads the page when the browser restores it |
| `icons.svg`, `icon.svg` | Icons |
| `404.html` | The page Vercel serves for an address that does not exist |
| `robots.txt` | Lets crawlers in, keeps them out of `data/` |

## The planet

| File | Job |
|---|---|
| `src/planet/timeline.js` | The times on offer, and which city time each one opens |
| `src/planet/camera.js` | Turning, zooming, flying and finding the point under the cursor |
| `src/planet/scene.js`, `src/planet/shaders.js` | The globe in WebGL 2: today's image, the maps of the past, ice, lava, clouds and air |
| `src/planet/main.js`, `src/planet/strings.js` | Movement and text, in Portuguese and English |
| `src/globe.js`, `src/track.js` | Shader helpers, and a position through time |
| `data/elevation/` | One elevation map every 5 million years, back to 540 million |
| `data/planet/` | Today's images, made by `tools/build_planet.py`, the northern ice of 21,000 years ago, made by `tools/build_ice.py`, the average wind, made by `tools/build_wind.py`, and the path of each continent, made by `tools/build-continents.mjs` |

The clouds are noise carried by the wind map, traced back in four steps per pixel. Wind would tear a single pattern apart, so two take turns. With reduced motion on, they stand still.

Known limits: the maps of the past have one point every 28 km or so and one map every 5 million years, with a blend in between; before 540 million years ago there is no map and the globe is invented. Plants, deserts, clouds and the outline of the older ice are illustration.

## The city model

| File | Job |
|---|---|
| `src/city/timeline.js` | The times on offer and the blend between them |
| `src/city/relief.js` | Invented ground for the times whose relief nobody has measured |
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
| `src/city/scene.js`, `src/city/shaders.js` | Ground, water, buildings, streets, plants and dinosaurs in WebGL 2 |
| `src/city/streams.js` | Gives each stretch of river the two stretches before and the two after it, so neighbors draw the same water where they overlap |
| `src/city/main.js`, `src/city/strings.js` | Controls and text, in Portuguese and English |
| `data/city/caraguatatuba/beach.bin` | Boats where a satellite saw them, umbrellas and people by rule, made by `tools/build_beach.py` |
| `data/city/caraguatatuba/walls.bin`, `gates.json` | Walls, hedges and gates of the gated communities, made by `tools/build_gates.py` |
| `data/city/caraguatatuba/pools.json`, `lawn.webp`, `palms.bin` | Swimming pools, lawns and coconut palms of Tabatinga and the terrace on its headland, made by `tools/build_tabatinga.py`, which also puts the mapped houses of Costa Verde in place |
| `data/city/caraguatatuba/` | Ground, buildings, streets, growth and colors, made by `tools/build_city.py`, and the ground of 1975 and 2000, made by `tools/build_years.py`, the buildings on the Tabatinga headland, put right by `tools/build_landmarks.py`, and the rocky shore, made by `tools/build_shore.py`; `views.json` and `landmarks.json`, with the place, heading and years of each landmark, are written by hand, except the walks and medians of the seafront, and the walk, square and coconut grove of Martim de Sá, which `tools/build_seafront.py` lays from the street map, and the woods and the granite ledge by the Rio Tabatinga, which `tools/build_bank_woods.py` lays between the river and the road and along the foot of the headland |

`python tools/build_city.py <sources> data/city/caraguatatuba` rebuilds the data. `tools/build_years.py`, `tools/build_water.py`, `tools/build_landmarks.py`, `tools/build_shore.py`, `tools/build_beach.py`, `tools/build_seafront.py <roads.json> data/city/caraguatatuba` and `tools/build_monuments.py` run after it, in this order, and then `python tools/build_gates.py <gated.json> <roads.json> data/city/caraguatatuba`. `python tools/build_tabatinga.py <tabatinga.json> data/city/caraguatatuba` comes once, right after it, then `python tools/tidy_buildings.py data/city/caraguatatuba` and `python tools/build_bank_woods.py <near.json> data/city/caraguatatuba`. `build_monuments.py` clears the guessed buildings from where the landmarks stand, along the walks and medians too, and levels the hilltop. `tidy_buildings.py` goes after every script that writes `buildings.bin`: it leaves out footprints standing in a river, reaching more than 1.5 m into a street or covering a larger neighbor, and pushes back those that only graze a street. The first run took 88,660 buildings down to 71,432; a second run changes nothing. Each script lists the files it expects. They need `numpy`, `scipy` and `pillow`, and `build_gates.py` also `matplotlib`.

Up close, fronts are worked out per pixel from the size of each building: windows, doors, shops and balconies are holes the view goes into, so they have depth without extra triangles or images. Buildings within 500 m also get eaves, parapets, machine rooms and water tanks. Shadows on the ground are the same shapes flattened along the sunlight, and they do not climb walls. None of this copies a real front, except for the main church, modeled after photos.

One wind moves the city: the same gusts cross the trees, ruffle the water and go with the clouds, whose shadows fall on the ground. Waves follow the eikonal equation over the measured seabed, so their crests turn toward each beach and wrap around islands. Close to the viewer the sea is a real surface that rises and falls with them, and closed bays get less of it. Where the shore is rock each crest comes back, as in a mirror, climbs the boulders, drains off them and throws spray. The wave height is shading, not geometry. With reduced motion on, everything stands still.

The ground has one point every 28 m, too coarse for a waterline, so the shore and the wide rivers are drawn per pixel from `water.webp`, a map of distances. Narrower rivers are strips laid over the ground, which is lowered to meet them so that water never climbs. Each strip knows its neighbors and draws the river as a smooth curve through the mapped points, since the map's corners are not the river's; it finds where the eye's ray meets the water, so the strips agree where they overlap. The water drifts with the current, mirrors the sky and the woods of the bank, and shows the sandy bed through its tea color where it is shallow. At each mouth the sea goes up the river in a funnel and the strip fades into it.

Known limits: the width of most rivers is an estimate, and their banks are flat; building heights are a satellite estimate, capped at 60 m; footprints that merge a whole block are cut into regular lots; fronts, sidewalks, trees, palms, people, umbrellas, the shape of each rock and the forest floor up close are illustration. From 66 million years back the relief is invented and the card says so.

## Adding a place to search

Add it to `src/places.js`, then run `node tools/build-places.mjs > data/places.json`, which asks the GPlates Web Service for its positions.

`tools/build_elevation.py` rebuilds the maps from the 6-minute archive. The Python tools need `numpy`, `h5py` and `pillow`.

## What is real and what is not

`src/evidence.js` answers that claim by claim, and the tests require a source for everything called evidence. Radiocarbon is never cited beyond 50,000 years. The city model starts from measured ground. Data sources, wider support and open checks are in [SOURCES.md](SOURCES.md).

## Deploy

A static site on Vercel, with no build step: the repository root is the output. `vercel.json` sets the response headers (Content-Security-Policy with `frame-ancestors 'none'`, HSTS, `nosniff`, referrer and permissions policies) and the cache. `sitemap.xml` is left out of that rule and gets its own policy, `default-src 'none'` with inline styles and `data:` images allowed, because the browser's XML viewer draws its tree with them. Pages, scripts and styles are `no-cache`, because modules keep their names between versions. `data/` and `fonts/` also keep their names while their content changes, so they get `max-age=3600, must-revalidate`: an hour without asking, then a conditional request. `.vercelignore` keeps `tools/`, `test/` and `package.json` out of the deployment. The Content-Security-Policy in the `<meta>` tag of each page and the one in `vercel.json` must stay equal apart from `frame-ancestors`, which a `<meta>` cannot set; a test checks it.

### Install, analytics and search

- **Installable app**: `manifest.webmanifest` gives the site its own id (`/earth-time-machine`), the icons and the screenshots shown when installing. `sw.js` answers from the network first and keeps a copy of each answer, so a visited place opens offline; it leaves `/_vercel/`, other sites, range requests and anything but GET alone. `src/offline.js` registers it.
- **Icons**: drawn in `icon.svg` (rounded) and `icons/maskable.svg` (full bleed, for Android masks and iOS). `tools/build_icons.sh` renders the PNG sizes and `favicon.ico` from them with `rsvg-convert` and ImageMagick.
- **Analytics**: `src/analytics.js` adds Vercel Web Analytics on the deployed site only, never on a local copy. It counts page views without cookies; the privacy line in the credits says so. The script lives at `/_vercel/insights/script.js`, which Vercel serves only once Web Analytics is enabled for the project.
- **Search**: each page has a title under 65 characters, a description under 160, a canonical address, `hreflang` links for English (the plain address), Portuguese (`?lang=pt`) and `x-default`, Open Graph and Twitter cards with a 1200×630 image from `share/`, WebApplication structured data, and a `<noscript>` text. When the language changes, the shell moves the canonical link to match. `sitemap.xml` lists both pages in both languages, plain, with no `xhtml:link` alternates: the `hreflang` links in each page already say it, and Chrome shows a sitemap with XHTML-namespaced elements as run-together text. `robots.txt` points to it. `test/pwa.test.js` checks all of this.

## License

The code is under the MIT license, in `LICENSE`. Copyright (c) 2026 Guilherme Almeida Zeni.

## Data license

The databases in `data/city/` derived from OpenStreetMap and Microsoft building footprints are under the ODbL 1.0. The rest of `data/` keeps the license of its source, listed in `SOURCES.md`. The full note, with the Copernicus credit, is in `DATA-LICENSE.md`. The fonts are under the SIL Open Font License 1.1, in `fonts/OFL.txt`.
