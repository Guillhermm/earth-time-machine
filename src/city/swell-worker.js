import { arrivalTimes, echoTimes, opennessOf, shelterOf } from './swell.js';

onmessage = ({ data: { ground, shore, size } }) => {
  const times = arrivalTimes(ground, size);
  const echo = echoTimes(ground, times, shore, size);
  const open = opennessOf(ground, size);
  const swell = new Float32Array(times.length * 2);
  times.forEach((t, i) => { swell[i * 2] = t; swell[i * 2 + 1] = shelterOf(open[i]); });
  postMessage({ swell, echo }, [swell.buffer, echo.buffer]);
};
