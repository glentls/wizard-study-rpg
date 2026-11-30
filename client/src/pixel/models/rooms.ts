import { P, mix, shade } from '../palette';
import { box, cone, cylinder, ellipsoid, lazyModel, model, noise, speckle, type ColorFn, type VoxelModel } from '../voxel';

/**
 * Voxel models for the two interior rooms (laboratory and library), all built lazily because
 * baking needs `document`. Every coordinate below stays inside its model's w x d x h bounds
 * (set() also clips, but staying inside keeps the shapes intentional).
 *
 * World layout (shared by the scenes): the floor is centred on (0, 0); walls stand on the
 * north (-y) and west (-x) sides so the camera (angle ~0.3) looks into the room's open corner.
 */

export const ROOM = { w: 100, d: 72, wall: 38, libWall: 46 } as const;

// ------------------------------------------------------------------ shared materials

/** Carves voxels out (air). */
const AIR: ColorFn = () => null;

const BOOKS = ['#7a1f24', '#3e4f9a', '#3f8a3a', '#6b3fa0', '#a8681c', '#2d7f95', '#9c3a6a', '#55556e'];

/** Stone bricks on a wall face; `u` runs along the wall, z up. */
function bricks(base: string[], mortar: string, seed: number, along: 'x' | 'y'): ColorFn {
  const sp = speckle(base, seed);
  return (x, y, z) => {
    const u = along === 'x' ? x : y;
    const row = Math.floor(z / 4);
    if (z % 4 === 3) return mortar;
    if ((u + (row % 2) * 4) % 8 === 7) return mortar;
    return sp(x, y, z);
  };
}

/** A bookshelf: frame, three (or more) shelves of books with an open front facing +y. */
function shelf(w: number, d: number, h: number, frame: string, books: string[], seed: number, glow?: string): VoxelModel {
  return model(w, d, h, (m) => {
    box(m, 0, 0, 0, w, d, h - 2, speckle([frame, shade(frame, 0.9)], seed));
    box(m, -1, 0, h - 2, w + 1, d, h, shade(frame, 1.25)); // crown (clipped to bounds)
    const bands = Math.floor((h - 4) / 9);
    for (let b = 0; b < bands; b++) {
      const z0 = 2 + b * 9;
      box(m, 1, 1, z0, w - 1, d, z0 + 7, AIR);
      for (let x = 1; x < w - 1; x++) {
        const n = noise(x, b, 0, seed);
        if (n < 0.08) continue; // the odd gap
        const tall = 4 + Math.floor(noise(x, b, 1, seed) * 3);
        const c = glow && n > 0.78 ? glow : books[Math.floor(n * books.length) % books.length]!;
        box(m, x, 2, z0, x + 1, d - 1, z0 + tall, c);
        if (tall > 4) m.set(x, d - 2, z0 + tall - 2, P.gold); // spine band
      }
    }
  });
}

// ------------------------------------------------------------------ laboratory

/** Wooden plank floor with a round purple rug under the table. */
export const labFloor = lazyModel(() =>
  model(ROOM.w, ROOM.d, 2, (m) => {
    const cx = ROOM.w / 2;
    const cy = ROOM.d / 2;
    box(m, 0, 0, 0, ROOM.w, ROOM.d, 2, (x, y, z) => {
      const rx = (x + 0.5 - cx) / 26;
      const ry = (y + 0.5 - cy) / 19;
      const r = rx * rx + ry * ry;
      if (z === 1 && r <= 1) {
        if (r > 0.86) return P.gold;
        if (r > 0.78) return P.purpleDark;
        return noise(x, y, 3) < 0.02 ? P.purpleLight : P.purple;
      }
      const row = Math.floor(y / 4);
      if (y % 4 === 3) return P.woodDark;
      if ((x + row * 7) % 18 === 0) return P.woodDark;
      const n = noise(Math.floor((x + row * 7) / 18), row, 0, 5);
      const base = n < 0.33 ? P.wood : n < 0.66 ? shade(P.wood, 1.08) : shade(P.woodLight, 0.92);
      return noise(x, y, z, 9) < 0.03 ? shade(base, 0.95) : base;
    });
  }),
);

/** Back (north) wall: stone bricks with an arched night-sky window. */
export const labBackWall = lazyModel(() =>
  model(106, 4, ROOM.wall, (m) => {
    box(m, 0, 0, 0, 106, 4, ROOM.wall, bricks([P.stoneDark, shade(P.stoneDark, 1.1), mix(P.stoneDark, P.purpleDark, 0.4)], P.night3, 3, 'x'));
    box(m, 0, 0, ROOM.wall - 2, 106, 4, ROOM.wall, P.woodDark); // beam along the top
    box(m, 0, 0, 0, 106, 4, 2, P.woodDark); // skirting
    // Window: x 45..61, z 13..30, arched top. Frame first, then punch the glass out.
    const inWin = (x: number, z: number, pad: number) => {
      const cx = 53;
      if (x < 45 - pad || x >= 61 + pad || z < 13 - pad) return false;
      if (z < 25) return true;
      const dx = (x + 0.5 - cx) / (8 + pad);
      const dz = (z + 0.5 - 25) / (6 + pad);
      return dx * dx + dz * dz <= 1;
    };
    for (let z = 10; z < 34; z++)
      for (let x = 42; x < 64; x++) {
        if (!inWin(x, z, 1)) continue;
        for (let y = 0; y < 4; y++) m.set(x, y, z, inWin(x, z, 0) ? null : P.woodLight);
      }
    // Mullions (a cross) and a sill.
    for (let z = 13; z < 31; z++) if (inWin(53, z, 0)) m.set(53, 1, z, P.wood);
    for (let x = 45; x < 61; x++) m.set(x, 1, 22, P.wood);
    box(m, 43, 0, 12, 63, 4, 13, P.woodPale);
  }),
);

/** West wall: bricks, with two iron candle sconces. */
export const labSideWall = lazyModel(() =>
  model(4, ROOM.d, ROOM.wall, (m) => {
    box(m, 0, 0, 0, 4, ROOM.d, ROOM.wall, bricks([P.stoneDark, shade(P.stoneDark, 0.95), mix(P.stoneDark, P.purpleDark, 0.35)], P.night3, 7, 'y'));
    box(m, 0, 0, ROOM.wall - 2, 4, ROOM.d, ROOM.wall, P.woodDark);
    box(m, 0, 0, 0, 4, ROOM.d, 2, P.woodDark);
    for (const y of [22, 50]) {
      box(m, 3, y - 1, 18, 4, y + 1, 20, P.black);
      m.set(3, y, 20, P.parchLight);
      m.set(3, y, 21, P.parchLight);
    }
  }),
);

/** Round table (the moodboard's candle-lit summoning table). Top surface at z = 10. */
export const labTable = lazyModel(() =>
  model(30, 30, 14, (m) => {
    cone(m, 15, 15, 6, 3, 0, 3, P.woodDark);
    cylinder(m, 15, 15, 2.6, 3, 8, P.wood);
    cylinder(m, 15, 15, 13.6, 8, 10, (x, y) => {
      const dx = x + 0.5 - 15;
      const dy = y + 0.5 - 15;
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r > 12.6) return P.woodDark;
      return noise(Math.floor(x / 3), y, 0, 11) < 0.5 ? P.woodLight : shade(P.woodLight, 0.92);
    });
    // Candles (wax) around the rim, flames are drawn by the scene.
    for (const [x, y, h] of LAB_CANDLES) box(m, x, y, 10, x + 1, y + 1, 10 + h, P.parchLight);
    // A little stack of books and a scrap of parchment.
    box(m, 4, 13, 10, 8, 18, 11, '#7a1f24');
    box(m, 4, 13, 11, 8, 17, 12, '#3e4f9a');
    box(m, 21, 19, 10, 25, 22, 11, P.parchLight);
  }),
);
/** Candle positions on the table model (x, y, height) — the scene uses these for flames. */
export const LAB_CANDLES: readonly [number, number, number][] = [
  [7, 7, 3],
  [23, 8, 2],
  [21, 24, 3],
  [9, 23, 2],
];

/** Iron cauldron on a little wood fire. Brew surface at z = 11. */
export const labCauldron = lazyModel(() =>
  model(20, 20, 14, (m) => {
    for (const [x, y] of [
      [5, 5],
      [14, 5],
      [9, 15],
    ] as const)
      box(m, x, y, 0, x + 2, y + 2, 3, P.black);
    box(m, 4, 9, 0, 16, 11, 1, P.woodLight);
    box(m, 9, 4, 0, 11, 16, 1, P.wood);
    ellipsoid(m, 10, 10, 8, 8.5, 8.5, 6, speckle(['#2b2638', '#35304a', '#24202f'], 13));
    box(m, 0, 0, 11, 20, 20, 14, AIR);
    cylinder(m, 10, 10, 8.4, 11, 13, '#45405a');
    cylinder(m, 10, 10, 6.8, 11, 13, AIR);
    cylinder(m, 10, 10, 6.8, 11, 12, speckle(['#5bd46a', '#7be37b', '#4ab85a'], 4));
  }),
);

/** Potion rack: a small wooden shelf with coloured bottles. */
export const labPotionRack = lazyModel(() =>
  model(18, 6, 18, (m) => {
    box(m, 0, 0, 0, 18, 6, 1, P.woodDark);
    box(m, 0, 0, 8, 18, 6, 9, P.wood);
    box(m, 0, 0, 16, 18, 6, 17, P.wood);
    box(m, 0, 0, 0, 1, 6, 17, P.woodDark);
    box(m, 17, 0, 0, 18, 6, 17, P.woodDark);
    const cols = [P.pink, P.magic, P.green, P.gold, P.purpleLight, '#ff8a3d'];
    [2, 5, 8, 11, 14].forEach((x, i) => {
      const c = cols[i % cols.length]!;
      box(m, x, 2, 1, x + 2, 4, 5, c);
      m.set(x, 2, 5, P.woodPale);
      const c2 = cols[(i + 3) % cols.length]!;
      box(m, x, 2, 9, x + 2, 4, 12 + (i % 2), c2);
    });
  }),
);

/** Enchantment pedestal with an open grimoire. Top at z = 12. */
export const labEnchant = lazyModel(() =>
  model(18, 18, 13, (m) => {
    box(m, 2, 2, 0, 16, 16, 3, speckle([P.stone, P.stoneDark], 21));
    cylinder(m, 9, 9, 3.6, 3, 9, speckle([P.stone, P.stoneLight], 22));
    box(m, 1, 1, 9, 17, 17, 11, P.purpleDark);
    box(m, 2, 2, 10, 16, 16, 11, P.purple);
    for (const [x, y] of [
      [1, 1],
      [16, 1],
      [1, 16],
      [16, 16],
    ] as const)
      m.set(x, y, 10, P.gold);
    box(m, 4, 6, 11, 14, 12, 12, P.parchLight);
    box(m, 8, 6, 11, 10, 12, 12, P.parch);
    box(m, 4, 6, 12, 14, 7, 13, AIR);
  }),
);

/** Floating arcane crystal (spins above the pedestal). */
export const labCrystal = lazyModel(() =>
  model(7, 7, 11, (m) => {
    cone(m, 3.5, 3.5, 0.7, 3.2, 0, 4, (x, y) => ((x + y) % 2 ? P.magic : P.waterLight));
    cone(m, 3.5, 3.5, 3.2, 0.6, 4, 11, (x, y, z) => (z % 3 === 0 ? P.waterLight : (x + y) % 2 ? P.magic : '#5fd0ea'));
  }),
);

export const labBookshelf = lazyModel(() => shelf(22, 6, 32, P.wood, BOOKS, 31));
export const labJarShelf = lazyModel(() =>
  model(20, 6, 26, (m) => {
    box(m, 0, 0, 0, 20, 6, 24, P.wood);
    box(m, 0, 0, 24, 20, 6, 26, P.woodLight);
    for (const z0 of [2, 13]) {
      box(m, 1, 1, z0, 19, 6, z0 + 9, AIR);
      [2, 6, 10, 14].forEach((x, i) => {
        const c = [P.pink, P.magic, P.green, P.gold, P.purpleLight][(i + z0) % 5]!;
        box(m, x, 2, z0, x + 3, 5, z0 + 5, c);
        box(m, x + 1, 3, z0 + 5, x + 2, 4, z0 + 7, P.woodPale);
      });
    }
  }),
);

export const labCrates = lazyModel(() =>
  model(16, 12, 14, (m) => {
    const plank: ColorFn = (x, y, z) => (z % 3 === 0 || x % 8 === 0 ? P.woodDark : P.woodPale);
    box(m, 0, 0, 0, 9, 9, 8, plank);
    box(m, 9, 2, 0, 16, 10, 6, plank);
    box(m, 2, 2, 8, 7, 7, 13, P.parch); // a sack
    m.set(4, 4, 13, P.woodDark);
  }),
);

// ------------------------------------------------------------------ library

export const libFloor = lazyModel(() =>
  model(ROOM.w, ROOM.d, 2, (m) => {
    const cx = ROOM.w / 2;
    const cy = ROOM.d / 2;
    box(m, 0, 0, 0, ROOM.w, ROOM.d, 2, (x, y, z) => {
      const rx = (x + 0.5 - cx) / 30;
      const ry = (y + 0.5 - cy) / 22;
      const r = rx * rx + ry * ry;
      if (z === 1 && r <= 1) {
        if (r > 0.9) return P.gold;
        if (r > 0.84) return P.redDark;
        if (r > 0.5 && r < 0.55) return P.goldDark; // rune ring
        return noise(x, y, 1, 3) < 0.015 ? '#9a2f36' : '#6e1c26';
      }
      if (x % 8 === 0 || y % 8 === 0) return P.night;
      return speckle([P.night3, shade(P.night3, 1.1), P.night4], 17)(x, y, z);
    });
  }),
);

const panel = (along: 'x' | 'y'): ColorFn => (x, y, z) => {
  const u = along === 'x' ? x : y;
  if (z < 2 || z >= ROOM.libWall - 2) return P.woodDark;
  if (u % 12 === 0) return P.night;
  if (z % 14 === 0) return shade(P.night3, 0.8);
  return noise(u, z, 0, 23) < 0.04 ? P.night4 : P.night3;
};

export const libBackWall = lazyModel(() =>
  model(106, 4, ROOM.libWall, (m) => {
    box(m, 0, 0, 0, 106, 4, ROOM.libWall, panel('x'));
    // Tall arched moon window, x 46..60, z 14..40.
    for (let z = 12; z < 43; z++)
      for (let x = 43; x < 63; x++) {
        const inside = (pad: number) => {
          if (x < 46 - pad || x >= 60 + pad || z < 14 - pad) return false;
          if (z < 33) return true;
          const dx = (x + 0.5 - 53) / (7 + pad);
          const dz = (z + 0.5 - 33) / (7 + pad);
          return dx * dx + dz * dz <= 1;
        };
        if (!inside(1)) continue;
        for (let y = 0; y < 4; y++) m.set(x, y, z, inside(0) ? null : P.goldDark);
      }
    for (let z = 14; z < 40; z++) m.set(53, 1, z, P.goldDark);
  }),
);

export const libSideWall = lazyModel(() => model(4, ROOM.d, ROOM.libWall, (m) => box(m, 0, 0, 0, 4, ROOM.d, ROOM.libWall, panel('y'))));

/** Tall background bookshelf. */
export const libTallShelf = lazyModel(() => shelf(18, 6, 44, '#3b2416', BOOKS, 41));
/** Interactive shelves: books glow in the shelf's colour. */
export const libSpellShelf = lazyModel(() => shelf(22, 7, 34, '#4a2c17', ['#a8441a', '#7a1f24', '#c75b1f', '#6e2a26'], 51, '#ffb347'));
export const libManaShelf = lazyModel(() => shelf(22, 7, 34, '#4a2c17', ['#2d5f95', '#27306a', '#3e4f9a', '#2d7f95'], 61, P.magic));

/** The sealed shelf: short, chained, with a padlock. */
export const libSealedShelf = lazyModel(() =>
  model(16, 7, 16, (m) => {
    box(m, 0, 0, 0, 16, 7, 15, '#2a1a10');
    box(m, 1, 1, 2, 15, 7, 7, '#170d07');
    box(m, 1, 1, 8, 15, 7, 13, '#170d07');
    for (let x = 0; x < 16; x++) {
      const z1 = Math.round(1 + x * 0.85);
      const z2 = Math.round(14 - x * 0.85);
      if (x % 2 === 0) {
        m.set(x, 6, z1, P.stoneLight);
        m.set(x, 6, z2, P.stoneLight);
      } else {
        m.set(x, 6, z1, P.stone);
        m.set(x, 6, z2, P.stone);
      }
    }
    box(m, 6, 5, 5, 10, 7, 9, P.gold);
    m.set(8, 6, 6, P.black);
  }),
);

/** The glowing magic tree in the middle of the library. */
export const libTree = lazyModel(() =>
  model(40, 40, 54, (m) => {
    // Roots
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2 + 0.4;
      for (let r = 3; r < 13; r++) {
        const x = 20 + Math.cos(ang) * r;
        const y = 20 + Math.sin(ang) * r;
        const z = r < 7 ? 1 : 0;
        box(m, x, y, 0, x + 1.5, y + 1.5, z + 1, P.rockDark);
      }
    }
    cone(m, 20, 20, 5.5, 3, 0, 26, (x, y, z) => (noise(x, y, z, 71) < 0.1 ? P.rock : (x + z) % 5 === 0 ? P.rockDark : '#5a3a2a'));
    // Branches
    for (const [dx, dy] of [
      [1, 0.3],
      [-1, 0.2],
      [0.2, -1],
      [-0.3, 1],
    ] as const)
      for (let i = 0; i < 9; i++) box(m, 20 + dx * i, 20 + dy * i, 22 + i * 0.7, 21.5 + dx * i, 21.5 + dy * i, 24 + i * 0.7, '#5a3a2a');
    const leaves = (x: number, y: number, z: number) => {
      const n = noise(x, y, z, 77);
      if (n < 0.07) return P.goldLight; // glowing fruit / fireflies
      if (n < 0.2) return P.magic;
      if (n < 0.5) return '#2fa88a';
      return n < 0.8 ? '#1f7f6e' : '#156058';
    };
    ellipsoid(m, 20, 20, 38, 15, 13, 9, leaves);
    ellipsoid(m, 11, 19, 32, 8, 8, 6, leaves);
    ellipsoid(m, 29, 22, 33, 8, 8, 6, leaves);
    ellipsoid(m, 20, 15, 46, 10, 8, 6, leaves);
  }),
);

/** Floating spellbooks (three cover colours). */
export const libBooks = [P.red, P.blue, P.purple].map((cover) =>
  lazyModel(() =>
    model(9, 7, 3, (m) => {
      box(m, 0, 0, 0, 9, 7, 1, cover);
      box(m, 1, 0, 1, 8, 7, 2, P.parchLight);
      box(m, 4, 0, 1, 5, 7, 3, shade(cover, 0.75));
      box(m, 0, 0, 2, 4, 7, 3, P.parch);
      box(m, 5, 0, 2, 9, 7, 3, P.parch);
      m.set(2, 3, 2, P.ink);
      m.set(7, 3, 2, P.ink);
    }),
  ),
);

export const libCandle = lazyModel(() =>
  model(2, 2, 5, (m) => {
    box(m, 0, 0, 0, 2, 2, 5, P.parchLight);
  }),
);

/** Reading desk with a glowing crystal ball (the moodboard's blue-lit desk). */
export const libDesk = lazyModel(() =>
  model(18, 10, 16, (m) => {
    for (const [x, y] of [
      [0, 0],
      [16, 0],
      [0, 8],
      [16, 8],
    ] as const)
      box(m, x, y, 0, x + 2, y + 2, 8, P.woodDark);
    box(m, 0, 0, 8, 18, 10, 10, P.wood);
    box(m, 2, 2, 10, 8, 7, 11, P.parchLight);
    box(m, 3, 2, 11, 7, 7, 12, '#3e4f9a');
    cylinder(m, 13, 5, 2, 10, 11, P.goldDark);
    ellipsoid(m, 13, 5, 13.5, 2.8, 2.8, 2.8, (x, y, z) => (noise(x, y, z, 5) < 0.3 ? P.waterLight : P.magic));
  }),
);
