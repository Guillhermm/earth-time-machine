// How far the costly near things reach in each mode. Near the ground the frame is bound by triangles, not pixels, so the light
// modes also bring in the coarser trees, rocks, palms and buildings sooner; the second light mode, entered after the context
// was lost twice, drops the shadows, which draw much of the scene a second time.
export const budgetFor = (light, full) => {
  const detail = light ? (light > 1 ? 0.5 : 0.7) : 1;
  const within = Object.fromEntries(Object.entries(full.within).map(([k, d]) => [k, d * detail]));
  if (light > 1) within.shadows = 0;
  // The grids of near trees just cover their rings, in whole parts: the full sizes at full detail.
  const cover = (grid, radius) => ({ ...grid, side: Math.ceil((2 * radius) / grid.step / grid.part) * grid.part });
  return { within, woods: cover(full.woods, within.sprigs), thicket: cover(full.thicket, within.leaves), understory: cover(full.understory, within.understory) };
};
