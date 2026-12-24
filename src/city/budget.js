// How far the costly near things reach in each mode. Near the ground the frame is bound by triangles, not pixels, so the light
// modes also bring in the coarser trees, rocks, palms and buildings sooner; the second light mode, entered after the context
// was lost twice, drops the shadows, which draw much of the scene a second time. given is the steps of detail a slow machine
// has given up while running: they bring the distances in first, and on a device in the normal mode the shadows go last.
export const budgetFor = (light, full, given = 0) => {
  const level = Math.min(2, light + given);
  const detail = level ? (level > 1 ? 0.5 : 0.7) : 1;
  const within = Object.fromEntries(Object.entries(full.within).map(([k, d]) => [k, d * detail]));
  if (light > 1 || (light && given) || given > 2) within.shadows = 0;
  // The grid under the forest just covers its ring, in whole parts: the full sizes at full detail.
  const cover = (grid, radius) => ({ ...grid, side: Math.ceil((2 * radius) / grid.step / grid.part) * grid.part });
  return { within, understory: cover(full.understory, within.understory) };
};

// A screen with no side this long in CSS pixels is held in one hand: the widest phones are under 450, the smallest iPads over 700.
const PHONE_SIDE = 500;

// How a visit opens. light is the mode, which saves the GPU work: stored is the one a lost context left for the session, and a
// device reporting under 4 GB goes to the first. lean saves memory alone, in the pictures, for those and for an iPhone, which
// does not report its memory and is told by its form: fingers on a coarse pointer and a short screen.
export const openingLight = ({ stored = 0, memory, touches = 0, coarse = false, width = Infinity, height = Infinity }) => {
  const light = Math.max(stored, memory < 4 ? 1 : 0);
  const phone = memory === undefined && touches > 0 && coarse && Math.min(width, height) < PHONE_SIDE;
  return { light, lean: light > 0 || phone };
};
