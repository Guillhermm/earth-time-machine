const KEY = 'pins';
const FIRST = ['caraguatatuba'];

// The cities marked on the globe, kept in this browser only. An empty list is a choice; no list means a first visit.
export const createPins = (known, store) => {
  const read = () => {
    try {
      const saved = JSON.parse(store.getItem(KEY));
      return Array.isArray(saved) ? saved : FIRST;
    } catch { return FIRST; }
  };
  const tidy = (ids) => known.filter((id) => ids.includes(id));
  let pinned = tidy(read());
  const set = (ids) => {
    pinned = tidy(ids);
    // Storage can be full or blocked. The pins then last until the page closes.
    try { store.setItem(KEY, JSON.stringify(pinned)); } catch { /* nothing to do */ }
  };
  return {
    all: () => pinned,
    total: known.length,
    has: (id) => pinned.includes(id),
    toggle: (id) => set(pinned.includes(id) ? pinned.filter((p) => p !== id) : [...pinned, id]),
    set,
    fill: () => set(known),
  };
};

// Which names fit on the screen without covering one another. Boxes come most important first: { x, y, width, height }, from the left middle.
export const uncrowd = (boxes, screen) => {
  const kept = [];
  return boxes.map((b) => {
    const free = b.x + b.width <= screen && kept.every((k) => b.x > k.x + k.width || k.x > b.x + b.width || Math.abs(b.y - k.y) > (b.height + k.height) / 2);
    if (free) kept.push(b);
    return free;
  });
};
