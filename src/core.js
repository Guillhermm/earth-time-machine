import { clamp, leverToAge, ageToLever, nearestNotch, notchPosition, trueScale } from './scale.js';

// Upper boundary, lower boundary, color: Cenozoic down to the Hadean.
const BANDS = [
  [0, 66, '#d9b45b'], [66, 252, '#5f9a86'], [252, 539, '#8d9a5f'],
  [539, 2500, '#b96f4e'], [2500, 4031, '#8f4a48'], [4031, 4567, '#54303f'],
];
const PULL_MS = 1500;

// The lever runs in a drill core of rock. Before a trip its notches are evenly spaced;
// once in the past the same core redraws itself at true scale.
export const createCore = ({ notches, destinationOf, stops, onPull, onRelease, onRefuse }) => {
  const slot = document.querySelector('#slot');
  const knob = document.querySelector('#knob');
  const ticks = document.querySelector('#ticks');
  const bands = BANDS.map(([, , color]) => {
    const band = document.createElement('i');
    band.style.backgroundColor = color;
    document.querySelector('#bands').append(band);
    return band;
  });

  let mode = 'lever';
  let position = 0;
  let dragging = false;
  let locked = false;
  let gliding = 0;
  let t = null;

  const place = (value) => {
    position = clamp(value);
    knob.style.top = `${position * 100}%`;
    knob.setAttribute('aria-valuenow', Math.round(position * 100));
  };

  const layOut = () => {
    const at = mode === 'lever' ? (age) => ageToLever(age, notches) : trueScale;
    BANDS.forEach(([from, to], i) => {
      bands[i].style.top = `${at(from) * 100}%`;
      bands[i].style.height = `${(at(to) - at(from)) * 100}%`;
    });
    ticks.replaceChildren(
      ...(mode === 'lever' ? notches : stops.map((s) => s.age)).flatMap((age) => {
        const line = document.createElement('i');
        line.style.top = `${at(age) * 100}%`;
        if (mode !== 'lever') return [line];
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = t.destinations[destinationOf(age)];
        button.style.top = `${Math.min(at(age) * 100, 97)}%`;
        button.addEventListener('click', () => glideTo(age));
        return [line, button];
      }),
    );
  };

  const refuse = () => {
    knob.classList.remove('refuse');
    void knob.offsetWidth;
    knob.classList.add('refuse');
    onRefuse();
  };

  const pullTo = (value) => {
    place(value);
    onPull(leverToAge(position, notches));
  };

  const glideTo = (age) => {
    if (locked || gliding) return;
    const from = position;
    const to = notchPosition(age, notches);
    const began = performance.now();
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : PULL_MS;
    const step = (now) => {
      const k = clamp((now - began) / duration);
      pullTo(from + (to - from) * k * k * (3 - 2 * k));
      if (k < 1) gliding = requestAnimationFrame(step);
      else { gliding = 0; onRelease(age); }
    };
    gliding = requestAnimationFrame(step);
  };

  const fromPointer = (event) => {
    const box = slot.getBoundingClientRect();
    return (event.clientY - box.top) / box.height;
  };
  let grip = 0;
  knob.addEventListener('pointerdown', (event) => {
    if (locked) { refuse(); return; }
    if (gliding) return;
    dragging = true;
    grip = fromPointer(event) - position;
    knob.setPointerCapture(event.pointerId);
  });
  knob.addEventListener('pointermove', (event) => { if (dragging) pullTo(fromPointer(event) - grip); });
  const letGo = () => {
    if (!dragging) return;
    dragging = false;
    onRelease(nearestNotch(position, notches));
  };
  knob.addEventListener('pointerup', letGo);
  knob.addEventListener('pointercancel', letGo);
  knob.addEventListener('keydown', (event) => {
    const move = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 }[event.key];
    if (!move && event.key !== 'Enter') return;
    event.preventDefault();
    if (locked) { refuse(); return; }
    if (gliding) return;
    if (move) pullTo((Math.round(position * notches.length) + move) / notches.length);
    else onRelease(nearestNotch(position, notches));
  });

  return {
    setStrings: (strings) => { t = strings; knob.setAttribute('aria-label', t.lever); layOut(); },
    setMode: (next) => {
      locked = next !== 'lever';
      knob.setAttribute('aria-disabled', locked);
      if (mode !== next) { mode = next; layOut(); }
    },
    showAge: (age, text) => {
      if (mode !== 'lever') place(trueScale(age));
      else if (!dragging && !gliding && age === 0) place(0);
      knob.setAttribute('aria-valuetext', text);
    },
  };
};
