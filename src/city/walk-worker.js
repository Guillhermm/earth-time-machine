import { jointsOf } from './joints.js';
import { cutWalks, walkSets } from './walks.js';

// Putting the streets' ground together and cutting the sidewalks over it takes over half a second, so none of it is
// done on the page.
onmessage = ({ data: { roads, noSidewalk, size, laid } }) => {
  walkSets(laid).forEach(([key, triangles]) => {
    const { rows, pieces } = cutWalks(roads, size, triangles, noSidewalk);
    const kept = roads.slice();
    rows.forEach((row) => { kept[row * 6 + 5] = 65535; });
    const [, joints] = jointsOf([{ table: kept, stride: 6, unit: 1 }, { table: pieces, stride: 8, unit: 65535 }], size);
    postMessage({ key, rows, pieces, joints }, [pieces.buffer, joints.buffer]);
  });
  postMessage({ done: true });
};
