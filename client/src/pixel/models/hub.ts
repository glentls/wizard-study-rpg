import { P, mix, shade } from '../palette';
import { box, cone, cylinder, ellipsoid, gableRoof, lazyModel, model, noise, speckle, type VoxelModel } from '../voxel';

/**
 * Voxel models for the hub island (sprite stacked). All built lazily on first use because baking
 * needs `document`. World layout constants live here too so the scene and the models agree on
 * where the plaza, paths, pond and stream are carved into the island top.
 */

export const ISLAND = { size: 156, height: 58, radius: 70 } as const;

/** World positions (island centre = 0,0). */
export const SPOTS = {
  plaza: { x: 0, y: 0, r: 17 },
  lab: { x: -40, y: -20 },
  library: { x: 38, y: -22 },
  portal: { x: 0, y: -50 },
  pond: { x: 28, y: 32, r: 9 },
  /** Where the stream leaves the island and becomes a waterfall. */
  fall: { x: 44, y: 50 },
} as const;

const GRASS = [P.grass, P.grass, P.grass, P.grassLight, P.grassDark, mix(P.grass, P.grassLight, 0.5)];
const ROCK = [P.rock, P.rock, P.rockDark, shade(P.rock, 1.15), mix(P.rock, P.stoneDark, 0.5)];
const COBBLE = [P.stone, P.stoneLight, P.stoneDark, P.stone, mix(P.stone, P.dirt, 0.3)];
const DIRT = [P.dirt, shade(P.dirt, 0.9), shade(P.dirt, 1.06)];
const FLOWERS = [P.pink, P.goldLight, P.purplePale, P.white, P.magicPink];

function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}

/** The edge radius of the island at a world angle: a lumpy circle so it reads hand-made. */
function edge(a: number) {
  return ISLAND.radius + Math.sin(a * 3 + 1) * 4 + Math.sin(a * 7) * 2 + Math.cos(a * 5 + 2) * 1.5;
}

type Kind = 'grass' | 'cobble' | 'path' | 'water' | 'stream';

export function surface(wx: number, wy: number): Kind {
  const { plaza, lab, library, portal, pond, fall } = SPOTS;
  const dp = Math.hypot(wx - pond.x, wy - pond.y);
  if (dp < pond.r + noise(wx | 0, wy | 0, 0, 9) * 1.5) return 'water';
  if (distSeg(wx, wy, pond.x, pond.y, fall.x, fall.y) < 2.4) return 'stream';
  if (Math.hypot(wx - plaza.x, wy - plaza.y) < plaza.r) return 'cobble';
  const wob = noise(wx | 0, wy | 0, 0, 3) * 1.2;
  for (const b of [lab, library, portal]) if (distSeg(wx, wy, 0, 0, b.x, b.y + 6) < 3.2 + wob) return 'path';
  if (distSeg(wx, wy, 0, 0, pond.x - 6, pond.y - 4) < 2.6 + wob) return 'path';
  return 'grass';
}

export const islandBase = lazyModel(() =>
  model(ISLAND.size, ISLAND.size, ISLAND.height, (m) => {
    const H = ISLAND.height;
    const half = ISLAND.size / 2;
    const top = H - 1;
    for (let vy = 0; vy < ISLAND.size; vy++)
      for (let vx = 0; vx < ISLAND.size; vx++) {
        const wx = vx - half + 0.5;
        const wy = vy - half + 0.5;
        const d = Math.hypot(wx, wy);
        const R = edge(Math.atan2(wy, wx));
        if (d > R) continue;
        const kind = surface(wx, wy);
        // Underside: radius tapers to a jagged point; depth is how far below the top this column reaches.
        const frac = d / R;
        const jag = noise(vx, vy, 0, 5) * 5;
        const depth = Math.min(top, Math.round(3 + Math.pow(1 - frac, 0.75) * (H - 6) + jag * (1 - frac)));
        for (let z = top - depth; z < top; z++) {
          const band = Math.floor((z + noise(vx, vy, 1, 2) * 2) / 4) % 3;
          const base = band === 0 ? P.rockDark : band === 1 ? P.rock : mix(P.rock, P.dirt, 0.35);
          const n = noise(vx, vy, z, 7);
          m.set(vx, vy, z, z >= top - 2 ? (n < 0.5 ? P.dirt : shade(P.dirt, 0.85)) : n < 0.15 ? shade(base, 1.2) : n > 0.9 ? P.rockDark : base);
        }
        // Moss glow crystals poking out of the rock underside.
        if (depth > 14 && noise(vx, vy, 4, 4) > 0.985) m.set(vx, vy, top - depth, noise(vx, vy) > 0.5 ? P.magic : P.purpleLight);
        let c: string | null;
        switch (kind) {
          case 'water':
          case 'stream':
            m.set(vx, vy, top - 1, noise(vx >> 2, vy >> 2, 0, 8) > 0.9 ? P.waterLight : kind === 'water' && Math.hypot(wx - SPOTS.pond.x, wy - SPOTS.pond.y) < 5 ? P.waterDark : P.water);
            continue;
          case 'cobble': {
            const ring = Math.hypot(wx, wy);
            c = (ring > 15.5 || (ring > 8 && ring < 9)) ? P.stoneDark : speckle(COBBLE, 11)(vx, vy, 0);
            break;
          }
          case 'path':
            c = speckle(DIRT, 12)(vx, vy, 0);
            break;
          default:
            c = noise(vx, vy, 0, 21) > 0.99 ? (FLOWERS[Math.floor(noise(vx, vy, 0, 22) * FLOWERS.length)] ?? P.pink) : speckle(GRASS, 13)(vx, vy, 0);
            if (d > R - 1.5) c = P.grassDark;
        }
        m.set(vx, vy, top, c);
      }
    // Waterfall curtain down the side where the stream leaves the island.
    const fx = Math.round(SPOTS.fall.x + half);
    const fy = Math.round(SPOTS.fall.y + half);
    for (let z = 0; z < top; z++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = fx + dx + 1;
        const y = fy + 1;
        if (!m.get(x, y, z)) m.set(x, y, z, noise(x, y, z, 30) > 0.7 ? P.white : noise(x, y, z, 31) > 0.4 ? P.waterLight : P.water);
      }
  }),
);

// ------------------------------------------------------------------ buildings

const STONE = speckle([P.stone, P.stone, P.stoneLight, mix(P.stone, P.stoneDark, 0.5)], 41);

/** Wizard tower: round stone tower, purple pointed hat roof, green-smoking chimney. 24x24x60. */
export const LAB_CHIMNEY = { dx: 7, dy: -2, z: 46 } as const;
export const towerModel = lazyModel(() =>
  model(24, 24, 60, (m) => {
    const c = 12;
    cylinder(m, c, c, 9, 0, 3, P.stoneDark); // plinth
    cylinder(m, c, c, 7.5, 3, 36, (x, y, z) => ((z % 6 === 0 && (x + y) % 3 === 0) || noise(x, y, z, 2) > 0.97 ? P.stoneDark : STONE(x, y, z)));
    cylinder(m, c, c, 8.5, 20, 22, P.woodDark); // balcony ring
    cylinder(m, c, c, 8.5, 36, 38, P.stoneDark); // eave
    // Windows: glowing slits on the four faces.
    for (const z0 of [8, 25]) {
      box(m, c - 1, c + 7, z0, c + 1, c + 8, z0 + 5, P.magic);
      box(m, c + 7, c - 1, z0 + 2, c + 8, c + 1, z0 + 6, P.glow);
      box(m, c - 8, c - 1, z0 + 2, c - 7, c + 1, z0 + 6, P.glow);
      box(m, c - 1, c - 8, z0, c + 1, c - 7, z0 + 5, P.magic);
    }
    box(m, c - 2, c + 7, 3, c + 2, c + 8, 9, P.woodDark); // door
    m.set(c + 1, c + 8, 6, P.gold);
    // Chimney (before the roof so the roof overlaps it where they meet).
    box(m, c + LAB_CHIMNEY.dx - 1, c + LAB_CHIMNEY.dy - 1, 30, c + LAB_CHIMNEY.dx + 2, c + LAB_CHIMNEY.dy + 2, LAB_CHIMNEY.z, P.stoneDark);
    box(m, c + LAB_CHIMNEY.dx - 1, c + LAB_CHIMNEY.dy - 1, LAB_CHIMNEY.z - 1, c + LAB_CHIMNEY.dx + 2, c + LAB_CHIMNEY.dy + 2, LAB_CHIMNEY.z, P.rockDark);
    // Wizard-hat roof with a gold band and a crooked tip.
    cone(m, c, c, 11, 1, 38, 56, (x, y, z) => (z === 41 ? P.gold : noise(x, y, z, 6) > 0.95 ? P.purpleLight : z % 4 === 0 ? P.purpleDark : P.purple));
    for (let i = 0; i < 4; i++) m.set(c + Math.floor(i / 2), c, 56 + i, i === 3 ? P.goldLight : P.purple);
  }),
);

/** Library hall: timber-framed, red roof, warm windows, book sign. 36x26x32. */
export const libraryModel = lazyModel(() =>
  model(36, 26, 32, (m) => {
    box(m, 2, 3, 0, 34, 23, 2, P.stoneDark);
    box(m, 4, 5, 2, 32, 21, 15, (x, y, z) => ((x - 4) % 7 === 0 || z === 2 || z === 14 ? P.wood : noise(x, y, z, 3) > 0.97 ? P.parch2 : P.parch));
    // Windows on both long sides.
    for (const wx of [7, 12, 23, 28]) {
      box(m, wx, 20, 6, wx + 2, 21, 11, P.glow);
      box(m, wx, 5, 6, wx + 2, 6, 11, P.glow);
    }
    box(m, 16, 20, 2, 20, 22, 10, P.woodDark); // door
    box(m, 15, 21, 10, 21, 22, 11, P.wood);
    // Red tiled roof with darker rows, blue ridge.
    const ridge = gableRoof(m, 4, 5, 32, 21, 15, (x, y, z) => (z % 2 === 0 ? P.roof : noise(x, y, z, 9) > 0.93 ? P.roofDark : shade(P.roof, 0.9)), 2);
    box(m, 2, 12, ridge - 1, 34, 14, ridge, P.roofBlue);
    // Chimney + book sign over the door.
    box(m, 26, 8, 15, 29, 11, 27, P.stoneDark);
    box(m, 15, 23, 11, 21, 24, 15, P.roofBlue);
    box(m, 16, 24, 12, 20, 25, 14, P.parchLight);
    m.set(18, 24, 12, P.roofBlueDark);
  }),
);

/**
 * Portal arch shared by both states. 30x10x34. `inner` colours the portal plane: dim and dark while
 * sealed, a bright magic swirl once the Ward of Immunity opens the dungeon.
 */
function portalArch(m: VoxelModel, inner: (x: number, z: number, r: number) => string) {
  const cx = 15;
  const base = 16;
  for (let z = 0; z < 34; z++)
    for (let x = 0; x < 30; x++) {
      const dx = x + 0.5 - cx;
      const r = z < base ? Math.abs(dx) : Math.hypot(dx, z - base);
      if (r >= 9.5 && r < 13.5) box(m, x, 3, z, x + 1, 7, z + 1, (bx, by, bz) => (noise(bx, by, bz, 5) > 0.95 ? P.stoneDark : (bz + (bx >> 1)) % 5 === 0 ? P.stoneLight : P.stone));
      else if (r < 9.5) m.set(x, 5, z, inner(x, z, Math.hypot(dx, z - 12)));
    }
  box(m, 0, 2, 0, 30, 8, 2, P.stoneDark);
}

/** Portal arch, opened by the Ward of Immunity: no planks, a glowing swirl leading to the dungeon. 30x10x34. */
export const portalOpenModel = lazyModel(() =>
  model(30, 10, 34, (m) => {
    const cx = 15;
    portalArch(m, (x, z, r) => {
      // Spiral bands around the centre of the opening, brightest at the core.
      const a = Math.atan2(z - 12, x + 0.5 - cx);
      const band = Math.sin(a * 2 + r * 0.9);
      if (r < 2.5) return P.white;
      if (r < 4.5) return P.purplePale;
      return band > 0.35 ? P.magicPink : band > -0.2 ? P.purpleLight : noise(x, z, 2, 8) > 0.7 ? P.magic : P.purple;
    });
    // Keystone rune, lit.
    box(m, cx - 1, 2, 24, cx + 1, 3, 26, P.goldLight);
  }),
);

/** Portal arch, sealed with planks and a padlock. 30x10x34. */
export const portalModel = lazyModel(() =>
  model(30, 10, 34, (m) => {
    const cx = 15;
    portalArch(m, (x, z) => (noise(x, z, 0, 8) > 0.6 ? P.purpleDark : noise(x, z, 1, 8) > 0.8 ? P.purple : P.night3));
    // Keystone rune.
    box(m, cx - 1, 2, 24, cx + 1, 3, 26, P.purplePale);
    // Crossed planks (in front of the portal plane).
    for (let i = 0; i < 20; i++) {
      const x = 5 + i;
      for (const z of [4 + i * 0.8, 20 - i * 0.7]) {
        box(m, x, 6, Math.round(z), x + 1, 7, Math.round(z) + 2, i % 5 === 0 ? P.woodDark : P.woodPale);
      }
    }
    // Padlock.
    box(m, cx - 2, 7, 9, cx + 2, 8, 13, P.gold);
    box(m, cx - 1, 7, 13, cx + 1, 8, 15, P.goldDark);
    m.set(cx, 8, 10, P.ink);
  }),
);

// ------------------------------------------------------------------ plaza

/** Fountain basin with a pedestal; the crystal floats above it as its own spinning model. 22x22x9. */
export const fountainModel = lazyModel(() =>
  model(22, 22, 9, (m) => {
    cylinder(m, 11, 11, 10.5, 0, 1, P.stoneDark);
    cylinder(m, 11, 11, 10, 1, 4, STONE);
    cylinder(m, 11, 11, 8.5, 1, 4, () => null);
    cylinder(m, 11, 11, 8.5, 1, 3, (x, y) => (noise(x, y, 0, 3) > 0.8 ? P.waterLight : P.magic));
    cylinder(m, 11, 11, 2.5, 1, 7, STONE);
    cylinder(m, 11, 11, 3.5, 7, 9, P.stoneDark);
    cylinder(m, 11, 11, 2.5, 8, 9, P.magic);
  }),
);

export const crystalModel = lazyModel(() =>
  model(9, 9, 16, (m) => {
    const col = (x: number, y: number, z: number) => (x + y < 9 ? (z > 8 ? P.waterLight : P.magic) : noise(x, y, z, 4) > 0.7 ? P.purplePale : P.purpleLight);
    cone(m, 4.5, 4.5, 0.6, 4.2, 0, 7, col);
    cone(m, 4.5, 4.5, 4.2, 0.6, 7, 16, col);
  }),
);

export const benchModel = lazyModel(() =>
  model(10, 4, 5, (m) => {
    box(m, 1, 1, 0, 2, 3, 2, P.woodDark);
    box(m, 8, 1, 0, 9, 3, 2, P.woodDark);
    box(m, 0, 0, 2, 10, 3, 3, P.woodLight);
    box(m, 0, 3, 2, 10, 4, 5, P.wood);
  }),
);

export const lampModel = lazyModel(() =>
  model(5, 5, 16, (m) => {
    box(m, 1, 1, 0, 4, 4, 1, P.stoneDark);
    box(m, 2, 2, 1, 3, 3, 12, P.outline);
    box(m, 1, 1, 12, 4, 4, 15, P.glow);
    box(m, 1, 1, 15, 4, 4, 16, P.outline);
    m.set(2, 2, 13, P.goldLight);
  }),
);

export const signModel = lazyModel(() =>
  model(9, 3, 12, (m) => {
    box(m, 4, 1, 0, 5, 2, 12, P.woodDark);
    box(m, 0, 1, 7, 8, 2, 10, P.woodPale);
    box(m, 1, 1, 8, 7, 2, 9, P.wood);
  }),
);

export const bridgeModel = lazyModel(() =>
  model(8, 12, 5, (m) => {
    for (let y = 0; y < 12; y++) {
      const z = Math.round(2 - Math.abs(y - 5.5) / 3) + 1;
      box(m, 1, y, 0, 7, y + 1, z, (x, yy) => ((yy % 2) ? P.woodLight : P.wood));
      m.set(0, y, z, P.woodDark);
      m.set(7, y, z, P.woodDark);
      if (y % 4 === 0) {
        m.set(0, y, z + 1, P.woodDark);
        m.set(7, y, z + 1, P.woodDark);
      }
    }
  }),
);

// ------------------------------------------------------------------ nature

export const pineModel = lazyModel(() =>
  model(13, 13, 26, (m) => {
    box(m, 5, 5, 0, 8, 8, 6, P.woodDark);
    const leaf = speckle([P.leafDark, P.leafDark, P.leaf, shade(P.leafDark, 0.8)], 17);
    cone(m, 6.5, 6.5, 6.3, 3, 4, 12, leaf);
    cone(m, 6.5, 6.5, 5, 2, 11, 19, leaf);
    cone(m, 6.5, 6.5, 3.6, 0.6, 18, 26, leaf);
  }),
);

export const autumnTreeModel = lazyModel(() =>
  model(17, 17, 22, (m) => {
    box(m, 7, 7, 0, 10, 10, 10, P.wood);
    box(m, 9, 7, 6, 12, 9, 8, P.wood);
    const leaf = speckle([P.autumn, P.autumn, P.autumnDark, P.gold, shade(P.autumn, 1.15)], 19);
    ellipsoid(m, 8.5, 8.5, 14, 7.8, 7.8, 6.5, leaf);
    ellipsoid(m, 12, 9, 11, 4, 4, 3.5, leaf);
  }),
);

export const roundTreeModel = lazyModel(() =>
  model(15, 15, 20, (m) => {
    box(m, 6, 6, 0, 9, 9, 9, P.woodDark);
    ellipsoid(m, 7.5, 7.5, 13, 7, 7, 6.5, speckle([P.leaf, P.leaf, P.leafLight, P.leafDark], 23));
  }),
);

export const bushModel = lazyModel(() =>
  model(8, 8, 5, (m) => {
    ellipsoid(m, 4, 4, 1.5, 3.8, 3.8, 3.2, (x, y, z) => (noise(x, y, z, 3) > 0.9 ? P.pink : speckle([P.leaf, P.leafLight, P.leafDark], 29)(x, y, z)));
  }),
);

export const rockModel = lazyModel(() =>
  model(7, 6, 4, (m) => {
    ellipsoid(m, 3.5, 3, 0.8, 3.4, 2.8, 3, speckle([P.stone, P.stoneDark, P.stoneLight], 31));
    m.set(2, 1, 2, P.grassLight);
  }),
);

/** Small satellite floating island with a tree. 30x30x22. */
export const isletModel = lazyModel(() =>
  model(30, 30, 24, (m) => {
    for (let y = 0; y < 30; y++)
      for (let x = 0; x < 30; x++) {
        const d = Math.hypot(x + 0.5 - 15, y + 0.5 - 15);
        const R = 11 + noise(x >> 2, y >> 2, 0, 3) * 2;
        if (d > R) continue;
        const depth = Math.round((1 - d / R) * 10 + 2 + noise(x, y) * 2);
        for (let z = 12 - depth; z < 12; z++) m.set(x, y, z, speckle(ROCK, 37)(x, y, z));
        m.set(x, y, 12, d > R - 1 ? P.grassDark : speckle(GRASS, 41)(x, y, 0));
      }
    box(m, 14, 14, 13, 16, 16, 17, P.woodDark);
    ellipsoid(m, 15, 15, 19, 5, 5, 4.5, speckle([P.leaf, P.leafLight, P.leafDark], 43));
  }),
);

export const ALL_HUB_MODELS: (() => VoxelModel)[] = [
  islandBase, towerModel, libraryModel, portalModel, portalOpenModel, fountainModel, crystalModel, benchModel, lampModel, signModel,
  bridgeModel, pineModel, autumnTreeModel, roundTreeModel, bushModel, rockModel, isletModel,
];
