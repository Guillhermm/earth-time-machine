// Plants and animals drawn as cut-paper shapes over the landscape. Units are fractions of screen height.
const ink = ([r, g, b], alpha = 1) => `rgba(${[r, g, b].map((v) => Math.round(v * 255)).join(',')},${alpha})`;
const darker = (rgb, k) => rgb.map((v) => v * k);

const palm = (c, height, sway) => {
  const lean = height * 0.14;
  c.beginPath();
  c.moveTo(-height * 0.018, 0);
  c.quadraticCurveTo(lean * 0.2, -height * 0.55, lean + sway, -height);
  c.lineTo(lean + sway + height * 0.018, -height);
  c.quadraticCurveTo(lean * 0.2 + height * 0.035, -height * 0.5, height * 0.028, 0);
  c.fill();
  // Angle from horizontal, length, droop: an uneven crown reads as a real palm.
  const fronds = [
    [-0.05, 0.42, 0.34], [0.2, 0.46, 0.4], [0.42, 0.44, 0.36], [0.66, 0.36, 0.2], [0.94, 0.3, 0.1],
    [1.3, 0.33, 0.12], [1.62, 0.31, 0.1], [2.05, 0.36, 0.2], [2.42, 0.45, 0.34], [2.78, 0.47, 0.42], [3.16, 0.4, 0.34],
  ];
  c.save();
  c.translate(lean + sway, -height);
  fronds.forEach(([angle, length, droop], i) => {
    const reach = height * length;
    const wobble = sway * 0.6 * (1 + (i % 3) * 0.3);
    const tip = [Math.cos(angle) * reach + wobble, -Math.sin(angle) * reach + droop * height * 0.55];
    const bend = [Math.cos(angle) * reach * 0.55, -Math.sin(angle) * reach * 0.8 - height * 0.07];
    for (let k = 2; k <= 30; k++) {
      const t = k / 30;
      const x = 2 * (1 - t) * t * bend[0] + t * t * tip[0];
      const y = 2 * (1 - t) * t * bend[1] + t * t * tip[1];
      const leaf = reach * 0.3 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.18));
      const out = Math.sign(Math.cos(angle)) * leaf * 0.42;
      c.beginPath();
      c.moveTo(x - reach * 0.012, y);
      c.lineTo(x + out, y + leaf * (0.82 + 0.18 * Math.sin(k * 2.1 + i)));
      c.lineTo(x + reach * 0.018, y);
      c.fill();
    }
    c.lineWidth = height * 0.007;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(...bend, ...tip);
    c.stroke();
  });
  c.restore();
};

// An araucaria: bare trunk, then upturned branches that each end in a tuft.
const conifer = (c, height, sway) => {
  c.beginPath();
  c.moveTo(-height * 0.017, 0);
  c.lineTo(sway - height * 0.006, -height * 0.96);
  c.lineTo(sway + height * 0.006, -height * 0.96);
  c.lineTo(height * 0.017, 0);
  c.fill();
  const tuft = (x, y, size) => {
    for (let k = 0; k < 9; k++) {
      const angle = -Math.PI * (k / 8);
      c.beginPath();
      c.ellipse(x + Math.cos(angle) * size * 0.75, y + Math.sin(angle) * size * 0.42, size * 0.42, size * 0.2, angle, 0, Math.PI * 2);
      c.fill();
    }
  };
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const y = -height * (0.52 + t * 0.42);
    const x = sway * (0.5 + t * 0.5);
    [-1, 1].forEach((side) => {
      const uneven = 0.86 + 0.14 * Math.sin(i * 3.7 + side);
      const reach = height * (0.2 + 0.1 * Math.sin(Math.PI * (0.25 + t * 0.6))) * uneven;
      const lift = reach * (0.16 + t * 0.4);
      c.lineWidth = height * 0.009;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + side * reach * 0.6, y + reach * 0.16, x + side * reach, y - lift);
      c.stroke();
      tuft(x + side * reach, y - lift, height * 0.05);
      tuft(x + side * reach * 0.68, y - lift * 0.25, height * 0.036);
    });
  }
  tuft(sway, -height * 0.97, height * 0.05);
};

const blades = (count, spread, curl) => (c, height, sway) => {
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1) - 0.5;
    const reach = height * (1 - Math.abs(t) * 0.5) * (0.8 + 0.2 * Math.sin(i * 5.3));
    const x = t * height * spread + sway;
    c.beginPath();
    c.moveTo(t * height * 0.12 - height * 0.014, 0);
    c.quadraticCurveTo(x * 0.35, -reach * 0.8, x, -reach * (1 - curl * Math.abs(t)));
    c.quadraticCurveTo(x * 0.35 + height * 0.05, -reach * 0.7, t * height * 0.12 + height * 0.014, 0);
    c.fill();
  }
};

const mound = (c, height) => {
  c.beginPath();
  c.moveTo(-height * 0.62, 0);
  c.bezierCurveTo(-height * 0.7, -height * 0.75, -height * 0.4, -height, 0, -height);
  c.bezierCurveTo(height * 0.42, -height, height * 0.7, -height * 0.7, height * 0.6, 0);
  c.fill();
  c.save();
  c.globalAlpha *= 0.3;
  c.strokeStyle = '#f3d9a4';
  c.lineWidth = height * 0.025;
  for (let i = 1; i < 4; i++) {
    c.beginPath();
    c.ellipse(0, 0, height * (0.64 - i * 0.04), height * (1 - i * 0.2), 0, Math.PI * 1.08, Math.PI * 1.92);
    c.stroke();
  }
  c.restore();
};

const path = (c, size, d) => {
  c.save();
  c.scale(size / 100, size / 100);
  c.fill(d);
  c.restore();
};

const TITANOSAUR = new Path2D('M-150,-34 C-118,-40 -92,-58 -66,-64 C-40,-72 -8,-74 18,-66 C40,-60 52,-82 64,-112 C72,-134 84,-148 100,-149 C110,-150 121,-145 122,-141 C122,-137 110,-137 102,-136 C90,-133 84,-118 78,-96 C70,-66 58,-44 42,-36 L44,-2 L30,-2 L26,-30 L18,-30 L16,-2 L3,-2 L3,-32 C-14,-28 -28,-28 -38,-32 L-34,-2 L-48,-2 L-53,-30 L-60,-28 L-64,-2 L-77,-2 L-74,-38 C-98,-38 -122,-32 -150,-34 Z');
const TETRAPOD = new Path2D('M-95,-12 C-76,-22 -60,-36 -40,-42 C-14,-50 14,-48 32,-42 C42,-54 60,-58 74,-50 C84,-44 88,-36 84,-31 C74,-27 60,-27 50,-25 C42,-18 36,-16 32,-15 L40,0 L22,0 L16,-14 C0,-11 -16,-11 -26,-14 L-22,0 L-40,0 L-44,-18 C-60,-16 -80,-10 -95,-12 Z');
const CANOE = new Path2D('M-100,-14 C-60,-4 60,-4 104,-18 C92,2 70,8 0,8 C-66,8 -90,2 -100,-14 Z M-44,-6 L-40,-34 C-46,-40 -42,-50 -34,-50 C-26,-50 -22,-40 -28,-34 L-18,-26 L-4,-34 L-2,-30 L-18,-19 L-24,-6 Z M-9,-52 L-5,-53 L4,10 L0,11 Z M32,-6 L36,-32 C30,-38 34,-48 42,-48 C50,-48 54,-38 48,-32 L56,-6 Z');

const SHAPES = { palm, conifer, fern: blades(9, 1.5, 0.7), shrub: blades(13, 1.1, 0.35), mound };

// x is a fraction of the width, y a fraction of the height below the horizon, size a fraction of the height.
const PLACES = {
  palm: [[0.83, 0.49, 0.66], [0.735, 0.5, 0.42], [0.665, 0.45, 0.27]],
  conifer: [[0.82, 0.48, 0.66], [0.74, 0.42, 0.42], [0.885, 0.52, 0.5], [0.66, 0.36, 0.26]],
  fern: [[0.8, 0.46, 0.14], [0.7, 0.5, 0.18], [0.87, 0.52, 0.2], [0.6, 0.44, 0.1]],
  shrub: [[0.82, 0.48, 0.13], [0.71, 0.42, 0.08], [0.6, 0.36, 0.05], [0.88, 0.4, 0.07]],
  mound: [[0.8, 0.46, 0.13], [0.71, 0.4, 0.08], [0.87, 0.36, 0.06], [0.63, 0.34, 0.045], [0.75, 0.3, 0.03]],
};

export const drawSilhouettes = (context, scene, { width, height, horizon, time, rush }) => {
  context.clearRect(0, 0, width, height);
  const ground = height * (0.5 - horizon);
  const dark = darker(scene.near, 0.42);
  const still = 1 - Math.min(1, rush * 1.3);
  const portrait = width < height;
  const at = (x, y, alpha, draw, color = dark) => {
    context.save();
    context.translate(x, y);
    context.globalAlpha = alpha;
    context.fillStyle = ink(color);
    context.strokeStyle = ink(color);
    draw();
    context.restore();
  };

  const { titanosaur = 0, tetrapod = 0, canoe = 0 } = scene.flora;
  // Animals fade quickly: they belong to their stop, not to the whole stretch around it.
  const beast = height * (portrait ? 0.6 : 1);
  const present = (v) => Math.max(0, (v - 0.8) / 0.2) * still;
  if (titanosaur > 0.8) {
    [[0.56, 0.085], [0.645, 0.06], [0.49, 0.045]].forEach(([x, size], i) => {
      at(width * x + Math.sin(time * 0.05 + i) * 6, ground + height * 0.012, present(titanosaur), () => path(context, beast * size, TITANOSAUR), darker(scene.near, 0.6));
    });
  }
  if (tetrapod > 0.8) {
    const x = width * 0.6 + Math.sin(time * 0.06) * width * 0.02;
    at(x, ground + height * 0.17, present(tetrapod), () => path(context, beast * 0.055, TETRAPOD));
  }
  if (canoe > 0.8) {
    at(width * 0.56 + Math.sin(time * 0.08) * width * 0.03, ground + height * 0.13 + Math.sin(time * 0.9) * 1.5, present(canoe), () => path(context, beast * 0.05, CANOE));
  }

  Object.entries(SHAPES).forEach(([name, draw]) => {
    const strength = scene.flora[name] ?? 0;
    if (strength < 0.02) return;
    PLACES[name].slice(0, portrait ? 3 : undefined).forEach(([x, y, size], i) => {
      const sway = Math.sin(time * 0.7 + i * 1.9) * height * size * 0.012;
      at(width * (portrait ? x * 0.95 - 0.05 : x), ground + height * y, strength * still, () => {
        context.scale(i % 2 ? -1 : 1, 1);
        draw(context, height * size * (portrait ? 0.62 : 1), sway);
      });
    });
  });
  context.globalAlpha = 1;
};
