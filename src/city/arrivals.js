// Each landmark's meshes are taken from their promise once, sent to the card by add and let go, or their arrays would stay
// in memory beside the copy on the card.
export const arrivals = (placed, shaped, add) => async (i) => {
  const meshes = await shaped[i];
  shaped[i] = null;
  add(placed[i], meshes);
};
