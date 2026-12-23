import { SPECIES, treeShape } from './trees.js';

// The near meshes of the species, each filled in as the worker sends it. Without a worker the trees keep their far meshes.
const shapeTrees = (start) => {
  const welded = [];
  try {
    const shaping = start();
    let left = SPECIES.length;
    shaping.onmessage = ({ data: { species, points, order } }) => {
      welded[species] = { points, order };
      if (!--left) shaping.terminate();
    };
    shaping.onerror = (error) => { console.warn('Tree worker failed:', error.message); shaping.terminate(); };
    shaping.postMessage(null);
  } catch (error) {
    console.warn('Tree worker could not start:', error.message);
  }
  return welded;
};

// Two meshes of each species, one instance to a tree. The far ones are light and shaped here. A near one comes from the
// worker and goes to the card the first time it is asked for, so until it has come a tree close by wears its far mesh.
export const treeMeshes = (gl, { woven, wovenFrom }, start) => {
  const rooted = (shape) => {
    gl.vertexAttribDivisor(3, 1);
    return shape;
  };
  const far = SPECIES.map((_, i) => rooted(woven(treeShape(i, false), [3, 3, 3])));
  const welded = shapeTrees(start);
  const near = [];
  return {
    distant: (species) => far[species],
    close: (species) => near[species] ??= welded[species] && rooted(wovenFrom(welded[species], [3, 3, 3])),
  };
};
