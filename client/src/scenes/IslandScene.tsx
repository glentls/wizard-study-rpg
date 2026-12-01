import { useCallback, useEffect, useMemo, useState } from 'react';
import { dungeonUnlocked } from '../game/state';
import { useGame } from '../game/store';
import { playDenied } from '../game/sound';
import { SpriteStackScene, type Projection, type StackObject } from '../pixel/SpriteStackScene';
import { PixelPanel, Ribbon } from '../pixel/PixelUI';
import { PixelIcon } from '../pixel/icons';
import { wizardCanvas } from '../pixel/characters';
import { P } from '../pixel/palette';
import { noise } from '../pixel/voxel';
import {
  ISLAND, LAB_CHIMNEY, SPOTS, autumnTreeModel, benchModel, bridgeModel, bushModel, crystalModel, fountainModel,
  isletModel, islandBase, lampModel, libraryModel, pineModel, portalModel, portalOpenModel, rockModel, roundTreeModel, signModel, surface, towerModel,
} from '../pixel/models/hub';
import type { Nav } from './nav';
import './hub.css';

/**
 * The hub: a sprite-stacked floating island that will become the shared central world.
 * Title mode: zoomed out, slowly spinning, title plaque over it; tap anywhere to begin.
 * Zoomed mode: camera eases in, labels appear, drag / arrows / Q E to look around.
 * Buildings: Laboratory (study), Library (spells) and the dungeon portal, which is sealed until the
 * Ward of Immunity is learned in the Library.
 */
export function IslandScene({ zoomed, onTapTitle, nav }: { zoomed: boolean; onTapTitle: () => void; nav: Nav }) {
  const { state, toast } = useGame();
  const open = dungeonUnlocked(state);

  const world = useMemo(() => buildWorld(), []);
  const fit = useIslandFit();

  // Interactive buildings are patched in per mode so the static world stays memoised.
  const objects = useMemo<StackObject[]>(() => {
    const { lab, library, portal } = world.buildings;
    lab.onActivate = (el) => nav.go('lab', el);
    library.onActivate = (el) => nav.go('library', el);
    world.setPortalOpen(open);
    portal.onActivate = (el) => {
      if (open) return nav.go('dungeon', el);
      playDenied();
      toast('The portal is sealed. Learn the Ward of Immunity (Library → Mana Scrolls) to enter the dungeon.');
    };
    // A fresh array so the floating labels re-render when the portal opens.
    return [...world.objects];
  }, [world, nav, toast, open]);

  const tick = useCallback((t: number) => world.tick(t), [world]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onTapTitle();
    }
  };

  return (
    <div
      className={`island-scene hub${zoomed ? ' island-scene--zoomed hub--zoomed' : ''}`}
      onClick={zoomed ? undefined : onTapTitle}
      onKeyDown={zoomed ? undefined : onKey}
      role={zoomed ? undefined : 'button'}
      tabIndex={zoomed ? undefined : 0}
      aria-label={zoomed ? undefined : 'Tap anywhere to begin'}
    >
      <SpriteStackScene
        objects={objects}
        pixelSize={2}
        zoom={zoomed ? Math.min(2.75, fit * 1.05) : Math.min(1.6, fit * 0.8)}
        center={zoomed ? { x: 0, y: -10 } : { x: 0, y: 0 }}
        offsetY={zoomed ? 40 : 15}
        labelSafeTop={72}
        tilt={0.62}
        initialAngle={0.35}
        cameraEase={2.2}
        rotatable={zoomed}
        autoRotate={zoomed ? 0 : 0.07}
        interactive={zoomed}
        background={drawSky}
        overlay={world.overlay}
        tick={tick}
        ariaLabel={`A floating island hub with a central plaza, a wizard tower laboratory, a library and ${open ? 'an open dungeon portal' : 'a sealed portal'}`}
        renderLabel={(o) => (
          <span className="hub-label">
            {o.disabled ? (
              <PixelIcon name="lock" scale={2} />
            ) : o.id === 'lab' ? (
              <PixelIcon name="flask" scale={2} />
            ) : o.id === 'portal' ? (
              <PixelIcon name="sparkle" scale={2} />
            ) : (
              <PixelIcon name="book" scale={2} />
            )}
            <span>{o.label}</span>
          </span>
        )}
      />

      <div className={`hub-title${zoomed ? ' hub-title--hidden' : ''}`} aria-hidden={zoomed}>
        <Ribbon as="h1" color="purple" className="hub-title__ribbon">
          Wizard Study
        </Ribbon>
        <PixelPanel variant="ornate-night" className="hub-title__sub">
          Study for real. Grow your magic.
        </PixelPanel>
        <p className="hub-title__tap">
          <PixelIcon name="sparkle" scale={2} /> Tap anywhere to begin <PixelIcon name="sparkle" scale={2} />
        </p>
      </div>

      {zoomed && (
        <PixelPanel variant="night" className="hub-hint" aria-hidden="true">
          <PixelIcon name="wind" scale={2} /> Drag to look around
        </PixelPanel>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ world

/** How much the island must shrink to fit narrow screens: art-pixel width / island footprint. */
function useIslandFit() {
  const measure = () => (typeof window === 'undefined' ? 1.5 : window.innerWidth / 2 / 150);
  const [fit, setFit] = useState(measure);
  useEffect(() => {
    const onResize = () => setFit(measure());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return fit;
}

function buildWorld() {
  const objects: StackObject[] = [];
  const add = (o: StackObject) => (objects.push(o), o);
  const top = 0;

  add({ id: 'island', model: islandBase(), x: 0, y: 0, z: -ISLAND.height, ground: true });

  const { lab: L, library: B, portal: Po, pond } = SPOTS;
  const buildings = {
    lab: add({ id: 'lab', model: towerModel(), x: L.x, y: L.y, z: top, label: 'Laboratory', ariaLabel: 'Enter the Laboratory to study', hitRadius: 11, labelHeight: 66 }),
    library: add({ id: 'library', model: libraryModel(), x: B.x, y: B.y, z: top, label: 'Library', ariaLabel: 'Enter the Library to learn spells', hitRadius: 15, labelHeight: 40 }),
    portal: add({ id: 'portal', model: portalModel(), x: Po.x, y: Po.y, z: top, label: 'Portal (sealed)', ariaLabel: 'Dungeon portal, sealed: learn the Ward of Immunity first', disabled: true, hitRadius: 13, labelHeight: 40 }),
  };
  let portalOpen = false;
  /** Swap the sealed arch for the open one (and back, e.g. after loading an older save). */
  const setPortalOpen = (o: boolean) => {
    portalOpen = o;
    const p = buildings.portal;
    p.model = o ? portalOpenModel() : portalModel();
    p.label = o ? 'Dungeon' : 'Portal (sealed)';
    p.ariaLabel = o ? 'Enter the dungeon portal' : 'Dungeon portal, sealed: learn the Ward of Immunity first';
    p.disabled = !o;
  };

  // Plaza: fountain + floating hub crystal, benches and lamps in a ring.
  add({ id: 'fountain', model: fountainModel(), x: 0, y: 0, z: top });
  add({ id: 'crystal', model: crystalModel(), x: 0, y: 0, z: 11, spin: 0.8, bob: 1.5 });
  const lamps: { x: number; y: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const lp = { x: Math.cos(a) * 15, y: Math.sin(a) * 15 };
    lamps.push(lp);
    add({ id: `lamp${i}`, model: lampModel(), ...lp, z: top });
    const ba = a + Math.PI / 4;
    if (i !== 3) add({ id: `bench${i}`, model: benchModel(), x: Math.cos(ba) * 13, y: Math.sin(ba) * 13, z: top, rot: ba + Math.PI / 2 });
  }
  for (const [i, b] of [L, B, Po].entries()) {
    const lp = { x: b.x * 0.55 + 5, y: b.y * 0.55 + 6 };
    lamps.push(lp);
    add({ id: `pathlamp${i}`, model: lampModel(), ...lp, z: top });
  }
  add({ id: 'sign', model: signModel(), x: -12, y: 20, z: top, rot: 0.3 });

  // Pond bridge over the stream.
  add({ id: 'bridge', model: bridgeModel(), x: (pond.x + SPOTS.fall.x) / 2, y: (pond.y + SPOTS.fall.y) / 2, z: top - 1, rot: -Math.PI / 4 - 0.6 });

  // The cat wizard, waiting in the plaza.
  const idle = wizardCanvas('idle', 1);
  const blink = wizardCanvas('blink', 1);
  const wizard = add({ id: 'wizard', billboard: idle, x: 4, y: 10, z: top });

  // Nature: scatter on free grass with stable noise, keep away from buildings.
  const keepOut = [
    { ...L, r: 14 }, { ...B, r: 20 }, { ...Po, r: 15 }, { x: 0, y: 0, r: 20 }, { ...SPOTS.fall, r: 5 }, { x: -12, y: 20, r: 5 },
  ];
  const free = (x: number, y: number, r: number) =>
    surface(x, y) === 'grass' && Math.hypot(x, y) < ISLAND.radius - r - 1 && keepOut.every((k) => Math.hypot(x - k.x, y - k.y) > k.r + r) &&
    objects.every((o) => o.ground || Math.hypot(x - o.x, y - o.y) > r + 4);
  const kinds = [
    { m: pineModel, r: 5, n: 10 },
    { m: autumnTreeModel, r: 6, n: 6 },
    { m: roundTreeModel, r: 5, n: 4 },
    { m: bushModel, r: 3, n: 12 },
    { m: rockModel, r: 3, n: 8 },
  ];
  let seed = 0;
  for (const k of kinds) {
    let placed = 0;
    for (let tries = 0; tries < 400 && placed < k.n; tries++) {
      seed++;
      const a = noise(seed, 1, 0, 77) * Math.PI * 2;
      const d = 22 + Math.sqrt(noise(seed, 2, 0, 77)) * (ISLAND.radius - 24);
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      if (!free(x, y, k.r)) continue;
      add({ id: `n${seed}`, model: k.m(), x, y, z: top, rot: noise(seed, 3) * 6.28 });
      placed++;
    }
  }

  // Satellite islets drifting on slow orbits.
  const islets = [0, 1, 2].map((i) => add({ id: `islet${i}`, model: isletModel(), x: 0, y: 0, z: -40 + i * 18, rot: i * 2, bob: 3 }));

  const tick = (t: number) => {
    islets.forEach((o, i) => {
      const a = t * (0.03 + i * 0.012) + (i * Math.PI * 2) / 3;
      const r = 104 + i * 12;
      o.x = Math.cos(a) * r;
      o.y = Math.sin(a) * r;
    });
    wizard.billboard = t % 4 < 0.15 ? blink : idle;
  };

  // Ambient particles (projected each frame so they follow the camera).
  const flies = Array.from({ length: 26 }, (_, i) => ({
    x: (noise(i, 1, 0, 5) - 0.5) * 120,
    y: (noise(i, 2, 0, 5) - 0.5) * 120,
    z: 4 + noise(i, 3, 0, 5) * 14,
    p: noise(i, 4, 0, 5) * 10,
  })).filter((f) => Math.hypot(f.x, f.y) < ISLAND.radius - 4);

  const overlay = (ctx: CanvasRenderingContext2D, pr: Projection) => {
    const { project: pj, t, zoom: Z } = pr;
    const px = (x: number, y: number, s: number, c: string, a = 1) => {
      ctx.globalAlpha = a;
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x), Math.round(y), s, s);
    };
    const s = Math.max(1, Math.round(Z));

    // Soft lamp glow pools (additive).
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lamps) {
      const p = pj(l.x, l.y, 14);
      const r = 9 * Z;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, 'rgba(255,190,90,0.35)');
      g.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.globalAlpha = 0.8 + Math.sin(t * 3 + l.x) * 0.15;
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    // Crystal aura.
    {
      const p = pj(0, 0, 19);
      const r = 16 * Z;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, 'rgba(126,232,255,0.35)');
      g.addColorStop(1, 'rgba(126,232,255,0)');
      ctx.globalAlpha = 0.7 + Math.sin(t * 1.7) * 0.2;
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Crystal sparkles spiralling up.
    for (let i = 0; i < 10; i++) {
      const k = (t * 0.35 + i / 10) % 1;
      const a = i * 2.4 + t * 1.2;
      const p = pj(Math.cos(a) * (4 + k * 3), Math.sin(a) * (4 + k * 3), 10 + k * 22);
      px(p.x, p.y, s, i % 2 ? P.magic : P.purplePale, 1 - k);
    }
    // Green chimney smoke from the tower.
    for (let i = 0; i < 8; i++) {
      const k = (t * 0.25 + i / 8) % 1;
      const p = pj(L.x + LAB_CHIMNEY.dx + Math.sin(t + i) * 2 * k + k * 4, L.y + LAB_CHIMNEY.dy, LAB_CHIMNEY.z + 1 + k * 20);
      const size = s * (1 + Math.floor(k * 3));
      px(p.x - size / 2, p.y, size, k < 0.4 ? P.green : '#a7f3d0', 0.8 * (1 - k));
    }
    // Library chimney: warm grey puffs.
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.2 + i / 5) % 1;
      const p = pj(B.x + 9.5 + k * 3, B.y - 3.5, 28 + k * 14);
      px(p.x, p.y, s * (1 + Math.floor(k * 2)), P.stoneLight, 0.5 * (1 - k));
    }
    // Swirl in the portal: dim behind the sealed planks, bright and fast once it is open.
    {
      const n = portalOpen ? 14 : 6;
      for (let i = 0; i < n; i++) {
        const a = t * (portalOpen ? 1.8 : 0.6) + (i / n) * Math.PI * 2;
        const rr = portalOpen ? 3 + ((t * 2 + i) % 5) : 6;
        const p = pj(Po.x + Math.cos(a) * rr, Po.y + 1, 16 + Math.sin(a) * rr);
        px(p.x, p.y, s, portalOpen ? (i % 2 ? P.magicPink : P.white) : P.purpleLight, portalOpen ? 0.85 : 0.35);
      }
    }
    // Waterfall mist under the island.
    for (let i = 0; i < 8; i++) {
      const k = (t * 0.5 + i / 8) % 1;
      const p = pj(SPOTS.fall.x + 1 + Math.sin(i * 3) * 3 * k, SPOTS.fall.y + 1, -ISLAND.height - k * 10);
      px(p.x, p.y, s, P.white, 0.6 * (1 - k));
    }
    // Fireflies.
    for (const f of flies) {
      const p = pj(f.x + Math.sin(t * 0.7 + f.p) * 4, f.y + Math.cos(t * 0.5 + f.p) * 4, f.z + Math.sin(t * 1.3 + f.p) * 2);
      const on = Math.sin(t * 2 + f.p * 3);
      if (on > -0.2) px(p.x, p.y, s, P.goldLight, 0.4 + on * 0.6);
    }
    ctx.globalAlpha = 1;
  };

  return { objects, buildings, setPortalOpen, tick, overlay };
}

// ------------------------------------------------------------------ sky

const SKY = ['#0c0a26', '#16123a', '#241a52', '#3b2466', '#5c2f74', '#8a4278', '#c06c84', '#e89a7a'];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
let skyCache: { w: number; h: number; c: HTMLCanvasElement } | null = null;
const CLOUD = ['..XXXX......', '.XXXXXXX.XX.', 'XXXXXXXXXXXX', '.XXXXXXXXXX.'];

function skyCanvas(w: number, h: number) {
  if (skyCache && skyCache.w === w && skyCache.h === h) return skyCache.c;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Dithered bands: each row sits between two palette steps; a 4x4 Bayer matrix mixes them.
    const n = SKY.length - 1;
    for (let y = 0; y < h; y++) {
      const v = (y / h) * n;
      const i = Math.min(n - 1, Math.floor(v));
      const f = v - i;
      for (let x = 0; x < w; x++) {
        const thr = (BAYER[(y % 4) * 4 + (x % 4)]! + 0.5) / 16;
        ctx.fillStyle = f > thr ? SKY[i + 1]! : SKY[i]!;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  skyCache = { w, h, c };
  return c;
}

function drawSky(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  ctx.drawImage(skyCanvas(w, h), 0, 0);
  // Twinkling stars in the upper sky.
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(noise(i, 1, 0, 50) * w);
    const y = Math.floor(noise(i, 2, 0, 50) * h * 0.6);
    const tw = Math.sin(t * (1 + noise(i, 3) * 2) + i);
    if (tw < -0.5) continue;
    ctx.fillStyle = tw > 0.85 ? P.white : i % 5 === 0 ? P.purplePale : '#cfc8ff';
    ctx.globalAlpha = 0.4 + tw * 0.5;
    ctx.fillRect(x, y, 1, 1);
    if (tw > 0.95 && i % 3 === 0) {
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
  }
  // Drifting pixel clouds.
  for (let i = 0; i < 5; i++) {
    const sc = 2 + (i % 3);
    const cw = CLOUD[0]!.length * sc;
    const span = w + cw * 2;
    const x = ((t * (2 + i) + i * 97) % span) - cw;
    const y = Math.floor(h * (0.15 + i * 0.15));
    ctx.globalAlpha = 0.12 + (i % 2) * 0.08;
    ctx.fillStyle = i < 2 ? '#c9b8ff' : '#f6b9c4';
    CLOUD.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) if (row[rx] === 'X') ctx.fillRect(Math.round(x + rx * sc), y + ry * sc, sc, sc);
    });
  }
  ctx.globalAlpha = 1;
}
