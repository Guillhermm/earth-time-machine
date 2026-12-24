// The landmarks join the scene as their meshes come. upload sends one landmark's meshes to the card and join puts what it
// returns in the picture. Each is taken from its promise once and let go, or its arrays would stay in memory beside the copy
// on the card. Those marked late come after the city has opened and join together: until then, and for good if one of them
// could not be shaped or sent, has() says no and the plain blocks of the map stand where they were.
export const arrivals = (placed, shaped, upload, join) => {
  const arrived = new Set();
  const take = async (i) => {
    const meshes = await shaped[i];
    shaped[i] = null;
    return meshes && upload(placed[i], meshes);
  };
  return {
    now: async (i) => join(await take(i)),
    behind: async () => {
      const late = [...placed.keys()].filter((i) => placed[i].late);
      try {
        const made = await Promise.all(late.map(take));
        if (!made.every(Boolean)) return;
        made.forEach(join);
        late.forEach((i) => arrived.add(placed[i]));
      } catch (error) {
        console.warn('A street could not join, its plain blocks stay:', error.message);
      }
    },
    has: (one) => !one.late || arrived.has(one),
  };
};
