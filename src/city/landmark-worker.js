import { cardsLast } from './cull.js';
import { isLeafCard } from './detail.js';
import { groundNames, landmarkShapes } from './landmarks.js';
import { lawnsOf } from './sward.js';
import { coverage } from './walks.js';

// The church, its statues and the seafronts take over a second to shape; here they are shaped while the page builds the rest,
// and all that needs no graphics card is done too, since it would take a street tens of milliseconds of the page's frames.
// at says where each stands in the page's list, when only a share of it is sent.
onmessage = ({ data: { placed, at } }) => {
  placed.forEach((one, i) => {
    const parts = Object.fromEntries(Object.entries(landmarkShapes(one)).map(([name, list]) => [name, list.map((mesh) => cardsLast(mesh, 10, isLeafCard))]));
    const floors = one.model === 'street' ? groundNames(parts).flatMap((name) => parts[name]).map((mesh) => Float64Array.from(coverage(mesh, one))) : [];
    postMessage({ i: at?.[i] ?? i, parts, floors, lawns: lawnsOf(one) }, [...Object.values(parts).flat().flatMap(({ points, order }) => [points.buffer, order.buffer]), ...floors.map(({ buffer }) => buffer)]);
  });
};
