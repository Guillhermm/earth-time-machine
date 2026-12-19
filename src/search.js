import { PLACES } from './places.js';
import { strings as planetStrings } from './planet/strings.js';
import { strings as cityStrings } from './city/strings.js';
import { STOPS } from './planet/timeline.js';
import { STOPS as CITY_STOPS } from './city/timeline.js';

// What people type besides the name on the card.
const ALSO = {
  magma: 'hadeano hadean lava formação origem origin',
  snowball: 'criogeniano cryogenian snowball gelo ice',
  gondwanaIce: 'gondwana carbonífero carboniferous geleira glacier',
  pangaea: 'pangeia pangaea pangea permiano permian supercontinente supercontinent extinção extinction',
  atlantic: 'atlântico cretáceo cretaceous gondwana separação breakup',
  chicxulub: 'dinossauros dinosaurs asteroide asteroid meteoro meteor cretáceo cretaceous extinção extinction',
  india: 'himalaia himalayas eoceno eocene',
  iceAge: 'era do gelo ice age glacial mamute mammoth',
  highSea: 'holoceno holocene mar sea',
  tupi: 'tupi indígenas indigenous 1500',
  y1975: '1975', y2000: '2000',
  today: 'hoje today agora now',
};
const LANGUAGES = ['pt', 'en'];

export const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// kind: place or moment. model: opens the 3D city. on: which page a moment belongs to.
export const everything = (lang) => {
  const both = (read) => LANGUAGES.map(read).join(' ');
  const item = (kind, id, title, detail, words, rest = {}) => ({ key: `${kind}:${id}`, kind, id, title, detail, words: plain(`${title} ${detail} ${words}`), name: plain(title), model: false, ...rest });
  const spots = Object.keys(cityStrings[lang].names).filter((id) => id !== 'all');
  const moments = [
    ...STOPS.map((s) => ({ id: s.id, on: 'planet', strings: planetStrings })),
    ...CITY_STOPS.filter((c) => !STOPS.some((s) => s.id === c.id)).map((s) => ({ id: s.id, on: 'city', strings: cityStrings })),
  ];
  return [
    ...PLACES.map((p) => item('place', p.id, p.names[lang], p.countries[lang], both((l) => `${p.names[l]} ${p.countries[l]}`), { model: p.model })),
    ...spots.map((id) => item('spot', id, cityStrings[lang].names[id], 'Caraguatatuba', both((l) => cityStrings[l].names[id]), { model: true })),
    ...Object.keys(planetStrings[lang].continents).map((id) => item('continent', id, planetStrings[lang].continents[id], planetStrings[lang].continent, both((l) => planetStrings[l].continents[id]))),
    ...moments.map(({ id, on, strings }) => {
      const tag = strings[lang].tags[id];
      const when = strings[lang].stops[id][0];
      return item('moment', id, tag, tag === when ? (on === 'city' ? 'Caraguatatuba' : '') : when, `${both((l) => `${strings[l].tags[id]} ${strings[l].stops[id].slice(0, 2).join(' ')}`)} ${ALSO[id]}`, { on, model: on === 'city' });
    }),
  ];
};

// What an empty search suggests.
export const FAMOUS = {
  planet: ['place:caraguatatuba', 'place:rio', 'place:newYork', 'place:tokyo', 'moment:pangaea', 'moment:chicxulub', 'moment:iceAge', 'moment:snowball'],
  city: ['spot:centro', 'spot:indaia', 'spot:martim', 'spot:santoAntonio', 'moment:pangaea', 'moment:chicxulub', 'moment:tupi', 'moment:y1975'],
};

export const FILTERS = {
  all: () => true,
  places: (i) => i.kind !== 'moment',
  moments: (i) => i.kind === 'moment',
  model: (i) => i.model,
};

// Every word typed has to start some word of the item. Names that start with the whole query come first.
export const search = (items, query, filter = 'all') => {
  const wanted = plain(query).split(/\s+/).filter(Boolean);
  const rank = (i) => (i.name.startsWith(wanted.join(' ')) ? 0 : wanted.every((w) => i.name.split(/\s+/).some((n) => n.startsWith(w))) ? 1 : 2);
  const found = items.filter(FILTERS[filter]).filter((i) => wanted.every((w) => i.words.split(/[\s,.:;()]+/).some((n) => n.startsWith(w))));
  return wanted.length ? found.map((i, k) => [rank(i), k, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , i]) => i) : found;
};
