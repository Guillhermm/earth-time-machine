import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createShell } from '../src/shell.js';
import { STOPS as CITY_STOPS } from '../src/city/timeline.js';
import { strings as cityStrings } from '../src/city/strings.js';
import { STOPS as PLANET_STOPS } from '../src/planet/timeline.js';
import { strings as planetStrings } from '../src/planet/strings.js';

// Just enough of a page to build the shell. A range input starts in the middle of its span, as Safari has it.
class Node {
  constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), children: [], attributes: {}, dataset: {}, listeners: {}, hidden: false, offsetLeft: 0, offsetWidth: 0, scrollWidth: 0, clientWidth: 0, scrollLeft: 0, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } }); }
  get value() { return this.typed ?? (this.attributes.type === 'range' ? String((Number(this.attributes.min) + Number(this.attributes.max)) / 2) : ''); }
  set value(v) { this.typed = String(v); }
  get childElementCount() { return this.children.length; }
  setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'id') this.id = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(type, act) { this.listeners[type] = act; }
  find(match) { return match(this) ? this : this.children.reduce((found, c) => found ?? (c instanceof Node ? c.find(match) : null), null); }
  querySelector(selector) { return this.find((n) => n !== this && (selector.startsWith('#') ? n.id === selector.slice(1) : selector.startsWith('.') ? (n.attributes.class ?? '').split(' ').includes(selector.slice(1)) : n.tagName === selector.toUpperCase())); }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }; }
  contains() { return false; }
  focus() {}
  blur() {}
  scrollTo() {}
}

const page = () => {
  const body = new Node('body');
  const document = { body, head: new Node('head'), documentElement: new Node('html'), activeElement: body, createElement: (tag) => new Node(tag), createElementNS: (_, tag) => new Node(tag), createTextNode: (text) => text, getElementById: (id) => body.querySelector(`#${id}`), querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  Object.assign(globalThis, { document, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), ResizeObserver: class { observe() {} } });
  return body;
};

const nothing = () => {};
const on = { time: nothing, scrub: nothing, pick: nothing, home: nothing, language: nothing };

[['city', CITY_STOPS, cityStrings], ['planet', PLANET_STOPS, planetStrings]].forEach(([name, stops, strings]) => {
  const open = (at) => {
    const body = page();
    const shell = createShell({ page: name, lang: 'en', strings, stops: stops.map((s) => ({ id: s.id, evidence: s.evidence, year: s.year, years: s.year === undefined ? s.age * 1e6 : 2026 - s.year })), on });
    shell.show(at);
    shell.follow(at);
    return { slider: body.querySelector('#slider'), marks: body.querySelector('#marks') };
  };

  test(`the ${name} opens with the thumb over the time it shows`, () => {
    stops.forEach((stop, at) => {
      const { slider, marks } = open(at);
      assert.equal(Number(slider.value), at, stop.id);
      assert.equal(marks.children.findIndex((m) => m.getAttribute('aria-current') === 'true'), at, stop.id);
    });
    assert.equal(stops.at(-1).id, 'today');
  });
});
