# Data licenses

The code is under the MIT license (`LICENSE`). The data is not part of that license.

- `data/city/` holds databases derived from OpenStreetMap (streets, rivers, coast, bridges, bare rock) and from Microsoft Global ML Building Footprints. Those derived databases are released under the Open Database License 1.0 (ODbL): https://opendatacommons.org/licenses/odbl/1-0/. Credit: © OpenStreetMap contributors (https://www.openstreetmap.org/copyright) and Microsoft.
- Everything else in `data/` (elevation, planet images, ice, wind, positions, ground, growth, seabed) keeps the license of its source, listed row by row in `SOURCES.md`. Where that is CC BY 4.0, the credit must stay with the data, and it is shown in the app's "Ajuda e créditos" panel.
- Contains modified Copernicus Sentinel data (2026). The terrain also uses Copernicus WorldDEM-30: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30. Whoever redistributes this terrain, modified or not, must carry these notices, pass the same obligations on, and not suggest that the Copernicus programme or Airbus endorses the use.
- `data/planet/ice.webp` combines NADI-1 (Dalton et al. 2023, CC BY 4.0), DATED-1 (Hughes et al. 2016, CC BY 3.0) and, for Greenland and Iceland, Gowan 2019, Global ice sheet reconstruction for the past 80000 years, PANGAEA, https://doi.org/10.1594/PANGAEA.905800 (CC BY 4.0).
- `data/places.json` and `data/planet/continents.json` hold positions computed with the PALEOMAP plate model (Scotese 2016, https://doi.org/10.5281/zenodo.10596610, CC BY 4.0) through the GPlates Web Service of the University of Sydney.
- Fonts in `fonts/` are under the SIL Open Font License 1.1 (`fonts/OFL.txt`).
