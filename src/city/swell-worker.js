import { arrivalTimes } from './swell.js';

onmessage = ({ data: { ground, size } }) => {
  const times = arrivalTimes(ground, size);
  postMessage(times, [times.buffer]);
};
