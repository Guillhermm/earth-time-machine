import { cutWalks, walkSets } from './walks.js';

// Putting the streets' ground together and cutting the sidewalks over it takes over half a second, so none of it is
// done on the page.
onmessage = ({ data: { roads, size, laid } }) => {
  walkSets(laid).forEach(([key, triangles]) => {
    const { rows, pieces } = cutWalks(roads, size, triangles);
    postMessage({ key, rows, pieces }, [pieces.buffer]);
  });
  postMessage({ done: true });
};
