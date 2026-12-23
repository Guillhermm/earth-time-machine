import { shareCorners } from './cull.js';
import { SPECIES, treeShape } from './trees.js';

// A near mesh takes around a tenth of a second to shape and weld, which would stall a walk: they are made here, one by one.
onmessage = () => SPECIES.forEach((_, species) => {
  const { points, order } = shareCorners(new Float32Array(treeShape(species, true)), 9);
  postMessage({ species, points, order }, [points.buffer, order.buffer]);
});
