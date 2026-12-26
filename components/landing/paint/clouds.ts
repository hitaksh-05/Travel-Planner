import { noise, random } from './noise';

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * A bank of clouds, lit from above: heaps of round puffs painted back to front,
 * each shaded as a ball and torn at its edge by noise. Every edge of the picture
 * but the lowest fades to nothing, so no rectangle can ever show.
 */
export function paintCloudBank(canvas: HTMLCanvasElement, seed: number): void {
  const width = 900;
  const height = 420;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return;
  const chance = random(seed);
  const texture = noise(seed + 1);
  const torn = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) torn[y * width + x] = texture(x / 34, y / 28, 5) - 0.5;
  }

  // Heaps of puffs, the big ones at the heart of each, as cumulus stands.
  const puffs: [number, number, number][] = [];
  for (let heap = 0; heap < 11; heap++) {
    const cx = (heap + chance() * 0.8 - 0.4) * (width / 10);
    const top = height * (0.34 + chance() * 0.32);
    for (let i = 0; i < 17; i++) {
      const spread = chance();
      const r = 26 + (1 - spread) * 56 * chance() + 12;
      puffs.push([cx + (chance() - 0.5) * 200 * (0.25 + spread), top + spread * (height - top) + r * 0.25, r]);
    }
  }
  puffs.sort((a, b) => a[1] - a[2] - (b[1] - b[2]));

  const image = context.createImageData(width, height);
  const data = image.data;
  const blend = (i: number, lit: number, a: number) => {
    const o = i * 4;
    const under = data[o + 3] / 255;
    const out = a + under * (1 - a);
    if (out <= 0) return;
    // Mauve in the shade, warm white where the sun reaches.
    [172 + 83 * lit, 128 + 116 * lit, 150 + 84 * lit].forEach((value, k) => {
      data[o + k] = (value * a + data[o + k] * under * (1 - a)) / out;
    });
    data[o + 3] = out * 255;
  };
  for (let y = Math.floor(height * 0.62); y < height; y++) {
    for (let x = 0; x < width; x++) blend(y * width + x, 0.42 + torn[y * width + x] * 0.5, smooth(height * 0.62, height * 0.92, y));
  }
  for (const [cx, cy, r] of puffs) {
    const reach = r * 1.25;
    for (let y = Math.max(0, Math.floor(cy - reach)); y < Math.min(height, cy + reach); y++) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x < Math.min(width, cx + reach); x++) {
        const i = y * width + x;
        const dx = (x - cx) / r;
        const dy = (y - cy) / r;
        const d = Math.sqrt(dx * dx + dy * dy) + torn[i] * 0.75;
        if (d >= 1.04) continue;
        const lit = Math.min(1, Math.max(0, 0.46 - dy * 0.55 - dx * 0.22 + torn[i] * 0.45));
        blend(i, lit, smooth(1.04, 0.62, d) * 0.92);
      }
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data[(y * width + x) * 4 + 3] *= smooth(0, width * 0.09, Math.min(x, width - 1 - x)) * smooth(0, height * 0.18, y);
    }
  }
  context.putImageData(image, 0, 0);
}
