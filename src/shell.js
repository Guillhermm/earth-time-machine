import { EVIDENCE, LEVELS, METHODS } from './evidence.js';
import { FAMOUS, FILTERS, everything, search } from './search.js';
import { LINKS, strings as words } from './shell-strings.js';

const CARBON_LIMIT = 50000;

const make = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([name, value]) => {
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (value !== undefined && value !== false) node.setAttribute(name, value === true ? '' : value);
  });
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
};

const external = (text, href) => make('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
const rich = (parts) => parts.map((part) => (Array.isArray(part) ? external(...part) : part));

const icon = (name) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `icons.svg#${name}`);
  svg.append(use);
  return svg;
};
const symbol = (level) => make('i', { class: `symbol ${level}`, 'aria-hidden': 'true' });
export const round = (name, act, ...rest) => make('button', { type: 'button', class: 'round glass', onclick: act, ...rest[0] }, icon(name), make('span', { class: 'tip', 'aria-hidden': 'true' }));
const label = (button, text) => { button.setAttribute('aria-label', text); button.querySelector('.tip').textContent = text; };

// Years as short as the language allows, or the date itself once there are calendars.
export const shortAge = (years, year, lang) => (years > 1000 ? new Intl.NumberFormat(lang === 'pt' ? 'pt-BR' : 'en', { notation: 'compact', maximumFractionDigits: 1 }).format(years) : String(Math.round(year)));

// The present stop is named by the current year, so its heading never reads "Today, today".
export const momentOf = (tag, years, when, year = new Date().getFullYear()) => [tag, years ? when : String(year)].filter((part, i, all) => part !== all[i - 1]).join(', ');

// The address keeps the chosen language, so a reload opens in it; English needs no parameter.
export const withLanguage = (search, lang) => {
  const query = new URLSearchParams(search);
  if (lang === 'pt') query.set('lang', 'pt');
  else query.delete('lang');
  const text = String(query);
  return text ? `?${text}` : '';
};

// What the planet and the city share: search, timeline, evidence, help, and the buttons around them.
// stops: [{ id, evidence, years }]. pins: the cities marked on the globe, for the page that shows them. on: time, scrub, pick, home and language.
// Search engines see one address per language: the plain one in English, ?lang=pt in Portuguese. The page's own canonical
// link gives the origin, so a preview deployment still names the real site.

export const canonical = ({ origin, pathname }, lang) => `${origin}${pathname}${lang === 'pt' ? '?lang=pt' : ''}`;

export const createShell = ({ page, lang: first, stops, strings, crumb = null, extra = null, pins = null, on }) => {
  let lang = first;
  let current = stops.length - 1;
  let filter = 'all';
  let items = [];
  let shown = [];
  let marked = -1;
  let undo = null;

  // On a phone the name gives way to the icon, and the search moves up beside it.
  const name = make('span');
  const brand = make('h1', { id: 'brand' }, make('img', { src: 'icon.svg', alt: '', width: 44, height: 44 }), name);
  const earth = make('a', { href: './', onclick: (e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); on.home(); } } });
  const path = crumb && make('nav', { id: 'crumb', class: 'glass' }, earth, make('span', { 'aria-hidden': 'true' }, '/'), make('b', { 'aria-current': 'page' }, crumb));

  const input = make('input', { id: 'query', type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', 'aria-autocomplete': 'list', 'aria-haspopup': 'grid', 'aria-describedby': pins ? 'pin-keys' : undefined, 'aria-expanded': 'false', 'aria-controls': 'results' });
  // With text it clears the search; empty, it closes it, since on a phone the results leave no room to tap outside them.
  const clear = make('button', { type: 'button', id: 'clear', hidden: true, onclick: (e) => {
    e.stopPropagation();
    if (!input.value) { closeSearch(); input.blur(); return; }
    input.value = '';
    list();
    input.focus();
  } }, icon('close'));
  const showClear = () => {
    clear.hidden = !input.value && found.hidden;
    clear.setAttribute('aria-label', input.value ? words[lang].clear : words[lang].close);
  };
  const field = make('div', { id: 'field', class: 'glass', onclick: () => input.focus() }, icon('search'), input, clear);
  const filters = make('div', { class: 'filters', role: 'group' });
  const results = make('div', { id: 'results', role: 'grid' });
  const tally = make('div', { class: 'tally' });
  const heard = make('p', { class: 'heard', role: 'status' });
  const keys = make('p', { id: 'pin-keys', hidden: true });
  const nothing = make('p', { class: 'nothing', role: 'status' });
  const found = make('div', { id: 'found', class: 'glass', hidden: true }, filters, tally, results, nothing, heard, keys);
  const finder = make('div', { id: 'finder', role: 'search' }, field, found);

  const globe = round('globe', () => on.home(), { id: 'globe' });
  const language = make('button', { type: 'button', id: 'language', class: 'round glass', onclick: () => change() }, make('b'), make('span', { class: 'tip', 'aria-hidden': 'true' }));
  const about = round('info', () => toggle('about'), { 'aria-expanded': 'false', 'aria-controls': 'about' });
  const rail = make('div', { id: 'rail' }, globe, extra, language, about);

  const headline = make('h2');
  const when = make('span', { class: 'when' });
  const tag = make('span', { class: 'level' });
  const text = make('p');
  const how = make('button', { type: 'button', id: 'how', 'aria-expanded': 'false', 'aria-controls': 'evidence', onclick: () => toggle('evidence') }, icon('flask'), make('span'));
  const slider = make('input', { id: 'slider', type: 'range', min: 0, max: stops.length - 1, step: 0.01 });
  // Left unset, Safari puts the thumb in the middle: the ice age in the city.
  slider.value = current;
  const marks = make('div', { id: 'marks' });
  // The track keeps the marks wide enough to read; on a narrow screen the timeline scrolls sideways over it.
  const timeline = make('div', { id: 'timeline' }, make('div', { class: 'track' }, slider, marks));
  timeline.style.setProperty('--stops', stops.length);
  const dock = make('section', { id: 'dock', class: 'glass' }, make('div', { id: 'card', 'aria-live': 'polite' }, make('div', { class: 'title' }, headline, when, tag), text), how, timeline);

  const sheet = (id, opener) => ({ opener, node: make('section', { id, class: 'sheet glass', role: 'dialog', tabindex: '-1', hidden: true, 'aria-labelledby': `${id}-title` }) });
  const sheets = { evidence: sheet('evidence', how), about: sheet('about', about) };
  const credit = make('p', { id: 'credit' });
  document.body.append(brand, ...(path ? [path] : []), finder, rail, ...Object.values(sheets).map((s) => s.node), dock, credit);
  document.body.dataset.page = page;

  const closeSheets = (refocus = false) => Object.values(sheets).forEach(({ node, opener }) => {
    if (node.hidden) return;
    node.hidden = true;
    opener.setAttribute('aria-expanded', 'false');
    if (refocus) opener.focus();
  });
  const toggle = (id) => {
    const { node, opener } = sheets[id];
    const opening = node.hidden;
    closeSheets(!opening);
    closeSearch();
    if (!opening) return;
    node.hidden = false;
    node.scrollTop = 0;
    opener.setAttribute('aria-expanded', 'true');
    node.focus({ preventScroll: true });
  };
  const heading = (id, title, detail) => make('header', {}, make('div', {}, make('h2', { id: `${id}-title` }, title), detail && make('p', {}, detail)), make('button', { type: 'button', 'aria-label': words[lang].close, onclick: () => closeSheets(true) }, icon('close')));

  const explain = () => {
    const t = words[lang];
    const stop = stops[current];
    const claims = EVIDENCE[page][stop.id];
    const row = ({ level, text: said, methods, source }) => {
      const face = [symbol(level), make('span', {}, make('small', { class: level }, LEVELS[level][lang][0]), said[lang])];
      if (!methods.length && !source) return make('div', { class: 'claim' }, make('div', { class: 'face' }, ...face));
      return make('details', { class: 'claim' }, make('summary', { class: 'face' }, ...face), make('div', { class: 'more' },
        ...methods.map((m) => make('p', {}, make('b', {}, `${METHODS[m][lang][0]}. `), METHODS[m][lang][1])),
        source && make('p', {}, `${t.source}: `, make('a', { href: source[1], target: '_blank', rel: 'noopener noreferrer' }, source[0]))));
    };
    const carbonless = stop.years > CARBON_LIMIT && make('details', { class: 'aside' }, make('summary', {}, t.noCarbon), make('p', {}, METHODS.carbon[lang][1]));
    const legend = make('details', { class: 'aside' }, make('summary', {}, t.levels), ...Object.entries(LEVELS).map(([level, names]) => make('p', {}, symbol(level), make('span', {}, make('b', {}, `${names[lang][0]}. `), names[lang][1]))));
    const age = strings[lang].stops[stop.id][0];
    const moment = momentOf(strings[lang].tags[stop.id], stop.years, stop.years > 1000 ? t.ago(age) : age);
    sheets.evidence.node.replaceChildren(heading('evidence', t.how, moment), ...claims.map(row), ...(carbonless ? [carbonless] : []), legend);
  };

  const describe = () => {
    const t = words[lang];
    const other = make('button', { type: 'button', class: 'plain', lang: lang === 'pt' ? 'en' : 'pt-BR', onclick: () => change() }, t.language[1]);
    sheets.about.node.replaceChildren(heading('about', t.about), make('p', {}, strings[lang].help), make('p', {}, t.scale), make('p', {}, strings[lang].credits), ...t.legal.map((parts) => make('p', {}, ...rich(parts))), make('p', {}, ...rich(t.cite)), other);
    credit.replaceChildren(...rich(t.credit[page]), ' · ', t.credit.made, external(t.author, LINKS.author), ' · ', external(t.credit.source, LINKS.repo), ' · ', external('DOI', LINKS.doi));
  };

  const mark = (i) => {
    marked = i;
    const options = [...results.querySelectorAll('[role=row]')];
    options.forEach((o, k) => o.setAttribute('aria-selected', k === i));
    if (options[i]) { input.setAttribute('aria-activedescendant', options[i].id); options[i].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  };
  const choose = (item) => { input.value = ''; closeSearch(); input.blur(); on.pick(item); };
  const canPin = (item) => Boolean(pins) && item?.kind === 'place';
  const isPinned = (item) => canPin(item) && pins.has(item.id);
  const count = () => {
    const t = words[lang].pins;
    tally.hidden = !pins || Boolean(input.value.trim()) || !['all', 'places'].includes(filter);
    if (tally.hidden) return;
    const n = pins.all().length;
    const act = (text, change) => make('button', { type: 'button', onclick: () => { change(); list(); heard.textContent = t.count(pins.all().length); input.focus(); } }, text);
    const whole = (change) => () => { const before = pins.all(); change(); undo = () => { pins.set(before); undo = null; }; };
    tally.replaceChildren(make('span', {}, t.count(n)), ...(undo ? [act(t.undo, undo)] : []), ...(n < pins.total ? [act(t.all, whole(pins.fill))] : []), ...(n ? [act(t.none, whole(() => pins.set([])))] : []));
  };
  // The row stays where it is, under the pointer. The order changes the next time the list is made.
  const pin = (item) => {
    pins.toggle(item.id);
    undo = null;
    results.querySelector(`#found-${shown.indexOf(item)} .tack`).setAttribute('aria-pressed', String(pins.has(item.id)));
    heard.textContent = words[lang].pins.changed(item.title, pins.has(item.id));
    count();
  };
  const tack = (item) => make('div', { role: 'gridcell' }, make('button', {
    type: 'button', class: 'tack', tabindex: '-1', 'aria-pressed': String(isPinned(item)), 'aria-label': words[lang].pins.pin(item.title), title: words[lang].pins.pin(item.title),
    onpointerdown: (e) => e.preventDefault(), onmousedown: (e) => e.preventDefault(), onclick: (e) => { e.stopPropagation(); pin(item); },
  }, icon('pin')));
  // Where the pin is a control, what cannot be pinned needs another icon.
  const picture = ({ kind }) => icon(kind === 'moment' ? 'clock' : !pins ? 'pin' : kind === 'continent' ? 'globe' : 'ground');
  const list = () => {
    const t = words[lang];
    const typed = input.value.trim();
    const all = typed || filter !== 'all' ? search([...items.filter(isPinned), ...items.filter((i) => !isPinned(i))], typed, filter) : FAMOUS[page].map((key) => items.find((i) => i.key === key));
    const lead = typed ? [] : items.filter((i) => isPinned(i) && FILTERS[filter](i));
    const places = [...lead, ...all.filter((i) => i.kind !== 'moment' && !lead.includes(i))];
    const moments = all.filter((i) => i.kind === 'moment');
    const groups = [['places', places], ['moments', moments]];
    if (typed && moments.length && all[0] === moments[0]) groups.reverse();
    shown = groups.flatMap(([, list]) => list);
    results.replaceChildren(...groups.filter(([, list]) => list.length).map(([name, list]) => make('div', { role: 'rowgroup', 'aria-label': t.groups[name] }, make('h3', { 'aria-hidden': 'true' }, t.groups[name]),
      ...list.map((item) => make('div', { role: 'row', id: `found-${shown.indexOf(item)}`, 'aria-selected': 'false', onclick: () => choose(item) }, canPin(item) ? tack(item) : null, make('div', { role: 'gridcell', class: 'words' }, canPin(item) ? null : picture(item), make('span', {}, make('b', {}, item.title), item.detail && make('small', {}, item.detail)), item.model ? make('em', {}, '3D') : null))))));
    nothing.textContent = shown.length ? '' : t.nothing;
    showClear();
    filters.replaceChildren(...Object.keys(FILTERS).map((id) => make('button', { type: 'button', 'aria-pressed': String(id === filter), onclick: (e) => { e.stopPropagation(); filter = id; list(); input.focus(); } }, t.filters[id])));
    count();
    heard.textContent = '';
    results.scrollTop = 0;
    mark(typed && shown.length ? 0 : -1);
  };
  const openSearch = () => { if (found.hidden) { closeSheets(); found.hidden = false; input.setAttribute('aria-expanded', 'true'); document.body.dataset.searching = ''; list(); } };
  const closeSearch = () => { found.hidden = true; filter = 'all'; undo = null; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); showClear(); delete document.body.dataset.searching; };
  input.addEventListener('focus', openSearch);
  input.addEventListener('click', openSearch);
  input.addEventListener('input', () => { openSearch(); list(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (found.hidden) openSearch();
      if (shown.length) mark((marked + (e.key === 'ArrowDown' ? 1 : marked < 0 ? 0 : -1) + shown.length) % shown.length);
    } else if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); if (canPin(shown[marked])) pin(shown[marked]); }
    else if (e.key === 'Enter' && shown[marked]) { e.preventDefault(); choose(shown[marked]); }
  });
  finder.addEventListener('focusout', (e) => { if (e.relatedTarget && !finder.contains(e.relatedTarget)) closeSearch(); });
  document.addEventListener('pointerdown', (e) => {
    if (!finder.contains(e.target)) { closeSearch(); input.blur(); }
    if (e.target.tagName === 'CANVAS' && matchMedia('(max-width: 48rem)').matches) closeSheets();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!found.hidden) closeSearch(); else closeSheets(true); }
    else if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) { e.preventDefault(); input.focus(); }
  });

  // Where the timeline scrolls, the thumb sits in its middle, or as near as the ends allow, and the strip moves with it frame
  // by frame, so the thumb never trails behind. A swipe to look at other times is let be until the finger has been off it a
  // moment; a drag of the thumb waits to be let go, since scrolling under it would move the time it points at.
  let dragging = false;
  let holding = false;
  let idle = 0;
  let thumb = current;
  const center = (smooth, at = thumb) => {
    const [first, second] = marks.children;
    const room = timeline.scrollWidth - timeline.clientWidth;
    if (!second || room <= 0) return;
    const middle = first.offsetLeft + first.offsetWidth / 2 + at * (second.offsetLeft - first.offsetLeft);
    const left = Math.min(room, Math.max(0, middle - timeline.clientWidth / 2));
    if (Math.abs(timeline.scrollLeft - left) < 0.5) return;
    timeline.scrollTo({ left, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  };
  const later = () => {
    clearTimeout(idle);
    idle = setTimeout(() => { if (!holding && !dragging) center(true); }, 2500);
  };
  timeline.addEventListener('scroll', later, { passive: true });
  timeline.addEventListener('touchstart', () => { holding = true; clearTimeout(idle); }, { passive: true });
  ['touchend', 'touchcancel'].forEach((type) => timeline.addEventListener(type, () => { holding = false; later(); }, { passive: true }));
  new ResizeObserver(() => center(false)).observe(timeline);

  const show = (index) => {
    const changed = index !== current;
    current = index;
    const t = words[lang];
    const stop = stops[current];
    const [age, title, said] = strings[lang].stops[stop.id];
    headline.textContent = title;
    when.textContent = stop.years ? (stop.years > 1000 ? t.ago(age) : age) : t.now;
    tag.className = `level ${stop.evidence}`;
    tag.title = t.scene;
    tag.replaceChildren(symbol(stop.evidence), LEVELS[stop.evidence][lang][0]);
    text.textContent = said;
    slider.setAttribute('aria-valuetext', `${strings[lang].tags[stop.id]}, ${age}`);
    [...marks.children].forEach((b, i) => b.setAttribute('aria-current', i === current));
    if (changed || !sheets.evidence.node.childElementCount) explain();
  };

  const translate = () => {
    const t = words[lang];
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
    const home = document.querySelector('link[rel=canonical]');
    home?.setAttribute('href', canonical(new URL(home.href), lang));
    name.textContent = strings[lang].brand;
    earth.textContent = t.earth;
    input.placeholder = t.search;
    input.setAttribute('aria-label', t.search);
    results.setAttribute('aria-label', t.results);
    showClear();
    keys.textContent = t.pins.keys;
    label(globe, t.globe[page]);
    label(about, t.about);
    label(language, t.language[1]);
    language.querySelector('b').textContent = t.language[0];
    how.querySelector('span').textContent = t.how;
    how.setAttribute('aria-label', t.how);
    slider.setAttribute('aria-label', t.time);
    dock.setAttribute('aria-label', t.time);
    items = everything(lang);
    if (page === 'city') items.sort((a, b) => (b.kind === 'spot') - (a.kind === 'spot'));
    marks.replaceChildren(...stops.map((s, i) => {
      const name = strings[lang].tags[s.id];
      const short = s.years ? shortAge(s.years, s.year, lang) : '';
      return make('button', { type: 'button', onclick: () => on.time(i) }, symbol(s.evidence), make('b', {}, name), short !== name && short ? make('small', {}, short) : null);
    }));
    if (!found.hidden) list();
    describe();
    explain();
    show(current);
  };
  const change = () => {
    lang = lang === 'pt' ? 'en' : 'pt';
    history.replaceState(history.state, '', `${location.pathname}${withLanguage(location.search, lang)}${location.hash}`);
    on.language(lang);
    translate();
  };

  slider.addEventListener('input', () => on.scrub(Number(slider.value)));
  slider.addEventListener('change', () => on.time(Math.round(Number(slider.value))));
  // A step of 0.01 is right for dragging but far too small for the keyboard.
  slider.addEventListener('keydown', (e) => {
    const to = { ArrowRight: current + 1, ArrowUp: current + 1, ArrowLeft: current - 1, ArrowDown: current - 1, Home: 0, End: stops.length - 1, PageUp: current + 1, PageDown: current - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    on.time(Math.min(stops.length - 1, Math.max(0, to)));
  });
  slider.addEventListener('pointerdown', () => { dragging = true; });
  ['pointerup', 'pointercancel'].forEach((type) => addEventListener(type, () => { if (dragging) { dragging = false; thumb = Number(slider.value); center(true); } }));

  translate();
  return {
    show,
    label,
    follow: (position) => {
      if (dragging || position === thumb) return;
      slider.value = thumb = position;
      if (!holding) center(false);
    },
    // The part of the screen left free for the scene, from top to bottom.
    free: () => [field.getBoundingClientRect().bottom, dock.getBoundingClientRect().top],
  };
};
