import * as THREE from 'three';
import { createRng } from '../sim/rng';
import type { Season } from '../sim/state';

type Rgb = readonly [number, number, number];

interface MeadowColors {
  base: Rgb;
  light: Rgb;
  shade: Rgb;
  pool: Rgb;
  blade: Rgb;
  tip: Rgb;
  petal: Rgb;
  heart: Rgb;
}

export const MEADOW_SIZE = 512;

export function paintMeadow(season: Season, colors: MeadowColors): THREE.DataTexture {
  const rng = createRng(134);
  const size = MEADOW_SIZE;
  const data = new Uint8Array(size * size * 4);
  const wrap = (n: number) => (n + size) % size;
  const position = () => rng.nextInt(0, size - 1);

  function paint(i: number, color: Rgb) {
    data[i] = color[0];
    data[i + 1] = color[1];
    data[i + 2] = color[2];
  }

  function mark(x: number, y: number, color: Rgb) {
    paint((wrap(y) * size + wrap(x)) * 4, color);
  }

  function patch(x: number, y: number, rx: number, ry: number, color: Rgb, wear: number) {
    const lean = rng.nextInt(-5, 5);
    for (let dy = -ry; dy <= ry; dy++) {
      const t = dy / ry;
      const half = Math.round(rx * Math.sqrt(1 - t * t));
      const cx = x + Math.round(lean * t + 2 * Math.sin(t * 5));
      const row = wrap(y + dy) * size;
      for (let dx = -half; dx <= half; dx++) {
        const i = (row + wrap(cx + dx)) * 4;
        paint(i, color);
        data[i + 3] = wear;
      }
    }
  }

  function sprig(x: number, y: number, clover: boolean) {
    const side = rng.pick([-1, 1]);
    mark(x, y, colors.blade);
    mark(x + side, y, colors.blade);
    mark(x + side, y - 1, colors.tip);
    if (clover) {
      mark(x - side, y - 1, colors.blade);
      mark(x, y - 2, colors.tip);
      mark(x, y - 1, colors.pool);
    } else {
      mark(x + 2 * side, y - 1, colors.tip);
    }
  }

  for (let i = 0; i < data.length; i += 4) paint(i, colors.base);
  for (let i = 0; i < 18; i++) {
    const x = position();
    const y = position();
    const tone = rng.pick([colors.shade, colors.light]);
    patch(x, y, rng.nextInt(58, 95), rng.nextInt(24, 51), tone, 35);
    patch(x + 29, y - 16, 38, 22, tone, 35);
  }
  for (let i = 0; i < 74; i++) {
    const x = position();
    const y = position();
    const clover = rng.chance(0.45);
    const tone = clover ? colors.pool : colors.light;
    const radius = rng.nextInt(16, 36);
    patch(x, y, radius, 12, tone, 67);
    const side = rng.pick([-1, 1]);
    patch(x - side * 9, y + 6, radius - 6, 11, tone, 67);
    patch(x + side * 12, y - 11, 10, 4, tone, 67);
    patch(x + side * radius, y + 4, 8, 3, tone, 67);
    for (let n = 0; n < 24; n++) {
      const dx = rng.nextInt(-radius, radius);
      const dy = rng.nextInt(-14, 14);
      sprig(x + dx, y + dy, clover);
    }
  }

  for (let i = 0; i < 38; i++) {
    const x = position();
    const y = position();
    const slope = rng.pick([-1, 1]);
    for (let n = 0; n < 7; n++) {
      if (n === 4 || rng.chance(0.12)) continue;
      const dx = x + 5 * n;
      const dy = y + slope * (2 * n + (n % 2) * 4);
      if (season === 'winter') {
        mark(dx, dy, colors.heart);
        mark(dx + 1, dy, colors.heart);
        mark(dx, dy - 1, colors.shade);
        mark(dx + 1, dy + 1, colors.light);
      } else if (season === 'autumn') {
        mark(dx, dy, colors.heart);
        mark(dx + 1, dy, colors.heart);
        mark(dx + 1, dy - slope, colors.heart);
        mark(dx + 2, dy - slope, colors.petal);
        mark(dx - 1, dy + slope, colors.blade);
      } else {
        const fx = dx + rng.nextInt(-3, 3);
        const fy = dy + rng.nextInt(-5, 5);
        sprig(fx, fy + 2, true);
        mark(fx - 1, fy, colors.petal);
        mark(fx + 1, fy, colors.petal);
        mark(fx, fy, colors.heart);
        if (n < 3) {
          mark(fx, fy - 1, colors.petal);
          mark(fx, fy + 1, colors.petal);
        }
      }
    }
  }

  function gravel(x: number, y: number, amount: number) {
    data[(wrap(y) * size + wrap(x)) * 4 + 3] = amount;
  }

  const gravelRng = createRng(202);
  for (let i = 0; i < 240; i++) {
    const x = gravelRng.nextInt(0, size - 1);
    const y = gravelRng.nextInt(0, size - 1);
    for (let n = 0; n < 4; n++) {
      const dx = x + gravelRng.nextInt(-6, 6);
      const dy = y + gravelRng.nextInt(-4, 4);
      gravel(dx, dy, 255);
      gravel(dx + 1, dy, 194);
      if (n === 0) {
        gravel(dx, dy - 1, 222);
        gravel(dx, dy + 1, 146);
      }
    }
  }

  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
