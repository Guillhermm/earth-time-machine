# What both pages share

[README](../README.md) · [Shared code](shared.md) · [Planet](planet.md) · [City](city.md) · [Data pipeline](data-pipeline.md) · [Deploy](deploy.md)

| File | Job |
|---|---|
| `src/shell.js`, `src/shell-strings.js`, `styles/app.css` | Search, timeline, evidence panel, help, buttons, the credit line at the foot of both pages, ending in the Zenodo DOI, and the licenses and how to cite in the credits panel. On a narrow screen the name gives way to the icon, with the search beside it and the buttons in the same column as on a wide one, and the timeline keeps its wide look inside the dock, swiped sideways, its slider taking a drag only on the thumb; the strip scrolls with the thumb, keeping it in the middle as far as the ends allow, and comes back to it a moment after a swipe. While the search is open its field shows a cross, which clears the text, or closes the search when there is none, since on a phone the results leave no room to tap outside them |
| `src/search.js` | What can be found, and how it is matched. Nothing is sent anywhere |
| `src/pace.js` | Lowers the resolution when frames take too long, and at the lowest one, when they take far too long, gives up detail a step at a time |
| `src/loading.js`, `data/sizes.json` | The cover while a page opens: one line of text with its percentage and one bar, both in place from the start so nothing moves: its first part fills with the bytes received against the sizes listed in `data/sizes.json` (the server compresses some files and sends no length), the rest with the steps of building the scene (half and half in the city; the planet builds in a moment, so it gives the download 85%); and on a failure says what failed, with the technical cause and the graphics chip in small print under it (a lost WebGL context included, watched from before the scene is built), and offers to try again. `node tools/write_sizes.mjs` rewrites the list, and a test fails when it is out of date |
| `src/evidence.js` | The claims behind each time, their level, how they were dated and their source |
| `src/pins.js` | Which cities are pinned to the globe, and which names fit. The city page does not use it |
| `src/places.js`, `data/places.json` | The cities on offer, and where each one was every 5 million years, made by `tools/build-places.mjs` |
| `src/address.js` | What the planet and the city hand each other |
| `src/context.js` | Cancels a lost WebGL context and reloads the page when the browser restores it; names the graphics chip and the memory for the small print of a failure, read once when the page starts, since after a loss the browser may refuse a new context; links a program again, up to twice, when Safari mistranslates a shader that compiled, which happened in one opening of 42 |
| `icons.svg`, `icon.svg` | Icons |
| `404.html` | The page Vercel serves for an address that does not exist |
| `robots.txt` | Lets crawlers in, keeps them out of `data/` |
| `src/analytics.js`, `src/offline.js`, `sw.js`, `manifest.webmanifest`, `icons/`, `share/`, `sitemap.xml` | Analytics, the offline copy, installing and search metadata; see [deploy.md](deploy.md) |

## Addresses

`/` opens the planet and `/city.html` the city. They pass each other the time, the language and the destination in the address: `?time=pangaea&lang=pt`; without `lang=pt` they open in English, and the language button rewrites `lang` in the current address so a reload keeps the choice, plus `place` or `continent` for the planet and `spot` for the city.

## Pins

Cities can be pinned to the globe from search, one by one or all at once. Pinned cities lead the list, and when names would cover each other only the more important one is written. Caraguatatuba starts pinned; while it is unpinned, clicking its region does not enter the city. Pins stay in this browser's local storage and are not part of shared links.
