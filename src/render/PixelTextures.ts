import * as THREE from 'three';
import { PALETTE, SEASONAL_PRESETS } from '../content/palette';
import { createRng } from '../sim/rng';
import type { Season } from '../sim/state';
import { paintMeadow } from './MeadowPaint';

export const TEXELS_PER_TILE = 16;
export const SLOT_INNER_SIZE = 32;
export const SLOT_GUTTER_PX = 2;
export const SLOT_STRIDE_PX = SLOT_INNER_SIZE + SLOT_GUTTER_PX * 2; // 36px

export interface AtlasSlot {
  readonly col: number;
  readonly row: number;
}

export interface AtlasSpec {
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly height: number;
}

export const TERRAIN_ATLAS_SPEC: AtlasSpec = {
  cols: 5,
  rows: 2,
  width: 5 * SLOT_STRIDE_PX,
  height: 2 * SLOT_STRIDE_PX,
};

export const ARCH_ATLAS_SPEC: AtlasSpec = {
  cols: 5,
  rows: 2,
  width: 5 * SLOT_STRIDE_PX,
  height: 2 * SLOT_STRIDE_PX,
};

export const FOLIAGE_ATLAS_SPEC: AtlasSpec = {
  cols: 3,
  rows: 2,
  width: 3 * SLOT_STRIDE_PX,
  height: 2 * SLOT_STRIDE_PX,
};

export const EMISSIVE_ATLAS_SPEC: AtlasSpec = {
  cols: 2,
  rows: 1,
  width: 2 * SLOT_STRIDE_PX,
  height: 1 * SLOT_STRIDE_PX,
};

export const TERRAIN_SLOTS = {
  grass: { col: 0, row: 0 },
  dirt: { col: 1, row: 0 },
  stone: { col: 2, row: 0 },
  wood: { col: 3, row: 0 },
  tilledWet: { col: 4, row: 0 },
  cliff: { col: 0, row: 1 },
  basin: { col: 1, row: 1 },
  tilledDry: { col: 2, row: 1 },
  stairs: { col: 3, row: 1 },
  hearthRug: { col: 4, row: 1 },
} as const satisfies Record<string, AtlasSlot>;

export const ARCH_SLOTS = {
  plasterTimber: { col: 0, row: 0 },
  roofTerracotta: { col: 1, row: 0 },
  dressedStone: { col: 2, row: 0 },
  cedarPlanks: { col: 3, row: 0 },
  slateTrim: { col: 0, row: 1 },
  timberDoor: { col: 1, row: 1 },
  treeBark: { col: 2, row: 1 },
  bridgeStone: { col: 3, row: 1 },
  canvas: { col: 4, row: 0 },
  tradeSigns: { col: 4, row: 1 },
} as const satisfies Record<string, AtlasSlot>;

export const FOLIAGE_SLOTS = {
  pineNeedles: { col: 0, row: 0 },
  leafCanopy: { col: 1, row: 0 },
  accentCanopy: { col: 2, row: 0 },
  grassTuft: { col: 0, row: 1 },
  wildflower: { col: 1, row: 1 },
  flowerBox: { col: 2, row: 1 },
} as const satisfies Record<string, AtlasSlot>;

export const EMISSIVE_SLOTS = {
  windowPane: { col: 0, row: 0 },
  lanternGlass: { col: 1, row: 0 },
} as const satisfies Record<string, AtlasSlot>;

export interface SeasonalTextureBundle {
  readonly season: Season;
  readonly terrainAtlas: THREE.Texture;
  readonly archAtlas: THREE.Texture;
  readonly foliageAtlas: THREE.Texture;
  readonly emissiveAtlas: THREE.Texture;
}

type Rgb = readonly [number, number, number];

function parseHexRgb(hex: string): Rgb {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

class PixelSurface {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  setPixel(x: number, y: number, rgb: Rgb, alpha = 255): void {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return;
    }
    const idx = (iy * this.width + ix) * 4;
    this.data[idx] = rgb[0];
    this.data[idx + 1] = rgb[1];
    this.data[idx + 2] = rgb[2];
    this.data[idx + 3] = alpha;
  }

  getPixel(x: number, y: number): [number, number, number, number] {
    const ix = Math.max(0, Math.min(this.width - 1, Math.floor(x)));
    const iy = Math.max(0, Math.min(this.height - 1, Math.floor(y)));
    const idx = (iy * this.width + ix) * 4;
    return [
      this.data[idx] ?? 0,
      this.data[idx + 1] ?? 0,
      this.data[idx + 2] ?? 0,
      this.data[idx + 3] ?? 255,
    ];
  }

  paintSlot(
    slot: AtlasSlot,
    painter: (setLocal: (lx: number, ly: number, rgb: Rgb, alpha?: number) => void) => void,
    wrapEdges = true,
  ): void {
    const ox = slot.col * SLOT_STRIDE_PX + SLOT_GUTTER_PX;
    const oy = slot.row * SLOT_STRIDE_PX + SLOT_GUTTER_PX;

    const setLocal = (lx: number, ly: number, rgb: Rgb, alpha = 255) => {
      const wx = ((lx % SLOT_INNER_SIZE) + SLOT_INNER_SIZE) % SLOT_INNER_SIZE;
      const wy = ((ly % SLOT_INNER_SIZE) + SLOT_INNER_SIZE) % SLOT_INNER_SIZE;
      this.setPixel(ox + wx, oy + wy, rgb, alpha);
    };

    painter(setLocal);

    for (let gy = -SLOT_GUTTER_PX; gy < SLOT_INNER_SIZE + SLOT_GUTTER_PX; gy += 1) {
      for (let gx = -SLOT_GUTTER_PX; gx < SLOT_INNER_SIZE + SLOT_GUTTER_PX; gx += 1) {
        if (gx >= 0 && gx < SLOT_INNER_SIZE && gy >= 0 && gy < SLOT_INNER_SIZE) {
          continue;
        }
        const sx = wrapEdges
          ? ((gx % SLOT_INNER_SIZE) + SLOT_INNER_SIZE) % SLOT_INNER_SIZE
          : Math.max(0, Math.min(SLOT_INNER_SIZE - 1, gx));
        const sy = wrapEdges
          ? ((gy % SLOT_INNER_SIZE) + SLOT_INNER_SIZE) % SLOT_INNER_SIZE
          : Math.max(0, Math.min(SLOT_INNER_SIZE - 1, gy));
        const [r, g, b, a] = this.getPixel(ox + sx, oy + sy);
        this.setPixel(ox + gx, oy + gy, [r, g, b], a);
      }
    }
  }

  toThreeTexture(): THREE.Texture {
    let texture: THREE.Texture;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = this.width;
      canvas.height = this.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(this.width, this.height);
        img.data.set(this.data);
        ctx.putImageData(img, 0, 0);
      }
      texture = new THREE.CanvasTexture(canvas);
    } else {
      const dataTex = new THREE.DataTexture(
        new Uint8Array(this.data),
        this.width,
        this.height,
        THREE.RGBAFormat,
        THREE.UnsignedByteType,
      );
      texture = dataTex;
    }

    // Critical for PixelToonMaterial's fwidth-clamped samplePixelSharp anti-Moire filter.
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.flipY = false;
    texture.needsUpdate = true;
    return texture;
  }
}

const C = {
  springLight: parseHexRgb(PALETTE.springGrassLight),
  springMid: parseHexRgb(PALETTE.springGrassMid),
  springDark: parseHexRgb(PALETTE.springLeafDark),
  springDeep: parseHexRgb(PALETTE.springForestDeep),
  blossomPink: parseHexRgb(PALETTE.blossomPink),
  blossomLight: parseHexRgb(PALETTE.blossomLight),

  summerLight: parseHexRgb(PALETTE.summerEmerald),
  summerDark: parseHexRgb(PALETTE.summerDeepGreen),
  sunflower: parseHexRgb(PALETTE.sunflowerGold),

  autumnOchre: parseHexRgb(PALETTE.autumnOchre),
  mapleCrimson: parseHexRgb(PALETTE.mapleCrimson),
  warmBark: parseHexRgb(PALETTE.warmBark),
  goldenGrass: parseHexRgb(PALETTE.goldenGrass),

  snowLight: parseHexRgb(PALETTE.snowHighlight),
  snowShadow: parseHexRgb(PALETTE.snowShadow),
  winterPine: parseHexRgb(PALETTE.winterPine),
  iceBlue: parseHexRgb(PALETTE.iceBlue),

  dryTilled: parseHexRgb(PALETTE.dryTilled),
  wetTilled: parseHexRgb(PALETTE.wetTilled),
  stone: parseHexRgb(PALETTE.stone),
  darkStone: parseHexRgb(PALETTE.darkStone),
  sand: parseHexRgb(PALETTE.sand),

  cream: parseHexRgb(PALETTE.creamPlaster),
  cedar: parseHexRgb(PALETTE.warmCedar),
  terracotta: parseHexRgb(PALETTE.roofTerracotta),
  slate: parseHexRgb(PALETTE.slate),
  night: parseHexRgb(PALETTE.nightAmbient),

  lantern: parseHexRgb(PALETTE.warmLantern),
  hearth: parseHexRgb(PALETTE.hearthOrange),
  waterShallow: parseHexRgb(PALETTE.waterShallow),
  waterMid: parseHexRgb(PALETTE.waterMid),
} as const;

type Brush = (x: number, y: number, color: Rgb) => void;

function fill(set: Brush, color: Rgb) {
  for (let y = 0; y < SLOT_INNER_SIZE; y++) {
    for (let x = 0; x < SLOT_INNER_SIZE; x++) set(x, y, color);
  }
}

function stamp(set: Brush, x: number, y: number, rows: string[], inks: Record<string, Rgb>) {
  rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      const color = inks[row[dx]!];
      if (color) set(x + dx, y + dy, color);
    }
  });
}

const meadows = new WeakMap<THREE.Texture, THREE.DataTexture>();

export function getMeadowTexture(atlas?: THREE.Texture | null) {
  return atlas ? meadows.get(atlas) : undefined;
}

function getSeasonalGroundColors(season: Season) {
  const preset = SEASONAL_PRESETS[season];
  const light = parseHexRgb(preset.grassLight);
  const mid = parseHexRgb(preset.grassMid);
  const dark = parseHexRgb(preset.foliageDark);
  if (season === 'winter') {
    return {
      base: mixRgb(light, mid, 0.24),
      light,
      shade: mixRgb(light, mid, 0.48),
      pool: mixRgb(light, mid, 0.67),
      blade: mid,
      tip: light,
      petal: light,
      heart: C.iceBlue,
    };
  }
  const petals = {
    spring: [C.blossomPink, C.blossomLight],
    summer: [C.snowLight, C.sunflower],
    autumn: [C.sunflower, C.mapleCrimson],
  } as const;
  const [petal, heart] = petals[season];
  return {
    base: mixRgb(light, mid, 0.32),
    light: mixRgb(light, C.sunflower, 0.07),
    shade: mixRgb(light, mid, 0.55),
    pool: mixRgb(mid, dark, 0.08),
    blade: mixRgb(mid, dark, 0.48),
    tip: mixRgb(light, C.sand, 0.24),
    petal,
    heart,
  };
}

function buildTerrainAtlas(season: Season): THREE.Texture {
  const surface = new PixelSurface(TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height);
  const gColors = getSeasonalGroundColors(season);

  surface.paintSlot(TERRAIN_SLOTS.grass, (set) => {
    fill(set, gColors.base);
    const inks = { s: gColors.shade, h: gColors.light, b: mixRgb(gColors.base, gColors.blade, 0.5) };
    stamp(set, 2, 4, ['   hh', ' hhb  sss', '  bsssss', ' sss'], inks);
    stamp(set, 22, 10, [' h   h', ' hhsbb', '  ss'], inks);
    stamp(set, 15, 21, ['    hh', ' hhbb', '  sss hh', '     ss'], inks);
    stamp(set, 30, 26, ['   ss', ' sss hh', '   bb'], inks);
  });

  surface.paintSlot(TERRAIN_SLOTS.dirt, (set) => {
    const base = mixRgb(C.dryTilled, C.sand, 0.29);
    const inks = {
      s: mixRgb(base, C.warmBark, 0.22),
      h: mixRgb(base, C.sand, 0.2),
      p: mixRgb(C.sand, C.stone, 0.44),
      d: mixRgb(base, C.wetTilled, 0.33),
    };
    fill(set, base);
    stamp(set, 3, 5, ['    hhhhh', '  hhhhhhhhh  hh', 'hhhhhhh'], inks);
    stamp(set, 20, 13, ['    ss', ' ppssss  p', '  dd ssss'], inks);
    stamp(set, 7, 23, ['  p   ss', '  dssss', 'ssss'], inks);
    stamp(set, 25, 28, ['    hhhh', ' hhhhhhhhh'], inks);
    if (season === 'winter') {
      stamp(set, 25, 3, ['  ss  ss', ' ssshh', '   ss'], { s: C.snowShadow, h: C.snowLight });
    }
  });

  surface.paintSlot(TERRAIN_SLOTS.stone, (set) => {
    const mortar = mixRgb(C.darkStone, C.stone, 0.36);
    const rim = mixRgb(C.stone, C.cream, 0.29);
    const shade = mixRgb(C.stone, C.slate, 0.38);
    const rng = createRng(303);
    const faces = [C.stone, mixRgb(C.stone, C.sand, 0.13), mixRgb(C.stone, C.slate, 0.12)];
    fill(set, mortar);
    for (let y = 0; y < 32; y += 8) {
      const offset = (y / 8 % 2) * 4;
      for (let x = offset; x < 32; x += 8) {
        const face = rng.pick(faces);
        const inks = { h: rim, f: face, s: shade, t: mixRgb(face, rim, 0.4) };
        stamp(set, x + 1, y + 1, [
          ' hhhht ', 'htttffs', 'htffffs', 'tfffffs', 'ffffffs', 'fffffss', ' sssss ',
        ], inks);
        if (rng.chance(0.3)) stamp(set, x + 3, y + 4, [' tt', 'ts'], inks);
        if (season === 'winter' && rng.chance(0.4)) {
          stamp(set, x, y, ['  ssss', ' sshhhh', '   ss'], { s: C.snowShadow, h: C.snowLight });
        }
      }
    }
  });

  // Warm cedar porch deck planks
  surface.paintSlot(TERRAIN_SLOTS.wood, (set) => {
    const seam = mixRgb(C.warmBark, C.wetTilled, 0.5);
    const plankA = C.cedar;
    const plankB = mixRgb(C.cedar, C.warmBark, 0.26);
    const plankHi = mixRgb(C.cedar, C.sand, 0.28);

    for (let y = 0; y < 32; y += 1) {
      const py = y % 8;
      const plankIdx = Math.floor(y / 8);
      for (let x = 0; x < 32; x += 1) {
        const jointX = (plankIdx * 11 + 6) % 32;
        if (py === 0 || x === jointX) {
          set(x, y, seam);
        } else if (py === 1) {
          set(x, y, plankHi);
        } else if (py === 7) {
          set(x, y, plankB);
        } else {
          const along = (x - jointX + 32) % 32;
          const knot = (py === 3 && along >= 10 && along <= 15) || (py === 4 && along >= 8 && along <= 11);
          set(x, y, knot ? plankB : plankA);
        }
        if ((py === 2 || py === 5) && (x === (jointX + 2) % 32 || x === (jointX + 30) % 32)) {
          set(x, y, C.slate);
        }
      }
    }
  });

  // Cliff ledge wall: lush top grass lip over layered stone & earth
  surface.paintSlot(
    TERRAIN_SLOTS.cliff,
    (set) => {
      const rng = createRng(505);
      for (let y = 0; y < 32; y += 1) {
        for (let x = 0; x < 32; x += 1) {
          const lipDepth = 2 + ((x * 3 + (x >> 2)) % 2);
          if (y < lipDepth) {
            set(x, y, y === lipDepth - 1 ? gColors.blade : gColors.base);
          } else if (y === lipDepth) {
            set(x, y, C.wetTilled);
          } else {
            const row = Math.floor((y - 3) / 5);
            const lx = (x + row * 7) % 10;
            const ly = (y - 3) % 5;
            if (ly === 0 || lx === 0) {
              set(x, y, C.darkStone);
            } else {
              const rock =
                rng.next() < 0.3 ? mixRgb(C.darkStone, C.warmBark, 0.35) : mixRgb(C.stone, C.dryTilled, 0.35);
              set(x, y, ly === 1 ? mixRgb(rock, C.sand, 0.16) : rock);
            }
          }
        }
      }
    },
    false,
  );

  surface.paintSlot(TERRAIN_SLOTS.basin, (set) => {
    const silt = mixRgb(C.wetTilled, C.darkStone, 0.45);
    const inks = {
      s: mixRgb(C.dryTilled, silt, 0.48),
      h: mixRgb(C.sand, C.stone, 0.42),
      p: mixRgb(C.stone, C.darkStone, 0.4),
      d: C.wetTilled,
    };
    fill(set, silt);
    for (const [x, y] of [[2, 4], [21, 14], [7, 24]] as const) {
      stamp(set, x, y, [
        '    ssssss', '  ssshhpsss  ss', ' ss  pppd  hp', '  hp  ddd   d', '   dd',
      ], inks);
    }
    stamp(set, 28, 30, [' ssssss', 'ssssss    ss', '     sssss'], inks);
  });

  // Dry tilled soil rows (#8c5d3c continuous plowed ridges with organic loam grain)
  surface.paintSlot(TERRAIN_SLOTS.tilledDry, (set) => {
    const rng = createRng(650);
    const ridgeHi = mixRgb(C.dryTilled, C.sand, 0.28);
    const ridgeWarm = mixRgb(ridgeHi, C.sand, 0.22);
    const ridgeLo = mixRgb(C.dryTilled, C.cedar, 0.24);
    const slopeShade = mixRgb(C.dryTilled, C.wetTilled, 0.36);
    const trough = mixRgb(C.dryTilled, C.wetTilled, 0.64);
    const troughDeep = mixRgb(C.dryTilled, C.wetTilled, 0.78);
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        const wave = Math.round(Math.sin((x / 32) * Math.PI * 4) * 0.55);
        const furrow = (((y + wave) % 8) + 8) % 8;
        const r = rng.next();
        if (furrow === 0 || furrow === 1) {
          set(x, y, r < 0.26 ? troughDeep : trough);
        } else if (furrow === 2) {
          set(x, y, r < 0.22 ? ridgeWarm : ridgeHi);
        } else if (furrow === 6) {
          set(x, y, r < 0.35 ? ridgeLo : C.dryTilled);
        } else if (furrow === 7) {
          set(x, y, r < 0.5 ? slopeShade : ridgeLo);
        } else {
          set(x, y, r < 0.24 ? ridgeLo : r > 0.88 ? ridgeHi : C.dryTilled);
        }
      }
    }
  });

  // Wet watered tilled soil rows (#4f3222 continuous damp loam with moisture sheen flecks)
  surface.paintSlot(TERRAIN_SLOTS.tilledWet, (set) => {
    const rng = createRng(651);
    const wetDeep = mixRgb(C.wetTilled, [26, 15, 11], 0.44);
    const wetMid = C.wetTilled;
    const wetSheen = mixRgb(C.wetTilled, C.dryTilled, 0.32);
    const moistureGlint = mixRgb(C.wetTilled, C.waterMid, 0.28);
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        const wave = Math.round(Math.sin((x / 32) * Math.PI * 4 + 0.8) * 0.55);
        const furrow = (((y + wave) % 8) + 8) % 8;
        const r = rng.next();
        if (furrow === 0 || furrow === 1) {
          set(x, y, wetDeep);
        } else if (furrow === 2) {
          set(x, y, r < 0.16 ? moistureGlint : wetSheen);
        } else if (furrow === 7) {
          set(x, y, r < 0.48 ? wetDeep : wetMid);
        } else {
          set(x, y, r < 0.26 ? wetDeep : wetMid);
        }
      }
    }
  });

  // Braided woven farmhouse hearth rug
  surface.paintSlot(TERRAIN_SLOTS.hearthRug, (set) => {
    const rugBase = mixRgb(C.terracotta, C.hearth, 0.2);
    const rugGold = C.sunflower;
    const rugCream = C.cream;
    const rugSage = C.springMid;
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        const dx = Math.abs(x - 15.5);
        const dy = Math.abs(y - 15.5);
        const ring = Math.max(dx, dy);
        const weave = (x + y) % 2 === 0;
        if (ring >= 14) {
          set(x, y, C.warmBark);
        } else if (ring >= 11.5) {
          set(x, y, weave ? rugGold : rugBase);
        } else if (ring >= 9.5) {
          set(x, y, rugCream);
        } else if (ring >= 6.5) {
          set(x, y, weave ? rugSage : mixRgb(rugSage, rugCream, 0.25));
        } else {
          set(x, y, weave ? rugBase : mixRgb(rugBase, rugGold, 0.22));
        }
      }
    }
  });

  // Stone stair treads
  surface.paintSlot(TERRAIN_SLOTS.stairs, (set) => {
    for (let y = 0; y < 32; y += 1) {
      const stepY = y % 8;
      for (let x = 0; x < 32; x += 1) {
        if (stepY === 0 || x % 16 === 0) {
          set(x, y, C.darkStone);
        } else if (stepY === 1) {
          set(x, y, mixRgb(C.stone, C.cream, 0.28));
        } else {
          set(x, y, (x + y) % 7 === 0 ? mixRgb(C.stone, C.sand, 0.18) : C.stone);
        }
      }
    }
  });

  const atlas = surface.toThreeTexture();
  meadows.set(atlas, paintMeadow(season, gColors));
  return atlas;
}

function buildArchAtlas(season: Season): THREE.Texture {
  const surface = new PixelSurface(ARCH_ATLAS_SPEC.width, ARCH_ATLAS_SPEC.height);

  surface.paintSlot(ARCH_SLOTS.plasterTimber, (set) => {
    const shadow = mixRgb(C.cream, C.warmBark, 0.19);
    const bevel = mixRgb(C.cedar, C.sand, 0.31);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const dx = (x + 2) % 16;
        const dy = (y + 2) % 16;
        let color = C.cream;
        if (dx === 0 || dy === 0) color = C.warmBark;
        else if (dx === 1 || dy === 1) color = bevel;
        else if (dx < 4 || dy < 4) color = C.cedar;
        else if (dx === 4 || dy === 4) color = shadow;
        set(x, y, color);
      }
    }
    const inks = { b: C.warmBark, p: C.wetTilled, h: bevel };
    for (const x of [0, 16]) {
      for (const y of [0, 16]) {
        stamp(set, x, y, ['ph   bbb', 'b       bb'], inks);
        stamp(set, x, y + 6, [' b', ' b', 'b', 'b'], inks);
      }
    }
  });

  surface.paintSlot(ARCH_SLOTS.roofTerracotta, (set) => {
    const clay = [C.terracotta, mixRgb(C.terracotta, C.hearth, 0.19), mixRgb(C.terracotta, C.cedar, 0.24)];
    const rng = createRng(702);
    for (let y = 0; y < 32; y += 8) {
      const shift = y % 16 === 0 ? 0 : 4;
      for (let x = shift; x < 32; x += 8) {
        const face = rng.pick(clay);
        const inks = {
          f: face,
          h: mixRgb(face, C.hearth, 0.42),
          l: mixRgb(face, C.sand, 0.38),
          s: mixRgb(face, C.warmBark, 0.51),
          d: mixRgb(C.warmBark, C.slate, 0.38),
        };
        stamp(set, x, y, [
          'dsssssss', 'dshhfffs', 'dhhffffs', 'dhfffffs',
          'dffffffs', 'dsllffls', 'sdslllsd', 'fsddddsf',
        ], inks);
        if (rng.chance(0.4)) stamp(set, x + 3, y + 2, ['hh', ' h'], inks);
      }
    }
    if (season === 'winter') {
      const frost = { h: C.snowLight, s: C.snowShadow };
      for (const [x, y] of [[-2, 0], [11, 7], [6, 15], [22, 24]] as const) {
        stamp(set, x, y, [
          '    hhhhh     hh', '  hhhhhhhhhhhhhhh', ' hhhhhhhhhhhhhss',
          '  sshhhhhsshhh', '    shhhs  ss', '     shs', '      s',
        ], frost);
        stamp(set, x + 21, y + 2, [' hhh', 'hhhhh', ' ss'], frost);
      }
    }
  });

  surface.paintSlot(ARCH_SLOTS.dressedStone, (set) => {
    const inks = {
      d: C.darkStone,
      h: mixRgb(C.stone, C.cream, 0.26),
      s: mixRgb(C.stone, C.darkStone, 0.35),
      f: C.stone,
      t: mixRgb(C.stone, C.sand, 0.18),
    };
    for (let y = 0; y < 32; y += 8) {
      for (let x = y % 16; x < 32; x += 16) {
        stamp(set, x, y, [
          'dddddddddddddddd', 'dshhhhhhhhhhhhhs', 'dhffttttfffffffs', 'dhfffftfffffffff',
          'dfffffffffftttff', 'dfffffffffttfffs', 'dffssfffffffffss', 'dsssssssssssssss',
        ], inks);
      }
    }
  });

  surface.paintSlot(ARCH_SLOTS.cedarPlanks, (set) => {
    const inks = {
      h: mixRgb(C.cedar, C.sand, 0.33),
      s: mixRgb(C.cedar, C.warmBark, 0.34),
      b: C.warmBark,
    };
    fill(set, C.cedar);
    for (let y = 0; y < 32; y += 8) {
      for (let x = 0; x < 32; x++) {
        set(x, y, inks.b);
        set(x, y + 1, inks.h);
        set(x, y + 7, inks.s);
      }
      stamp(set, y + 3, y + 2, [
        '      sss', ' sssss   sssss    hh', '    shbbsh    sssss', '      hhhhhh',
      ], inks);
      stamp(set, y + 23, y + 4, ['  hhhh', 'sss'], inks);
    }
  });

  surface.paintSlot(ARCH_SLOTS.slateTrim, (set) => {
    const faces = [C.slate, mixRgb(C.slate, C.stone, 0.14), mixRgb(C.slate, C.darkStone, 0.41)];
    for (let y = 0; y < 32; y += 8) {
      for (let x = y % 16; x < 32; x += 16) {
        const inks = {
          f: faces[(x / 8 + y / 8) % 3]!,
          d: mixRgb(C.slate, C.night, 0.55),
          s: mixRgb(C.slate, C.night, 0.27),
          h: mixRgb(C.slate, C.stone, 0.48),
          t: mixRgb(C.slate, C.stone, 0.28),
        };
        stamp(set, x, y, [
          'dddddddddddddddd', 'dthhhhhhtttthhhs', 'dtffttttttfffffs', 'dtfffttffffffffs',
          'dffffffffffttffs', 'dffffffffttffffs', 'dsffffffffffffss', 'sddssssssssssdds',
        ], inks);
      }
    }
  });

  // Arched plank timber door
  surface.paintSlot(
    ARCH_SLOTS.timberDoor,
    (set) => {
      for (let y = 0; y < 32; y += 1) {
        for (let x = 0; x < 32; x += 1) {
          const plank = x % 6 === 0;
          const border = x <= 2 || x >= 29 || y <= 2;
          if (border) {
            set(x, y, C.warmBark);
          } else if ((y === 9 || y === 22) && x >= 3 && x <= 14) {
            set(x, y, C.slate);
          } else if (x >= 23 && x <= 25 && y >= 15 && y <= 17) {
            set(x, y, C.lantern);
          } else {
            set(x, y, plank ? C.warmBark : y % 7 === 0 ? mixRgb(C.cedar, C.warmBark, 0.2) : C.cedar);
          }
        }
      }
    },
    false,
  );

  surface.paintSlot(ARCH_SLOTS.treeBark, (set) => {
    const inks = {
      d: C.wetTilled,
      h: mixRgb(C.warmBark, C.cedar, 0.65),
      s: mixRgb(C.warmBark, C.wetTilled, 0.56),
    };
    fill(set, C.warmBark);
    for (let x = 0; x < 32; x += 8) {
      for (let y = 0; y < 32; y += 16) {
        stamp(set, x, y + x, [
          ' dh   s', ' dh   s', ' dh    d', '  h    d', '  dh   s', '  dh',
          ' s dh', ' s dh  h', '   dh  h', '  sd   s', '  d   s', ' dh   s',
          ' dh', '  h   h', ' s    h', ' s    s',
        ], inks);
      }
    }
    stamp(set, 4, 10, ['  ss', ' sd h', 'sdhsh', 'sd dh', ' sdh', '  h'], inks);
  });

  // Weathered bridge masonry with moss
  surface.paintSlot(ARCH_SLOTS.bridgeStone, (set) => {

    for (let y = 0; y < 32; y += 1) {
      const row = Math.floor(y / 8);
      const ry = y % 8;
      const shift = (row % 2) * 8;
      for (let x = 0; x < 32; x += 1) {
        const rx = (x + shift) % 16;
        if (ry === 0 || rx === 0) {
          set(x, y, C.darkStone);
        } else {
          set(x, y, ry === 1 ? mixRgb(C.stone, C.sand, 0.16) : mixRgb(C.stone, C.darkStone, 0.18));
        }
      }
    }
    const weathering = season === 'winter'
      ? { h: C.snowLight, s: C.snowShadow }
      : { h: C.springMid, s: C.springDark };
    for (const [x, y] of [[14, 0], [7, 8], [29, 16], [22, 24]] as const) {
      stamp(set, x, y, [' shhhhss   ss', 'hhsss', ' ss', '  s'], weathering);
    }
  });

  surface.paintSlot(ARCH_SLOTS.canvas, (set) => {
    const thread = mixRgb(C.cream, C.sand, 0.28);
    for (let y = 0; y < SLOT_INNER_SIZE; y += 1) {
      for (let x = 0; x < SLOT_INNER_SIZE; x += 1) {
        const stitch = (x + 3 * y) % 11 === 0;
        set(x, y, stitch ? thread : C.cream);
      }
    }
  });

  surface.paintSlot(ARCH_SLOTS.tradeSigns, (set) => {
    const inks: Record<string, Rgb> = {
      '.': C.cream, '#': C.slate, '+': C.sand, 'o': C.sunflower,
      'g': C.springLight, 'G': C.summerDark, 'b': C.warmBark, 'r': C.terracotta,
    };
    const paint = (x: number, y: number, rows: string[]) => {
      rows.forEach((row, dy) => {
        for (let dx = 0; dx < row.length; dx += 1) {
          set(x + dx, y + dy, inks[row[dx]!]!);
        }
      });
    };
    paint(0, 0, [
      'GGGGGGGGGGGGGGGG',
      'Go............oG',
      'G..............G',
      'G.........GGGG.G',
      'G.GGGG...GgggG.G',
      'G.GgggG.GgggG..G',
      'G..GGggGGGGG...G',
      'G....GGGG......G',
      'G......GG......G',
      'G......GG......G',
      'G....+bbbb+....G',
      'G...+boooobb...G',
      'G....bbbbbb....G',
      'G..............G',
      'Go............oG',
      'GGGGGGGGGGGGGGGG',
    ]);
    paint(16, 0, [
      'bbbbbbbbbbbbbbbb',
      'bo############ob',
      'b######o####o##b',
      'b###o#####o####b',
      'b######o#######b',
      'b#####........#b',
      'b#....++++++++#b',
      'b##++++++++++##b',
      'b####+++++++###b',
      'b######+++#####b',
      'b######+++#####b',
      'b#####+++++####b',
      'b####+++++++###b',
      'b##############b',
      'bo############ob',
      'bbbbbbbbbbbbbbbb',
    ]);
    paint(0, 16, [
      'rrrrrrrrrrrr',
      'r..........r',
      'r.bbboobbb.r',
      'r.b++oo++b.r',
      'r.boooooob.r',
      'r.b++oo++b.r',
      'r.b++oo++b.r',
      'r.bbbbbbbb.r',
      'r..........r',
      'rrrrrrrrrrrr',
    ]);
  }, false);

  return surface.toThreeTexture();
}

function buildFoliageAtlas(season: Season): THREE.Texture {
  const surface = new PixelSurface(FOLIAGE_ATLAS_SPEC.width, FOLIAGE_ATLAS_SPEC.height);
  const preset = SEASONAL_PRESETS[season];
  const grassLight = parseHexRgb(preset.grassLight);
  const grassMid = parseHexRgb(preset.grassMid);
  const darkLeaf = parseHexRgb(preset.foliageDark);
  const deepLeaf = parseHexRgb(preset.foliageDeep);
  const accent = parseHexRgb(preset.accent);
  const particleAccent = parseHexRgb(preset.particleAccent);

  const winter = season === 'winter';
  const snow = { h: C.snowLight, s: C.snowShadow };

  surface.paintSlot(FOLIAGE_SLOTS.pineNeedles, (set) => {
    const tips = { spring: C.springMid, summer: C.summerLight, autumn: C.goldenGrass, winter: C.snowShadow };
    const inks = {
      d: winter ? C.slate : C.springDeep,
      m: winter ? C.winterPine : C.springDark,
      h: tips[season],
      t: mixRgb(C.springDark, tips[season], 0.4),
    };
    fill(set, inks.d);
    for (let y = 0; y < 32; y += 8) {
      for (let x = y % 16; x < 32; x += 16) {
        stamp(set, x, y, [
          '      tttt', '    ttthhttm', '  tthhmmmmttmm', ' tthhmmmmmttthhm',
          ' hhmtthhhmmmthhh', 'mm tthmmttmm  mm', '  hhh  mthhm', '  mm   mm  hh',
        ], inks);
        if (winter) stamp(set, x + 1, y, ['    hhhhh', '  hhhhhhhhh', ' hhhssshhhhh', ' ss    sss hh'], snow);
      }
    }
  });

  function crown(set: Brush, base: Rgb, hi: Rgb, lo: Rgb, blossom = false) {
    const inks = {
      h: hi,
      m: base,
      t: mixRgb(base, hi, 0.48),
      s: mixRgb(base, lo, 0.5),
    };
    fill(set, lo);
    const rng = createRng(802);
    for (let y = 0; y < 32; y += 8) {
      for (let x = 0; x < 32; x += 8) {
        const cx = x + rng.nextInt(-1, 1) + (y % 16) / 2;
        const cy = y + rng.nextInt(-1, 1);
        stamp(set, cx, cy, [
          '   tthh', '  ttthhtt', ' hhmmttmmm', 'thhmmmmthh',
          'mmmmttmthh', ' smmhhmmss', '  ssmmms', '     ss',
        ], inks);
        if (blossom && rng.chance(0.64)) {
          stamp(set, cx + 1, cy, [' hh  h', 'hhpphh', ' hhhh', '  hh'], { h: hi, p: C.blossomPink });
        }
        if (winter) stamp(set, cx, cy, ['  hhh', ' hhhhhhh', 'hhsshhhhh', 'ss  sss'], snow);
      }
    }
  }

  surface.paintSlot(FOLIAGE_SLOTS.leafCanopy, (set) => {
    const base = winter ? C.winterPine : mixRgb(grassMid, darkLeaf, 0.35);
    const shade = mixRgb(deepLeaf, base, 0.28);
    crown(set, base, winter ? C.snowShadow : grassLight, shade);
  });

  surface.paintSlot(FOLIAGE_SLOTS.accentCanopy, (set) => {
    const crowns = {
      spring: [C.blossomPink, C.blossomLight, mixRgb(C.blossomPink, C.terracotta, 0.47)],
      summer: [C.summerLight, mixRgb(C.summerLight, C.sunflower, 0.4), C.summerDark],
      autumn: [C.mapleCrimson, C.autumnOchre, C.warmBark],
      winter: [C.snowShadow, C.snowLight, C.iceBlue],
    } as const;
    const [base, hi, lo] = crowns[season];
    crown(set, base, hi, lo, season === 'spring');
  });

  surface.paintSlot(
    FOLIAGE_SLOTS.grassTuft,
    (set) => {
      const grassBase = mixRgb(grassMid, darkLeaf, 0.25);
      const blade = mixRgb(grassMid, grassLight, 0.45);
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          const tip = (x + Math.floor(y / 4)) % 7;
          const depth = y + Math.abs(tip - 3) * 2;
          if (depth < 9) set(x, y, grassLight);
          else if (depth < 18) set(x, y, blade);
          else if (depth < 27) set(x, y, grassMid);
          else set(x, y, grassBase);
        }
      }
    },
    false,
  );

  const hearts = { spring: C.sunflower, summer: C.autumnOchre, autumn: C.warmBark, winter: C.iceBlue };
  const petals = {
    h: season === 'summer' ? mixRgb(C.snowLight, C.cream, 0.3) : particleAccent,
    t: mixRgb(particleAccent, accent, 0.55),
    p: accent,
    c: hearts[season],
    s: mixRgb(accent, darkLeaf, 0.32),
  };

  surface.paintSlot(FOLIAGE_SLOTS.wildflower, (set) => {
    fill(set, petals.p);
    for (let y = 0; y < 32; y += 8) {
      for (let x = (y % 16) / 2; x < 32; x += 8) {
        stamp(set, x, y, [
          '  hhh', '  hhh hh', 'hhhtthhh', 'hhtcctts',
          ' htcctss', ' hhthhh', ' ss hhss', '    ss',
        ], petals);
      }
    }
  });

  surface.paintSlot(FOLIAGE_SLOTS.flowerBox, (set) => {
    fill(set, C.cedar);
    for (let y = 0; y < 18; y++) {
      for (let x = 0; x < 32; x++) set(x, y, y === 17 ? C.warmBark : grassMid);
    }
    for (let x = 0; x < 32; x += 8) {
      stamp(set, x, 2, ['  hh', ' hpphh', 'hpcpph', ' hpps', '  ss'], petals);
      stamp(set, x + 4, 9, ['  hh', ' hpph', 'hhcph', ' spps'], petals);
    }
  });

  return surface.toThreeTexture();
}

function buildEmissiveAtlas(): THREE.Texture {
  const surface = new PixelSurface(EMISSIVE_ATLAS_SPEC.width, EMISSIVE_ATLAS_SPEC.height);

  // Mullioned window glass (daytime sky-tinted glass + warm cream highlights, night emissive adds amber glow)
  surface.paintSlot(
    EMISSIVE_SLOTS.windowPane,
    (set) => {
      const glassMain = mixRgb(C.waterMid, C.cream, 0.38);
      const glassWarm = mixRgb(C.lantern, C.cream, 0.55);
      const frame = C.warmBark;
      const mullion = C.slate;

      for (let y = 0; y < 32; y += 1) {
        for (let x = 0; x < 32; x += 1) {
          const isOuter = x <= 2 || x >= 29 || y <= 2 || y >= 29;
          const isCross = x === 15 || x === 16 || y === 15 || y === 16;
          if (isOuter) {
            set(x, y, frame);
          } else if (isCross) {
            set(x, y, mullion);
          } else if ((x % 16 >= 4 && x % 16 <= 6 && y % 16 >= 4 && y % 16 <= 6)) {
            set(x, y, glassWarm);
          } else {
            set(x, y, glassMain);
          }
        }
      }
    },
    false,
  );

  // Lantern core glass
  surface.paintSlot(
    EMISSIVE_SLOTS.lanternGlass,
    (set) => {
      const glassOuter = mixRgb(C.sand, C.lantern, 0.4);
      const glassCore = C.cream;
      for (let y = 0; y < 32; y += 1) {
        for (let x = 0; x < 32; x += 1) {
          const distCenter = Math.hypot(x - 15.5, y - 15.5);
          if (x <= 1 || x >= 30 || y <= 1 || y >= 30) {
            set(x, y, C.slate);
          } else if (distCenter < 6) {
            set(x, y, glassCore);
          } else {
            set(x, y, glassOuter);
          }
        }
      }
    },
    false,
  );

  return surface.toThreeTexture();
}

export function computeAtlasUVRect(
  spec: AtlasSpec,
  slot: AtlasSlot,
  texelOffsetX = 0,
  texelOffsetY = 0,
  texelWidth = SLOT_INNER_SIZE,
  texelHeight = SLOT_INNER_SIZE,
): { u0: number; v0: number; u1: number; v1: number } {
  const px0 = slot.col * SLOT_STRIDE_PX + SLOT_GUTTER_PX + texelOffsetX;
  const py0 = slot.row * SLOT_STRIDE_PX + SLOT_GUTTER_PX + texelOffsetY;
  const px1 = px0 + texelWidth;
  const py1 = py0 + texelHeight;
  return {
    u0: px0 / spec.width,
    v0: py0 / spec.height,
    u1: px1 / spec.width,
    v1: py1 / spec.height,
  };
}

export class PixelTextures {
  private readonly cache = new Map<Season, SeasonalTextureBundle>();
  private sharedArchAndEmissive: {
    emissiveAtlas: THREE.Texture;
  } | null = null;

  getSeasonBundle(season: Season): SeasonalTextureBundle {
    const existing = this.cache.get(season);
    if (existing) {
      return existing;
    }

    if (!this.sharedArchAndEmissive) {
      this.sharedArchAndEmissive = {
        emissiveAtlas: buildEmissiveAtlas(),
      };
    }

    const bundle: SeasonalTextureBundle = {
      season,
      terrainAtlas: buildTerrainAtlas(season),
      archAtlas: buildArchAtlas(season),
      foliageAtlas: buildFoliageAtlas(season),
      emissiveAtlas: this.sharedArchAndEmissive.emissiveAtlas,
    };
    this.cache.set(season, bundle);
    return bundle;
  }

  dispose(): void {
    for (const bundle of this.cache.values()) {
      meadows.get(bundle.terrainAtlas)?.dispose();
      meadows.delete(bundle.terrainAtlas);
      bundle.terrainAtlas.dispose();
      bundle.archAtlas.dispose();
      bundle.foliageAtlas.dispose();
    }
    this.cache.clear();
    this.sharedArchAndEmissive?.emissiveAtlas.dispose();
    this.sharedArchAndEmissive = null;
  }
}
