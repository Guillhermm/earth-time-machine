// The places search can find. [name in Portuguese, name in English, country in Portuguese, country in English, longitude, latitude]
// model: the place has a 3D city. Positions through time are in data/places.json, made by tools/build-places.mjs.
const place = (id, pt, en, countryPt, countryEn, lon, lat, model = false) => ({ id, names: { pt, en }, countries: { pt: countryPt, en: countryEn }, lon, lat, model });
const brazil = (id, name, lon, lat, model) => place(id, name, name, 'Brasil', 'Brazil', lon, lat, model);

export const PLACES = [
  brazil('caraguatatuba', 'Caraguatatuba', -45.41, -23.62, true),
  brazil('campinas', 'Campinas', -47.06, -22.91),
  brazil('saoPaulo', 'São Paulo', -46.63, -23.55),
  brazil('rio', 'Rio de Janeiro', -43.2, -22.91),
  brazil('brasilia', 'Brasília', -47.88, -15.79),
  brazil('salvador', 'Salvador', -38.5, -12.97),
  brazil('manaus', 'Manaus', -60.02, -3.12),
  brazil('portoAlegre', 'Porto Alegre', -51.22, -30.03),
  place('buenosAires', 'Buenos Aires', 'Buenos Aires', 'Argentina', 'Argentina', -58.38, -34.6),
  place('lima', 'Lima', 'Lima', 'Peru', 'Peru', -77.04, -12.05),
  place('mexicoCity', 'Cidade do México', 'Mexico City', 'México', 'Mexico', -99.13, 19.43),
  place('newYork', 'Nova York', 'New York', 'Estados Unidos', 'United States', -74.01, 40.71),
  place('losAngeles', 'Los Angeles', 'Los Angeles', 'Estados Unidos', 'United States', -118.24, 34.05),
  place('london', 'Londres', 'London', 'Reino Unido', 'United Kingdom', -0.13, 51.51),
  place('lisbon', 'Lisboa', 'Lisbon', 'Portugal', 'Portugal', -9.14, 38.72),
  place('paris', 'Paris', 'Paris', 'França', 'France', 2.35, 48.86),
  place('rome', 'Roma', 'Rome', 'Itália', 'Italy', 12.5, 41.9),
  place('cairo', 'Cairo', 'Cairo', 'Egito', 'Egypt', 31.24, 30.04),
  place('lagos', 'Lagos', 'Lagos', 'Nigéria', 'Nigeria', 3.38, 6.52),
  place('capeTown', 'Cidade do Cabo', 'Cape Town', 'África do Sul', 'South Africa', 18.42, -33.92),
  place('mumbai', 'Mumbai', 'Mumbai', 'Índia', 'India', 72.88, 19.08),
  place('beijing', 'Pequim', 'Beijing', 'China', 'China', 116.4, 39.9),
  place('tokyo', 'Tóquio', 'Tokyo', 'Japão', 'Japan', 139.69, 35.69),
  place('sydney', 'Sydney', 'Sydney', 'Austrália', 'Australia', 151.21, -33.87),
];
