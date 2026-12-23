import { cutWalks } from './walks.js';

// Cutting the sidewalks takes some hundred and fifty milliseconds, long enough to stall the descent on the main thread.
onmessage = ({ data: { roads, size, sets } }) => {
  sets.forEach(([key, triangles]) => {
    const { rows, pieces } = cutWalks(roads, size, triangles);
    postMessage({ key, rows, pieces }, [pieces.buffer]);
  });
};
