/*
 * The site's own paintings of places: a sky, a sun, distant ranges, a town, a
 * landmark lit from one side, water that mirrors it, and leaves in front. They
 * stand where there is no photo, and decorate only.
 */
import { noise, random, seedOf } from './noise';
import { sceneOf, type Framing, type SceneName } from './names';

interface Palette {
  /** From the top of the sky to the horizon. */
  sky: [string, string, string, string, string];
  sun: string;
  /** Far things fade towards this. */
  haze: string;
  /** Ranges from far to near. */
  ridges: [string, string, string];
  /** The landmark: the side the sun reaches, and the other. */
  lit: string;
  shade: string;
  dark: string;
  window: string;
  water: string;
  leaf: string;
}

const PALETTES: Record<SceneName, Palette> = {
  rome: { sky: ['#4A3358', '#855374', '#C9707A', '#F29E7C', '#FFD3A0'], sun: '#FFE3B0', haze: '#F0AE93', ridges: ['#C08390', '#955D74', '#65405A'], lit: '#F2AC7C', shade: '#7A4356', dark: '#3C2236', window: '#FFD08A', water: '#7B4A68', leaf: '#241420' },
  tokyo: { sky: ['#332C5C', '#604A80', '#A86592', '#E58C93', '#FFC3A6'], sun: '#FFD9C4', haze: '#DC9AAE', ridges: ['#9C76A2', '#6E5084', '#463458'], lit: '#E9867A', shade: '#6C2E4E', dark: '#261A38', window: '#FFDDA0', water: '#54406F', leaf: '#1B1228' },
  paris: { sky: ['#3E3760', '#6F5584', '#B8748C', '#EE9F86', '#FFD6AC'], sun: '#FFE8BE', haze: '#E8AC9C', ridges: ['#B08896', '#82627C', '#57425C'], lit: '#D9906C', shade: '#5C3A50', dark: '#2C1D30', window: '#FFD58E', water: '#68507A', leaf: '#201424' },
  domes: { sky: ['#4F3355', '#8E5070', '#D2716C', '#F8A274', '#FFD89E'], sun: '#FFE6AE', haze: '#F4AE86', ridges: ['#C68680', '#9A5C66', '#6B3C4E'], lit: '#FFC59A', shade: '#94545C', dark: '#442232', window: '#FFDB9C', water: '#82485F', leaf: '#28131C' },
  towers: { sky: ['#2F345C', '#54507E', '#9A6A8E', '#DF8E8A', '#FCC8A4'], sun: '#FFDDBC', haze: '#D29AA4', ridges: ['#9C809C', '#6C5A7E', '#474060'], lit: '#D89C92', shade: '#514466', dark: '#23203A', window: '#FFE0A6', water: '#4C4670', leaf: '#181428' },
  peaks: { sky: ['#3C3F68', '#66608C', '#A87C9C', '#E5A298', '#FFD4B4'], sun: '#FFEBD0', haze: '#D5AAB0', ridges: ['#A48CA8', '#726488', '#48445C'], lit: '#F4C0AC', shade: '#5A4C6C', dark: '#2A2638', window: '#FFD58E', water: '#5E5880', leaf: '#1B1C26' },
  coast: { sky: ['#47395F', '#7E5578', '#C87780', '#F7A37A', '#FFDA9C'], sun: '#FFEBB4', haze: '#F2B292', ridges: ['#BC8490', '#8C5C74', '#5C3C56'], lit: '#F0A880', shade: '#704258', dark: '#372034', window: '#FFD890', water: '#764C6C', leaf: '#21121E' },
};

interface Brush {
  c: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** One unit of the drawing. */
  u: number;
  horizon: number;
  /** Where the landmark stands. */
  mid: number;
  sunX: number;
  p: Palette;
  chance: () => number;
  city: string;
  /** A small picture, which needs no banks around the landmark. */
  tile: boolean;
  tex: (x: number, y: number, octaves?: number) => number;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${a})`;
const mix = (a: string, b: string, t: number) => {
  const [from, to] = [rgb(a), rgb(b)];
  return `#${from.map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

function vertical(c: CanvasRenderingContext2D, top: number, bottom: number, colors: string[]) {
  const gradient = c.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

function glow(b: Brush, x: number, y: number, r: number, color: string, a: number) {
  const gradient = b.c.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, alpha(color, a));
  gradient.addColorStop(0.4, alpha(color, a * 0.35));
  gradient.addColorStop(1, alpha(color, 0));
  b.c.fillStyle = gradient;
  b.c.fillRect(x - r, y - r, r * 2, r * 2);
}

function sky(b: Brush) {
  const { c, w, h, u, horizon, p, chance } = b;
  c.fillStyle = vertical(c, 0, horizon, p.sky);
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < w * 0.12; i++) {
    c.fillStyle = `rgba(255,244,236,${chance() * 0.5})`;
    c.fillRect(chance() * w, chance() ** 2 * horizon * 0.45, u * 1.3, u * 1.3);
  }
  glow(b, b.sunX, horizon - 90 * u, 620 * u, p.sun, 0.85);
  c.fillStyle = alpha(p.sun, 0.96);
  c.beginPath();
  c.arc(b.sunX, horizon - 105 * u, 46 * u, 0, 7);
  c.fill();
  streaks(b);
}

/** Long thin clouds, their bellies catching the last light. */
function streaks(b: Brush) {
  const { w, u, horizon, p, tex } = b;
  const small = document.createElement('canvas');
  const sw = (small.width = 480);
  const sh = (small.height = 200);
  const context = small.getContext('2d')!;
  const image = context.createImageData(sw, sh);
  const [dark, light] = [rgb(mix(p.sky[1], p.sky[2], 0.5)), rgb(mix(p.sun, p.sky[3], 0.4))];
  const scale = w / u / 1400;
  for (let y = 0; y < sh; y++) {
    const low = y / sh;
    for (let x = 0; x < sw; x++) {
      const nx = (x / sw) * scale;
      const cover = tex(nx * 5 + tex(nx * 11, low * 9) * 1.4, low * 17, 5);
      const belly = tex(nx * 5 + tex(nx * 11, low * 9 - 0.3) * 1.4, low * 17 - 0.55, 5);
      const a = Math.max(0, cover - 0.52) * 4.2 * Math.sin(Math.PI * Math.min(1, low * 1.05));
      if (a <= 0) continue;
      const lit = Math.min(1, Math.max(0, (cover - belly) * 5 + low * 0.55));
      const o = (y * sw + x) * 4;
      for (let k = 0; k < 3; k++) image.data[o + k] = dark[k] + (light[k] - dark[k]) * lit;
      image.data[o + 3] = Math.min(0.85, a) * 255;
    }
  }
  context.putImageData(image, 0, 0);
  b.c.drawImage(small, 0, horizon * 0.04, w, horizon * 0.86);
}

/** A range of hills or mountains, its crests lit from the side of the sun. */
function ridge(b: Brush, base: number, height: number, roughness: number, color: string, shift: number, fog = 0.75) {
  const { c, w, h, u, p, tex } = b;
  const step = Math.max(2, 3 * u);
  const top = (x: number) => base - height * tex((x / u / 340) * roughness + shift, shift, 5) ** 1.5 * 2.2;
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) c.lineTo(x, top(x));
  c.lineTo(w, h);
  c.fillStyle = vertical(c, base - height * 1.3, base + 20 * u, [color, mix(color, p.haze, fog)]);
  c.fill();
  c.lineWidth = 2 * u;
  for (let x = 0; x <= w; x += step) {
    const slope = (top(x + step) - top(x)) / step;
    const facing = (x < b.sunX ? -slope : slope) * 1.6;
    if (facing <= 0.05) continue;
    c.strokeStyle = alpha(p.sun, Math.min(0.55, facing * 0.5));
    c.beginPath();
    c.moveTo(x, top(x) + u);
    c.lineTo(x + step, top(x + step) + u);
    c.stroke();
  }
}

/** A band of evening air between near and far. */
function mist(b: Brush, y: number, height: number, a: number) {
  const { c, w, p } = b;
  c.fillStyle = vertical(c, y - height, y + height * 0.4, [alpha(p.haze, 0), alpha(p.haze, a), alpha(p.haze, 0)]);
  c.fillRect(0, y - height, w, height * 1.4);
}

/** Houses with roofs and some lit windows. */
function town(b: Brush, base: number, height: number, color: string, lights: number, skip = 0) {
  const { c, w, u, p, chance, mid } = b;
  for (let x = -20 * u; x < w; ) {
    const bw = (24 + chance() * 46) * u;
    const near = Math.abs(x + bw / 2 - mid) < skip;
    const bh = height * (0.35 + chance() ** 2 * 0.9) * (near ? 0.45 : 1);
    const y = base - bh;
    const fromSun = x + bw / 2 < b.sunX;
    c.fillStyle = color;
    c.fillRect(x, y, bw + 1, bh + 60 * u);
    c.fillStyle = alpha(p.sun, 0.2);
    c.fillRect(fromSun ? x + bw - 3 * u : x, y, 3 * u, bh);
    const roof = chance();
    c.fillStyle = mix(color, p.lit, 0.25);
    c.beginPath();
    if (roof < 0.4) {
      c.moveTo(x - 2 * u, y);
      c.lineTo(x + bw / 2, y - 12 * u);
      c.lineTo(x + bw + 2 * u, y);
    } else if (roof < 0.5) {
      c.arc(x + bw / 2, y, bw * 0.3, Math.PI, 0);
    } else {
      c.rect(x - u, y - 3 * u, bw + 2 * u, 4 * u);
      c.rect(x + chance() * bw * 0.7, y - 10 * u, 6 * u, 8 * u);
    }
    c.fill();
    for (let wy = y + 8 * u; wy < base - 6 * u; wy += 13 * u) {
      for (let wx = x + 5 * u; wx < x + bw - 6 * u; wx += 10 * u) {
        const on = chance() < lights;
        c.fillStyle = on ? alpha(p.window, 0.55 + chance() * 0.45) : alpha(p.dark, 0.35);
        c.fillRect(wx, wy, 3.5 * u, 5.5 * u);
      }
    }
    x += bw + chance() * 5 * u;
  }
}

/** A solid with light falling across it from one side, and grain like stone. */
function solid(b: Brush, path: Path2D, left: number, right: number, lit = b.p.lit, shade = b.p.shade) {
  const { c, u, chance } = b;
  const fromLeft = b.sunX < (left + right) / 2;
  const gradient = c.createLinearGradient(left, 0, right, 0);
  const tones = [lit, mix(lit, shade, 0.45), shade, mix(shade, b.p.dark, 0.45)];
  if (!fromLeft) tones.reverse();
  tones.forEach((tone, i) => gradient.addColorStop([0, 0.34, 0.66, 1][i], tone));
  c.fillStyle = gradient;
  c.fill(path);
  c.save();
  c.clip(path);
  const top = b.horizon - 620 * u;
  for (let i = 0; i < ((right - left) / u) * 7; i++) {
    c.fillStyle = chance() < 0.5 ? 'rgba(40,18,34,0.16)' : 'rgba(255,224,196,0.13)';
    c.fillRect(left + chance() * (right - left), top + chance() * 660 * u, (2 + chance() * 7) * u, 2 * u);
  }
  c.fillStyle = vertical(c, b.horizon - 110 * u, b.horizon + 10 * u, [alpha(b.p.dark, 0), alpha(b.p.dark, 0.5)]);
  c.fillRect(left, b.horizon - 110 * u, right - left, 140 * u);
  c.restore();
}

const polygon = (points: number[]) => {
  const path = new Path2D();
  path.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
  path.closePath();
  return path;
};
const box = (b: Brush, left: number, top: number, right: number, bottom: number, lit?: string, shade?: string) =>
  solid(b, polygon([left, bottom, left, top, right, top, right, bottom]), left, right, lit, shade);

/** A round-headed opening, dark inside, with a lamp at the foot of some. */
function arch(b: Brush, x: number, y: number, width: number, height: number, lamp: number) {
  const { c, p } = b;
  const path = new Path2D();
  path.moveTo(x, y + height);
  path.lineTo(x, y + width / 2);
  path.arc(x + width / 2, y + width / 2, width / 2, Math.PI, 0);
  path.lineTo(x + width, y + height);
  path.closePath();
  c.fillStyle = vertical(c, y, y + height, [p.dark, mix(p.dark, p.shade, 0.35)]);
  c.fill(path);
  if (b.chance() < lamp) {
    c.save();
    c.clip(path);
    glow(b, x + width / 2, y + height, height * 1.1, p.window, 0.95);
    c.restore();
  }
  c.strokeStyle = alpha(p.sun, 0.45);
  c.lineWidth = Math.max(1, width * 0.08);
  c.beginPath();
  c.arc(x + width / 2, y + width / 2, width / 2 + width * 0.08, Math.PI, 0);
  c.stroke();
}

function colosseum(b: Brush) {
  const { u, mid: x, horizon: y } = b;
  const s = 1.18 * u;
  const tier = 74 * s;
  const left = x - 250 * s;
  const right = x + 250 * s;
  // The broken outer wall stands higher on the left.
  const wall = polygon([left, y, left, y - tier * 3.55, x - 90 * s, y - tier * 3.95, x + 45 * s, y - tier * 3.9, x + 62 * s, y - tier * 3.5, x + 96 * s, y - tier * 3.3, x + 108 * s, y - tier * 3.05, right - 40 * s, y - tier * 2.9, right - 26 * s, y - tier * 2.3, right, y - tier * 2.1, right, y]);
  solid(b, wall, left, right);
  [56, 50, 44].forEach((ah, row) => {
    const aw = 24 - row * 2;
    for (let i = 0; i < 13; i++) {
      // Narrower towards the edges, as round walls look.
      const t = (i + 0.5) / 13;
      const ax = x - 250 * s * Math.cos(Math.PI * (0.04 + t * 0.92));
      const narrow = 0.45 + 0.55 * Math.sin(Math.PI * t);
      if (row === 2 && ax > x + 96 * s) continue;
      arch(b, ax - (aw * s * narrow) / 2, y - tier * (row + 1) + 12 * s, aw * s * narrow, ah * s, 0.75);
    }
  });
  for (let i = 0; i < 9; i++) {
    b.c.fillStyle = b.p.dark;
    b.c.fillRect(left + (22 + i * 33) * s, y - tier * 3.45 - (i > 4 ? 10 * s : i * 2 * s), 9 * s, 13 * s);
  }
  for (const level of [1, 2, 3]) {
    const end = level === 3 ? x + 92 * s : right - (level === 2 ? 12 * s : 0);
    b.c.fillStyle = alpha(b.p.sun, 0.55);
    b.c.fillRect(left, y - tier * level, end - left, 4 * s);
    b.c.fillStyle = alpha(b.p.dark, 0.55);
    b.c.fillRect(left, y - tier * level + 4 * s, end - left, 4 * s);
  }
}

function dome(b: Brush, x: number, base: number, r: number) {
  const { c, u, p } = b;
  box(b, x - r, base, x + r, base + r * 0.7);
  for (let i = -3; i <= 3; i++) arch(b, x + (i * r) / 3.6 - r * 0.07, base + r * 0.12, r * 0.14, r * 0.42, 0.7);
  const cap = new Path2D();
  cap.moveTo(x - r, base);
  cap.bezierCurveTo(x - r * 1.1, base - r * 1.1, x - r * 0.2, base - r * 1.25, x, base - r * 1.6);
  cap.bezierCurveTo(x + r * 0.2, base - r * 1.25, x + r * 1.1, base - r * 1.1, x + r, base);
  cap.closePath();
  solid(b, cap, x - r, x + r);
  c.strokeStyle = alpha(p.sun, 0.35);
  c.lineWidth = 2 * u;
  for (const lean of [-0.62, -0.3, 0, 0.3, 0.62]) {
    c.beginPath();
    c.moveTo(x + r * lean * 1.5, base);
    c.quadraticCurveTo(x + r * lean * 1.4, base - r * 1.05, x, base - r * 1.55);
    c.stroke();
  }
  c.fillStyle = p.lit;
  c.fillRect(x - u * 1.5, base - r * 2, u * 3, r * 0.42);
  c.beginPath();
  c.arc(x, base - r * 2, 4 * u, 0, 7);
  c.fill();
}

function domes(b: Brush) {
  const { u, mid: x, horizon: y } = b;
  for (const side of [-1, 1]) {
    const tx = x + side * 225 * u;
    solid(b, polygon([tx - 17 * u, y, tx - 12 * u, y - 285 * u, tx + 12 * u, y - 285 * u, tx + 17 * u, y]), tx - 17 * u, tx + 17 * u);
    for (const at of [110, 200, 285]) box(b, tx - 21 * u, y - (at + 8) * u, tx + 21 * u, y - at * u);
    dome(b, tx, y - 293 * u, 17 * u);
    dome(b, x + side * 118 * u, y - 165 * u, 48 * u);
  }
  box(b, x - 170 * u, y - 135 * u, x + 170 * u, y);
  dome(b, x, y - 222 * u, 100 * u);
  box(b, x - 66 * u, y - 168 * u, x + 66 * u, y);
  arch(b, x - 38 * u, y - 142 * u, 76 * u, 142 * u, 1);
  for (const i of [-3, -2, 2, 3]) {
    arch(b, x + i * 48 * u - 14 * u, y - 112 * u, 28 * u, 44 * u, 0.8);
    arch(b, x + i * 48 * u - 14 * u, y - 52 * u, 28 * u, 52 * u, 0.8);
  }
}

function eiffel(b: Brush) {
  const { c, u, mid: x, horizon: y, p } = b;
  const top = y - 520 * u;
  const half = (t: number) => (7 + 150 * t ** 2.35) * u; // t: 0 at the top, 1 at the foot
  const tower = new Path2D();
  tower.moveTo(x - half(0), top);
  for (let t = 0.05; t <= 1.001; t += 0.05) tower.lineTo(x - half(t), top + 520 * u * t);
  tower.lineTo(x - 92 * u, y);
  tower.bezierCurveTo(x - 80 * u, y - 112 * u, x + 80 * u, y - 112 * u, x + 92 * u, y);
  tower.lineTo(x + half(1), y);
  for (let t = 1; t >= -0.001; t -= 0.05) tower.lineTo(x + half(t), top + 520 * u * t);
  tower.closePath();
  solid(b, tower, x - 130 * u, x + 130 * u);
  // Ironwork.
  c.save();
  c.clip(tower);
  c.strokeStyle = alpha(p.dark, 0.75);
  c.lineWidth = 2.4 * u;
  for (let at = 0.04; at < 1; at += 0.035 + at * 0.04) {
    const next = at + 0.035 + at * 0.04;
    const [ya, yb, a, e] = [top + 520 * u * at, top + 520 * u * next, half(at), half(next)];
    c.beginPath();
    c.moveTo(x - a, ya);
    c.lineTo(x + e, yb);
    c.moveTo(x + a, ya);
    c.lineTo(x - e, yb);
    c.moveTo(x - e, yb);
    c.lineTo(x + e, yb);
    c.stroke();
  }
  c.restore();
  for (const [t, extra, thick] of [[0.5, 14, 13], [0.76, 18, 17], [0.14, 8, 8]]) {
    const wide = half(t) + extra * u;
    const at = top + 520 * u * t;
    box(b, x - wide, at, x + wide, at + thick * u);
    for (let lamp = -wide + 5 * u; lamp < wide; lamp += 11 * u) glow(b, x + lamp, at + (thick / 2) * u, 7 * u, p.window, 0.95);
  }
  c.fillStyle = p.lit;
  c.fillRect(x - 2 * u, top - 60 * u, 4 * u, 62 * u);
  glow(b, x, top - 60 * u, 26 * u, p.window, 0.9);
}

function fuji(b: Brush) {
  const { c, w, u, horizon: y, mid, p, tex } = b;
  const x = mid - Math.min(120 * u, w * 0.08);
  const peak = y - 400 * u;
  const path = new Path2D();
  path.moveTo(x - 620 * u, y);
  path.bezierCurveTo(x - 330 * u, y - 90 * u, x - 170 * u, peak + 130 * u, x - 72 * u, peak);
  path.quadraticCurveTo(x, peak + 20 * u, x + 72 * u, peak + 4 * u);
  path.bezierCurveTo(x + 170 * u, peak + 130 * u, x + 330 * u, y - 90 * u, x + 620 * u, y);
  path.closePath();
  c.fillStyle = vertical(c, peak, y, [mix(p.ridges[1], p.ridges[0], 0.3), mix(p.ridges[0], p.haze, 0.9)]);
  c.fill(path);
  c.save();
  c.clip(path);
  const snow = new Path2D();
  snow.moveTo(x - 200 * u, peak - 20 * u);
  for (let at = -170; at <= 170; at += 12) {
    snow.lineTo(x + at * u, peak + (70 + tex(at / 37, 3) * 120 - Math.abs(at) * 0.12) * u);
  }
  snow.lineTo(x + 200 * u, peak - 20 * u);
  c.fillStyle = vertical(c, peak, peak + 170 * u, ['#FFE9E0', '#D9ACC0']);
  c.fill(snow);
  c.fillStyle = alpha(b.sunX < x ? p.dark : p.sun, 0.18);
  c.fillRect(x + 8 * u, peak - 20 * u, 640 * u, 440 * u);
  c.restore();
}

function pagoda(b: Brush, x: number, y: number, s: number) {
  const { c, p } = b;
  c.fillStyle = p.lit;
  c.fillRect(x - 3 * s, y - 455 * s, 6 * s, 80 * s);
  for (let i = 0; i < 6; i++) c.fillRect(x - 10 * s, y - (445 - i * 10) * s, 20 * s, 3 * s);
  for (let floor = 0; floor < 5; floor++) {
    const base = y - floor * 74 * s;
    const half = (62 - floor * 7) * s;
    box(b, x - half, base - 52 * s, x + half, base);
    for (let i = -2; i <= 2; i++) {
      c.fillStyle = alpha(p.window, 0.85);
      c.fillRect(x + (i * half) / 2.7 - 5 * s, base - 40 * s, 10 * s, 26 * s);
    }
    const eave = half + 46 * s;
    const roof = new Path2D();
    roof.moveTo(x - eave - 10 * s, base - 66 * s);
    roof.quadraticCurveTo(x - eave * 0.6, base - 44 * s, x, base - 48 * s);
    roof.quadraticCurveTo(x + eave * 0.6, base - 44 * s, x + eave + 10 * s, base - 66 * s);
    roof.quadraticCurveTo(x + half, base - 62 * s, x + half * 0.7, base - 82 * s);
    roof.lineTo(x - half * 0.7, base - 82 * s);
    roof.quadraticCurveTo(x - half, base - 62 * s, x - eave - 10 * s, base - 66 * s);
    solid(b, roof, x - eave, x + eave, mix(p.shade, p.lit, 0.35), p.dark);
  }
}

/** London's clock tower. */
function clockTower(b: Brush, x: number) {
  const { c, u, horizon: y, p } = b;
  box(b, x - 30 * u, y - 330 * u, x + 30 * u, y);
  box(b, x - 36 * u, y - 400 * u, x + 36 * u, y - 330 * u);
  solid(b, polygon([x - 36 * u, y - 400 * u, x - 10 * u, y - 465 * u, x, y - 520 * u, x + 10 * u, y - 465 * u, x + 36 * u, y - 400 * u]), x - 36 * u, x + 36 * u, p.shade, p.dark);
  glow(b, x, y - 365 * u, 70 * u, p.window, 0.8);
  c.fillStyle = '#FFF0C8';
  c.beginPath();
  c.arc(x, y - 365 * u, 24 * u, 0, 7);
  c.fill();
  c.strokeStyle = p.dark;
  c.lineWidth = 3 * u;
  c.beginPath();
  c.moveTo(x, y - 383 * u);
  c.lineTo(x, y - 365 * u);
  c.lineTo(x + 13 * u, y - 357 * u);
  c.stroke();
  for (let wy = y - 310 * u; wy < y - 30 * u; wy += 34 * u) {
    for (const wx of [-18, -4, 10]) arch(b, x + wx * u, wy, 8 * u, 24 * u, 0.5);
  }
}

/** The tall buildings in front, each with its own crown. */
function blocks(b: Brush) {
  const { c, u, mid, horizon: y, p, chance } = b;
  const shapes: [number, number, number, number][] = [
    [-260, 54, 230, 0], [-190, 66, 330, 1], [-105, 72, 250, 0], [-20, 84, 470, 2], [80, 62, 300, 1], [160, 76, 380, 0], [250, 58, 220, 1],
  ];
  // The same buildings in another order for each city.
  const places = shapes.map(([at]) => at).sort(() => chance() - 0.5);
  for (const [i, [, width, height, crown]] of shapes.entries()) {
    const at = places[i];
    const x = mid + at * u;
    const [bw, bh] = [width * u, height * u];
    const points = crown === 2
      ? [x, y, x, y - bh * 0.8, x + bw * 0.14, y - bh * 0.8, x + bw * 0.14, y - bh * 0.95, x + bw * 0.45, y - bh, x + bw * 0.45, y - bh - 90 * u, x + bw * 0.55, y - bh - 90 * u, x + bw * 0.55, y - bh, x + bw * 0.86, y - bh * 0.95, x + bw * 0.86, y - bh * 0.8, x + bw, y - bh * 0.8, x + bw, y]
      : crown === 1
        ? [x, y, x, y - bh, x + bw, y - bh - 34 * u, x + bw, y]
        : [x, y, x, y - bh, x + bw, y - bh, x + bw, y];
    solid(b, polygon(points), x, x + bw);
    for (let wy = y - bh + 14 * u; wy < y - 8 * u; wy += 13 * u) {
      const floor = chance();
      for (let wx = x + 6 * u; wx < x + bw - 8 * u; wx += 9 * u) {
        c.fillStyle = chance() < 0.22 + floor * 0.3 ? alpha(p.window, 0.5 + chance() * 0.5) : alpha(p.sun, 0.1);
        c.fillRect(wx, wy, 5 * u, 6 * u);
      }
    }
  }
}

function peaks(b: Brush) {
  const { c, w, u, horizon: y, mid, p, tex } = b;
  const mountain = (x: number, height: number, half: number, color: string) => {
    const top = y - height * u;
    const edge: number[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40 - 0.5;
      edge.push(x + t * 2 * half * u, top + Math.abs(t * 2) ** 0.9 * height * u + (tex(i / 4 + x / 90, height, 4) - 0.5) * 70 * u * Math.min(1, Math.abs(t) * 8));
    }
    const path = polygon([...edge, x + half * u, y + 40 * u, x - half * u, y + 40 * u]);
    c.fillStyle = vertical(c, top, y, [color, mix(color, p.haze, 0.8)]);
    c.fill(path);
    c.save();
    c.clip(path);
    // Snow above a torn line, lit on the side of the sun.
    const fromLeft = b.sunX < x;
    for (const side of [-1, 1]) {
      const snow = new Path2D();
      snow.moveTo(x, top - 20 * u);
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        snow.lineTo(x + side * t * half * 0.62 * u, top + (height * (0.2 + 0.25 * t) + (i % 2) * 34 * tex(i + x, 1)) * u);
      }
      snow.lineTo(x + side * half * u, top - 20 * u);
      c.fillStyle = (side < 0) === fromLeft ? mix('#FFF0E6', p.lit, 0.25) : mix(p.shade, '#D8C8E0', 0.5);
      c.fill(snow);
    }
    c.restore();
  };
  mountain(mid - 300 * u, 280, 340, p.ridges[1]);
  mountain(mid + 310 * u, 320, 380, p.ridges[1]);
  mountain(mid, 450, Math.max(420, w / u / 4), mix(p.ridges[1], p.ridges[2], 0.5));
}

/** A rock in the sea with a lighthouse and a few houses. */
function headland(b: Brush) {
  const { c, u, mid: x, horizon: y, p } = b;
  const rock = polygon([x - 90 * u, y, x - 40 * u, y - 70 * u, x + 30 * u, y - 96 * u, x + 130 * u, y - 80 * u, x + 190 * u, y - 112 * u, x + 260 * u, y - 60 * u, x + 330 * u, y]);
  solid(b, rock, x - 90 * u, x + 330 * u, mix(p.lit, p.shade, 0.5), p.dark);
  const lx = x + 40 * u;
  solid(b, polygon([lx - 24 * u, y - 90 * u, lx - 15 * u, y - 300 * u, lx + 15 * u, y - 300 * u, lx + 24 * u, y - 90 * u]), lx - 24 * u, lx + 24 * u, '#FFDCC0', p.shade);
  c.fillStyle = p.dark;
  c.fillRect(lx - 22 * u, y - 308 * u, 44 * u, 8 * u);
  c.fillRect(lx - 3 * u, y - 352 * u, 6 * u, 20 * u);
  c.beginPath();
  c.arc(lx, y - 326 * u, 16 * u, Math.PI, 0);
  c.fill();
  glow(b, lx, y - 318 * u, 90 * u, p.window, 0.95);
  c.fillStyle = p.window;
  c.fillRect(lx - 9 * u, y - 325 * u, 18 * u, 17 * u);
  for (let i = 0; i < 6; i++) {
    const hx = x + (108 + i * 26) * u;
    const hy = y - (118 - Math.abs(i - 3) * 11) * u;
    solid(b, polygon([hx, hy + 45 * u, hx, hy, hx + 11 * u, hy - 14 * u, hx + 22 * u, hy, hx + 22 * u, hy + 45 * u]), hx, hx + 22 * u, '#FFD0B0', p.shade);
    c.fillStyle = p.window;
    c.fillRect(hx + 8 * u, hy + 8 * u, 6 * u, 9 * u);
  }
}

function boat(b: Brush, x: number, y: number, s: number) {
  const { c, p } = b;
  c.fillStyle = p.dark;
  c.beginPath();
  c.moveTo(x - 60 * s, y - 10 * s);
  c.quadraticCurveTo(x, y + 14 * s, x + 70 * s, y - 16 * s);
  c.quadraticCurveTo(x, y - 2 * s, x - 60 * s, y - 10 * s);
  c.fill();
  c.fillStyle = mix(p.lit, '#FFFFFF', 0.3);
  c.beginPath();
  c.moveTo(x - 4 * s, y - 110 * s);
  c.quadraticCurveTo(x + 42 * s, y - 56 * s, x + 40 * s, y - 18 * s);
  c.lineTo(x - 4 * s, y - 14 * s);
  c.fill();
  c.fillStyle = p.dark;
  c.fillRect(x - 6 * s, y - 116 * s, 2.5 * s, 108 * s);
}

/** Everything above the water, mirrored, broken by ripples and darker with depth. */
function water(b: Brush) {
  const { c, w, h, u, horizon, p, chance, tex } = b;
  const depth = h - horizon;
  if (depth <= 0) return;
  const above = document.createElement('canvas');
  above.width = c.canvas.width;
  above.height = c.canvas.height;
  above.getContext('2d')!.drawImage(c.canvas, 0, 0);
  const ratio = c.canvas.width / w;
  c.fillStyle = vertical(c, horizon, h, [mix(p.water, p.haze, 0.55), p.water, p.dark]);
  c.fillRect(0, horizon, w, depth);
  const row = Math.max(1, 2 * u);
  c.save();
  // The copy holds the picture as it lies on the canvas, mirrored or not.
  if (b.city === 'kyoto') {
    c.translate(w, 0);
    c.scale(-1, 1);
  }
  for (let y = 0; y < depth; y += row) {
    const source = horizon - y * 1.25 - row;
    if (source < 0) break;
    const near = y / depth;
    const sway = (tex(y / (7 * u) / (1 + near * 3), 5, 3) - 0.5) * (8 + near * 90) * u;
    c.globalAlpha = 0.78 * (1 - near * 0.7);
    c.drawImage(above, 0, source * ratio, above.width, row * ratio, sway, horizon + y, w, row + 0.5);
  }
  c.restore();
  // Glints: a path of light under the sun, and ripples everywhere.
  for (let i = 0; i < (w * depth) / (u * u) / 420; i++) {
    const t = chance() ** 1.6;
    const y = horizon + t * depth;
    const sunny = i % 3 === 0;
    const x = sunny ? b.sunX + (chance() - 0.5) * (50 + t * 420) * u * chance() * 2 : chance() * w;
    c.fillStyle = sunny ? alpha(p.sun, 0.3 + chance() * 0.6) : chance() < 0.5 ? alpha(p.haze, 0.22) : alpha(p.dark, 0.25);
    c.fillRect(x, y, (6 + t * 46) * u * (0.4 + chance()), (1 + t * 2.4) * u);
  }
  c.fillStyle = alpha(p.sun, 0.18);
  c.fillRect(0, horizon - u, w, 1.5 * u);
}

/** A stone bridge over the water with lamps on it. */
function bridge(b: Brush, from: number, to: number) {
  const { c, u, horizon: y, p } = b;
  if (to - from < 60 * u) return;
  const top = y - 6 * u;
  const spans = Math.max(1, Math.round((to - from) / (110 * u)));
  const span = (to - from) / spans;
  const path = new Path2D();
  path.moveTo(from, top);
  path.lineTo(to, top);
  path.lineTo(to, y + 46 * u);
  for (let i = spans - 1; i >= 0; i--) {
    const x = from + i * span;
    path.lineTo(x + span - 12 * u, y + 46 * u);
    path.bezierCurveTo(x + span - 16 * u, top + 8 * u, x + 16 * u, top + 8 * u, x + 12 * u, y + 46 * u);
    path.lineTo(x, y + 46 * u);
  }
  path.closePath();
  solid(b, path, from, to, mix(p.lit, p.shade, 0.3), p.dark);
  c.fillStyle = alpha(p.sun, 0.6);
  c.fillRect(from, top, to - from, 3 * u);
  for (let x = from + span / 2; x < to; x += span) {
    c.fillStyle = p.dark;
    c.fillRect(x - u, top - 26 * u, 2 * u, 26 * u);
    glow(b, x, top - 28 * u, 24 * u, p.window, 1);
    glow(b, x, y + 72 * u, 18 * u, p.window, 0.5);
  }
}

/** Many small leaves in a heap. */
function foliage(b: Brush, x: number, y: number, rx: number, ry: number, color: string) {
  const { c, u, chance, p } = b;
  const leaves = Math.min(900, ((rx * ry) / (u * u)) * 0.16);
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx * 0.72, ry * 0.72, 0, 0, 7);
  c.fill();
  for (let i = 0; i < leaves; i++) {
    const angle = chance() * 7;
    const far = Math.sqrt(chance()) * 1.08;
    const lx = x + Math.cos(angle) * rx * far;
    const ly = y + Math.sin(angle) * ry * far;
    const lit = far > 0.78 && Math.sin(angle) < 0 && (lx < b.sunX ? Math.cos(angle) > 0 : Math.cos(angle) < 0);
    c.fillStyle = lit ? mix(color, p.lit, 0.45) : color;
    c.beginPath();
    c.ellipse(lx, ly, (3 + chance() * 5) * u, (2 + chance() * 3) * u, chance() * 3, 0, 7);
    c.fill();
  }
}

function umbrellaPine(b: Brush, x: number, base: number, s: number) {
  const { c, p } = b;
  c.strokeStyle = p.leaf;
  c.lineCap = 'round';
  c.lineWidth = 13 * s;
  c.beginPath();
  c.moveTo(x, base);
  c.quadraticCurveTo(x - 10 * s, base - 150 * s, x + 14 * s, base - 260 * s);
  c.stroke();
  c.lineWidth = 6 * s;
  c.beginPath();
  c.moveTo(x + 4 * s, base - 200 * s);
  c.quadraticCurveTo(x - 30 * s, base - 250 * s, x - 68 * s, base - 268 * s);
  c.stroke();
  foliage(b, x + 26 * s, base - 282 * s, 104 * s, 36 * s, p.leaf);
  foliage(b, x - 62 * s, base - 270 * s, 66 * s, 24 * s, p.leaf);
}

function cypress(b: Brush, x: number, base: number, height: number) {
  for (let i = 0; i < 9; i++) {
    const t = i / 9;
    foliage(b, x, base - height * t, height * 0.11 * (1 - t * t * 0.85), height * 0.09, b.p.leaf);
  }
}

/** A bough of blossom hanging into the picture. */
function blossom(b: Brush, x: number, y: number, side: number, s: number) {
  const { c, chance, p } = b;
  c.strokeStyle = p.leaf;
  c.lineCap = 'round';
  c.lineWidth = 9 * s;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x + side * 130 * s, y - 10 * s, x + side * 250 * s, y + 66 * s);
  c.moveTo(x + side * 100 * s, y - 2 * s);
  c.quadraticCurveTo(x + side * 160 * s, y - 60 * s, x + side * 210 * s, y - 52 * s);
  c.stroke();
  for (const [bx, by] of [[60, 0], [130, 8], [190, 34], [248, 68], [170, -48], [212, -52], [100, -20]]) {
    for (let i = 0; i < 38; i++) {
      c.fillStyle = ['#F7B9BE', '#E98EA4', '#FFD7CF', '#C96C8E'][Math.floor(chance() * 4)];
      c.beginPath();
      c.arc(x + side * (bx + (chance() - 0.5) * 70) * s, y + (by + (chance() - 0.5) * 44) * s, (2 + chance() * 5) * s, 0, 7);
      c.fill();
    }
  }
}

function palm(b: Brush, x: number, base: number, side: number, s: number) {
  const { c, p } = b;
  const top = [x - side * 50 * s, base - 300 * s];
  c.strokeStyle = p.leaf;
  c.lineCap = 'round';
  c.lineWidth = 14 * s;
  c.beginPath();
  c.moveTo(x, base);
  c.quadraticCurveTo(x, base - 170 * s, top[0], top[1]);
  c.stroke();
  for (const [dx, dy] of [[-150, 30], [-120, -50], [-30, -100], [70, -80], [140, -10], [110, 70], [-90, 90]]) {
    c.lineWidth = 3 * s;
    c.beginPath();
    c.moveTo(top[0], top[1]);
    c.quadraticCurveTo(top[0] + dx * 0.5 * s, top[1] + (dy * 0.5 - 50) * s, top[0] + dx * s, top[1] + dy * s);
    c.stroke();
    for (let t = 0.12; t < 1; t += 0.055) {
      const px = top[0] + (2 * t * (1 - t) * dx * 0.5 + t * t * dx) * s;
      const py = top[1] + (2 * t * (1 - t) * (dy * 0.5 - 50) + t * t * dy) * s;
      c.lineWidth = 2.4 * s;
      c.beginPath();
      c.moveTo(px - (1 - t * 0.6) * 9 * s, py + (1 - t * 0.5) * 36 * s);
      c.lineTo(px, py);
      c.lineTo(px + (1 - t * 0.6) * 30 * s, py + (1 - t * 0.5) * 24 * s);
      c.stroke();
    }
  }
}

function lamp(b: Brush, x: number, base: number, s: number) {
  const { c, p } = b;
  c.fillStyle = p.leaf;
  c.fillRect(x - 3 * s, base - 190 * s, 6 * s, 190 * s);
  c.fillRect(x - 9 * s, base - 14 * s, 18 * s, 14 * s);
  c.fillRect(x - 22 * s, base - 196 * s, 44 * s, 4 * s);
  for (const side of [-22, 0, 22]) {
    const ly = base - (side ? 204 : 222) * s;
    glow(b, x + side * s, ly, 58 * s, p.window, 0.95);
    c.fillStyle = '#FFF0C8';
    c.beginPath();
    c.arc(x + side * s, ly, 7 * s, 0, 7);
    c.fill();
  }
}

function birds(b: Brush, x: number, y: number) {
  const { c, u, chance, p } = b;
  c.strokeStyle = alpha(p.dark, 0.65);
  c.lineWidth = 1.6 * u;
  for (let i = 0; i < 9; i++) {
    const bx = x + (chance() - 0.5) * 240 * u;
    const by = y + (chance() - 0.5) * 90 * u;
    const size = (5 + chance() * 6) * u;
    c.beginPath();
    c.moveTo(bx - size, by - size * 0.3);
    c.quadraticCurveTo(bx - size * 0.4, by - size * 0.6, bx, by);
    c.quadraticCurveTo(bx + size * 0.4, by - size * 0.6, bx + size, by - size * 0.3);
    c.stroke();
  }
}

/** Banks in the near corners, so that the eye is led in. */
function frame(b: Brush, trees: (x: number, base: number, side: number) => void) {
  const { c, w, h, u, p } = b;
  if (b.tile) return;
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : w;
    const bank = new Path2D();
    bank.moveTo(edge, h);
    bank.lineTo(edge, h - 190 * u);
    bank.quadraticCurveTo(edge - side * 180 * u, h - 170 * u, edge - side * Math.min(430 * u, w * 0.42), h);
    c.fillStyle = vertical(c, h - 190 * u, h, [mix(p.leaf, p.shade, 0.3), p.leaf]);
    c.fill(bank);
    for (let i = 0; i < 6; i++) foliage(b, edge - side * (20 + i * 55) * u, h - (175 - i * 29) * u, 52 * u, 30 * u, p.leaf);
    trees(edge - side * Math.min(95 * u, w * 0.1), h - 150 * u, side);
  }
}

function grain(b: Brush) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const context = tile.getContext('2d')!;
  const image = context.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = image.data[i + 1] = image.data[i + 2] = b.chance() * 255;
    image.data[i + 3] = 22;
  }
  context.putImageData(image, 0, 0);
  b.c.globalCompositeOperation = 'overlay';
  b.c.fillStyle = b.c.createPattern(tile, 'repeat')!;
  b.c.fillRect(0, 0, b.w, b.h);
  b.c.globalCompositeOperation = 'source-over';
}

const PAINT: Record<SceneName, (b: Brush) => void> = {
  rome(b) {
    const { u, horizon: y, p, mid, w } = b;
    ridge(b, y - 40 * u, 150 * u, 1, p.ridges[0], 1);
    dome(b, mid - 420 * u, y - 150 * u, 46 * u);
    mist(b, y - 50 * u, 90 * u, 0.75);
    town(b, y - 34 * u, 82 * u, mix(p.ridges[1], p.haze, 0.3), 0.14, 300 * u);
    colosseum(b);
    town(b, y, 46 * u, p.ridges[2], 0.22, 300 * u);
    for (const at of [-390, -340, 320, 360, 400]) cypress(b, mid + at * u, y + 2 * u, (110 + ((at + 400) % 70)) * u);
    water(b);
    bridge(b, -20, Math.min(mid - 250 * u, w * 0.36));
    frame(b, (x, base, side) => umbrellaPine(b, x, base, (side < 0 ? 1.15 : 0.9) * u));
  },
  tokyo(b) {
    const { u, horizon: y, p, mid, w, h } = b;
    fuji(b);
    ridge(b, y - 16 * u, 70 * u, 1.4, p.ridges[1], 4, 0.45);
    mist(b, y - 44 * u, 80 * u, 0.7);
    town(b, y - 14 * u, 66 * u, mix(p.ridges[2], p.haze, 0.2), 0.34, 120 * u);
    pagoda(b, mid + 190 * u, y - 6 * u, 0.86 * u);
    town(b, y, 34 * u, p.dark, 0.4);
    water(b);
    boat(b, mid - 250 * u, y + 62 * u, 0.6 * u);
    frame(b, (x, base) => foliage(b, x, base, 110 * u, 70 * u, p.leaf));
    blossom(b, -10, h * 0.44, 1, 1.15 * u);
    blossom(b, w + 10, h * 0.54, -1, u);
  },
  paris(b) {
    const { u, horizon: y, p, mid, w } = b;
    ridge(b, y - 40 * u, 80 * u, 0.8, p.ridges[0], 7);
    town(b, y - 56 * u, 74 * u, mix(p.ridges[0], p.haze, 0.35), 0.12);
    mist(b, y - 50 * u, 90 * u, 0.7);
    town(b, y - 10 * u, 74 * u, p.ridges[1], 0.2, 190 * u);
    eiffel(b);
    town(b, y, 34 * u, p.ridges[2], 0.3, 150 * u);
    for (let at = -460; at <= 460; at += 46) {
      if (Math.abs(at) > 110) foliage(b, mid + at * u, y - 6 * u, 30 * u, 22 * u, mix(p.leaf, p.ridges[2], 0.45));
    }
    water(b);
    bridge(b, Math.max(mid + 210 * u, w * 0.62), w + 20);
    frame(b, (x, base, side) => {
      if (side < 0) return lamp(b, x + 50 * u, base + 20 * u, 1.2 * u);
      for (const [dx, dy, size] of [[0, -90, 1], [-46, -170, 0.75], [34, -205, 0.6], [30, -40, 0.8]]) foliage(b, x + dx * u, base + dy * u, 80 * size * u, 60 * size * u, p.leaf);
      b.c.fillStyle = p.leaf;
      b.c.fillRect(x - 6 * u, base - 90 * u, 12 * u, 110 * u);
    });
  },
  domes(b) {
    const { u, horizon: y, p } = b;
    ridge(b, y - 34 * u, 130 * u, 1.1, p.ridges[0], 12);
    mist(b, y - 46 * u, 90 * u, 0.75);
    town(b, y - 26 * u, 68 * u, mix(p.ridges[1], p.haze, 0.25), 0.15, 260 * u);
    domes(b);
    town(b, y, 30 * u, p.ridges[2], 0.3, 260 * u);
    water(b);
    frame(b, (x, base) => cypress(b, x, base + 10 * u, 250 * u));
  },
  towers(b) {
    const { u, horizon: y, p, mid, w } = b;
    ridge(b, y - 24 * u, 90 * u, 0.9, p.ridges[0], 21);
    town(b, y - 30 * u, 150 * u, mix(p.ridges[0], p.haze, 0.4), 0.1);
    mist(b, y - 40 * u, 100 * u, 0.7);
    town(b, y - 8 * u, 110 * u, p.ridges[1], 0.2, 260 * u);
    if (b.city === 'london') {
      town(b, y - 4 * u, 120 * u, p.ridges[2], 0.3, 90 * u);
      clockTower(b, mid);
    } else {
      blocks(b);
    }
    town(b, y, 32 * u, p.ridges[2], 0.35);
    water(b);
    bridge(b, mid + 260 * u, w + 20);
    frame(b, (x, base) => foliage(b, x, base, 100 * u, 80 * u, p.leaf));
  },
  peaks(b) {
    const { u, horizon: y, p, w } = b;
    peaks(b);
    mist(b, y - 30 * u, 120 * u, 0.85);
    ridge(b, y - 4 * u, 72 * u, 2, p.ridges[2], 33, 0.25);
    for (let x = 0; x < w; x += 17 * u) {
      if (b.chance() < 0.6) cypress(b, x, y + 4 * u, (24 + b.chance() * 40) * u);
    }
    water(b);
    frame(b, (x, base) => cypress(b, x, base + 20 * u, 300 * u));
  },
  coast(b) {
    const { u, horizon: y, p, mid } = b;
    ridge(b, y - 2 * u, 100 * u, 0.7, p.ridges[0], 41, 0.55);
    mist(b, y - 20 * u, 70 * u, 0.8);
    headland(b);
    water(b);
    boat(b, mid - 260 * u, y + 56 * u, 0.9 * u);
    boat(b, mid - 420 * u, y + 24 * u, 0.45 * u);
    frame(b, (x, base, side) => palm(b, x, base + 10 * u, side, (side < 0 ? 1.1 : 0.85) * u));
  },
};

/** Where the landmark and the sun stand, as a share of a wide picture. */
const PLACE: Record<SceneName, [number, number]> = {
  rome: [0.44, 1], tokyo: [0.52, -1], paris: [0.56, -1], domes: [0.46, 1], towers: [0.48, -1], peaks: [0.46, 1], coast: [0.5, -1],
};

/** Paints a city onto a canvas of `width` by `height` CSS pixels. */
export function paintScene(canvas: HTMLCanvasElement, cityKey: string, width: number, height: number, framing: Framing): void {
  const density = Math.min(framing === 'wide' ? 1.5 : 2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const c = canvas.getContext('2d');
  if (!c) return;
  c.scale(density, density);
  const name = sceneOf(cityKey);
  const seed = seedOf(cityKey);
  const tile = framing === 'tile';
  const banner = framing === 'banner';
  const u = tile ? Math.min(height / 640, width / 500) : Math.min(height / (banner ? 540 : 880), width / 760);
  const [at, sunSide] = PLACE[name];
  const mid = tile || width < height ? width / 2 : width * (banner ? 0.72 : at);
  const brush: Brush = {
    c,
    w: width,
    h: height,
    u,
    horizon: height * (tile ? 0.66 : banner ? 0.8 : 0.67),
    mid,
    sunX: mid + sunSide * Math.min(330 * u, width * 0.3),
    p: PALETTES[name],
    chance: random(seed),
    tex: noise(seed),
    tile: tile || banner,
    city: cityKey,
  };
  // Another view of the same kind of place.
  if (cityKey === 'kyoto') {
    c.translate(width, 0);
    c.scale(-1, 1);
  }
  sky(brush);
  birds(brush, mid - sunSide * 260 * u, brush.horizon - 400 * u);
  PAINT[name](brush);
  grain(brush);
}
