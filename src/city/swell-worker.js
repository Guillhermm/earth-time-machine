import { arrivalTimes, echoTimes } from './swell.js';

onmessage = ({ data: { ground, shore, size } }) => {
  const times = arrivalTimes(ground, size);
  const echo = echoTimes(ground, times, shore, size);
  postMessage({ times, echo }, [times.buffer, echo.buffer]);
};
