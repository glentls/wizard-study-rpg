import { useEffect, useMemo, useState } from 'react';
import { HoldButton } from '../components/HoldButton';
import { Hourglass } from '../components/Hourglass';
import { ResultCard } from '../components/ResultCard';
import { SessionSetup } from '../components/SessionSetup';
import { EARLY_END_REWARD_RATE, HOLD_TO_END_MS } from '../game/config';
import { potionDef } from '../game/content';
import { clock } from '../game/format';
import { playEndEarly, playHoldTick, playStart, primeAudio } from '../game/sound';
import { newId, useGame, useNow } from '../game/store';
import { breakRemainingMs, isSessionDue, sessionProgress, studiedMinutes, type Station } from '../game/state';
import { BASE_TITLE, useTabAlert } from '../game/tab';
import type { WizardFrame } from '../pixel/characters';
import { PixelIcon } from '../pixel/icons';
import { P } from '../pixel/palette';
import { PixelButton, PixelPanel, Ribbon } from '../pixel/PixelUI';
import { gridUrl } from '../pixel/sprite';
import { SpriteStackScene, type Projection, type StackObject } from '../pixel/SpriteStackScene';
import {
  LAB_CANDLES,
  ROOM,
  labBackWall,
  labBookshelf,
  labCauldron,
  labCrates,
  labCrystal,
  labEnchant,
  labFloor,
  labJarShelf,
  labPotionRack,
  labSideWall,
  labTable,
} from '../pixel/models/rooms';
import type { Nav } from './nav';
import { ROOM_ANGLE, ROOM_TILT, dot, flame, glow, motes, nightBackground, ring, runeLines, useRoomCamera, useTick, wizardFrame } from './roomFx';
import './rooms.css';

type Mode = 'idle' | 'work' | 'chill' | 'cheer';

/** Where the wizard stands in each mode (world voxels, at the feet). */
const SPOTS = {
  idle: { x: -10, y: 15 },
  potion: { x: -17, y: 12 },
  enchant: { x: 18, y: 12 },
  chill: { x: 14, y: 22 },
  cheer: { x: -9, y: 16 },
};
const CAULDRON = { x: -30, y: 8 };
const ENCHANT = { x: 31, y: 6 };
const TABLE_TOP = 10;

const FLIP_MS = 1100;
const CELEBRATE_MS = 2300;

const POTION_GRID = ['...oooo...', '...owwo...', '...occo...', '..occcco..', '.occlcccco', 'occllcccco', 'occlccccco', 'occcccccco', 'occcccccco', '.occcccco.', '..oooooo..'];

/**
 * The laboratory, where studying happens: a sprite-stacked pixel diorama (plank floor, brick walls,
 * a candle-lit table with a rune circle and the hourglass, a cauldron and an enchantment pedestal).
 * Idle: the wizard looks around, and "Start session" opens the study-time pop-up.
 * Studying (focus mode): the HUD disappears, the room dims, the hourglass flips and its sand falls for
 * the whole session while the wizard works at a station. Done: a potion pops out, then the rewards
 * card, then an optional break.
 */
export function LabScene({ nav }: { nav: Nav }) {
  const { state, dispatch } = useGame();
  const session = state.activeSession;
  const result = state.pendingResult;
  const onBreak = state.breakEndsAt !== null;
  const now = useNow(200, session !== null || onBreak);

  const [setupOpen, setSetupOpen] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [cardVisible, setCardVisible] = useState(false);

  // When a session ends: let the potion pop out first, then show the rewards card.
  const resultId = result?.id;
  const celebrating = !!result?.completed && !cardVisible;
  useEffect(() => {
    if (!resultId) return;
    setCardVisible(false);
    const t = setTimeout(() => setCardVisible(true), result?.completed ? CELEBRATE_MS : 0);
    return () => clearTimeout(t);
  }, [resultId]);

  // Session over: highlight the browser tab until the player comes back to collect the rewards.
  useTabAlert(result !== null, result?.completed ? '🧪 Session complete! Collect your rewards' : '⏹ Session ended', '🧪');

  // Focus-mode niceties: countdown in the tab title, and keep the screen awake while studying.
  useEffect(() => {
    if (!session) return;
    const remaining = (session.plannedMinutes - studiedMinutes(session, now)) * 60_000;
    document.title = `⏳ ${clock(remaining)} · Wizard Study`;
  }, [session, now]);
  useEffect(() => {
    if (!session) {
      if (!result) document.title = BASE_TITLE;
      return;
    }
    let lock: { release: () => Promise<void> } | null = null;
    const nv = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    nv.wakeLock
      ?.request('screen')
      .then((l) => (lock = l))
      .catch(() => {});
    return () => {
      void lock?.release().catch(() => {});
    };
  }, [session]);

  const start = (minutes: number) => {
    primeAudio();
    if (state.settings.sound) playStart();
    navigator.vibrate?.(60);
    setSetupOpen(false);
    const station: Station = Math.random() < 0.5 ? 'potion' : 'enchant';
    dispatch({ type: 'startSession', minutes, now: Date.now(), station, id: newId() });
    setFlipping(true);
    setTimeout(() => setFlipping(false), FLIP_MS);
  };

  const endEarly = () => {
    if (!session) return;
    if (state.settings.sound && !isSessionDue(session, Date.now())) playEndEarly();
    dispatch({ type: 'endSessionEarly', now: Date.now() });
  };

  const progress = session ? sessionProgress(session, now) : 1;
  const remainingMs = session ? (session.plannedMinutes - studiedMinutes(session, now)) * 60_000 : 0;

  let mode: Mode = 'idle';
  let spot = SPOTS.idle;
  if (session) {
    mode = 'work';
    spot = SPOTS[session.station];
  } else if (celebrating) {
    mode = 'cheer';
    spot = SPOTS.cheer;
  } else if (onBreak) {
    mode = 'chill';
    spot = SPOTS.chill;
  }
  const facing: 1 | -1 = session?.station === 'potion' ? -1 : 1;
  const potion = result?.potion ? potionDef(result.potion) : null;
  const station = session?.station ?? null;
  const focus = session !== null;

  // ------------------------------------------------------------ the diorama
  const cam = useRoomCamera(ROOM.w, ROOM.d, ROOM.wall);
  const tick = useTick(220);
  const frame = wizardFrameFor(mode, tick);
  const hop = mode === 'cheer' && tick % 2 === 0 ? 3 : 0;
  const canStart = !session && !result;

  const objects = useMemo<StackObject[]>(
    () => [
      { id: 'floor', model: labFloor(), x: 0, y: 0, ground: true },
      { id: 'wall-n', model: labBackWall(), x: -1, y: -38, ground: true },
      { id: 'wall-w', model: labSideWall(), x: -52, y: 0, ground: true },
      { id: 'books', model: labBookshelf(), x: -30, y: -32 },
      { id: 'jars', model: labJarShelf(), x: 30, y: -32 },
      { id: 'rack', model: labPotionRack(), x: -47, y: -16, rot: -Math.PI / 2 },
      { id: 'crates', model: labCrates(), x: -41, y: 26 },
      {
        id: 'table',
        model: labTable(),
        x: 0,
        y: 0,
        ...(canStart ? { label: 'Start session', ariaLabel: 'Turn the hourglass: start a study session', onActivate: () => setSetupOpen(true) } : {}),
      },
      { id: 'cauldron', model: labCauldron(), ...CAULDRON },
      { id: 'enchant', model: labEnchant(), ...ENCHANT },
      { id: 'crystal', model: labCrystal(), ...ENCHANT, z: 15, spin: station === 'enchant' ? 2.4 : 0.9, bob: 1.5 },
      { id: 'wizard', billboard: wizardFrame(frame, facing), x: spot.x, y: spot.y, z: hop },
    ],
    [frame, facing, spot.x, spot.y, hop, station, canStart],
  );

  const overlay = (ctx: CanvasRenderingContext2D, p: Projection) => drawLabFx(ctx, p, { station, running: focus, celebrating, chill: mode === 'chill', spot });
  const underlay = (ctx: CanvasRenderingContext2D, p: Projection) => {
    // The moon, visible only through the window hole in the back wall.
    const m = p.project(4, -40, 27);
    const r = Math.max(3, Math.round(3 * p.zoom));
    glow(ctx, m.x, m.y, r * 4, 'rgba(180, 200, 255, 0.5)', 0.6);
    for (let dy = -r; dy <= r; dy++) {
      const w = Math.round(Math.sqrt(r * r - dy * dy));
      ctx.fillStyle = dy < -r / 3 ? '#fffbe0' : '#f3e7b0';
      ctx.fillRect(m.x - w, m.y + dy, w * 2, 1);
    }
  };

  // Screen anchor of the table top (the table sits at the world origin, the camera's centre).
  const anchorY = (cam.offsetY - TABLE_TOP * cam.zoom) * cam.pixelSize;
  const hgScale = cam.zoom * cam.pixelSize * 0.8;

  return (
    <div className={`room lab rm-room${focus ? ' rm-room--focus' : ''}`}>
      <SpriteStackScene
        objects={objects}
        pixelSize={cam.pixelSize}
        zoom={cam.zoom}
        tilt={ROOM_TILT}
        initialAngle={ROOM_ANGLE}
        rotatable={false}
        offsetY={Math.round(cam.offsetY)}
        background={LAB_BG}
        underlay={underlay}
        overlay={overlay}
        className="rm-scene"
        ariaLabel="The laboratory: a candle-lit round table with a giant hourglass and a glowing rune circle, a bubbling cauldron, an enchantment pedestal with a floating crystal, and bookshelves under a night-sky window"
      >
        <div className="rm-anchor" style={{ top: `calc(50% + ${anchorY}px)` }}>
          {celebrating && <span className="rm-rays" aria-hidden="true" />}
          <Hourglass progress={progress} running={focus} flipping={flipping} done={celebrating} scale={hgScale} />
          {celebrating && potion && (
            <span className="rm-potion" style={{ bottom: 25 * hgScale + 8 }} aria-hidden="true">
              <img src={gridUrl(POTION_GRID, { o: P.outline, w: P.woodPale, c: potion.color, l: '#ffffff' })} width={10 * hgScale * 0.9} height={11 * hgScale * 0.9} alt="" className="px-pixelated" />
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <span key={a} className="rm-spark" style={{ ['--a' as string]: `${a}deg` }} />
              ))}
            </span>
          )}
        </div>
      </SpriteStackScene>
      <div className="rm-vignette" aria-hidden="true" />

      {/* ---------- UI layers ---------- */}

      {!session && !result && (
        <div className="rm-top">
          <PixelButton variant="wood" size="sm" icon="back" onClick={(e) => nav.go('island', e.currentTarget)}>
            Island
          </PixelButton>
        </div>
      )}

      {session && (
        <div className="rm-focus">
          <PixelPanel variant="ornate-night" className="rm-focus__timer-box px-panel--shadow">
            <PixelIcon name="hourglass" scale={3} />
            <span className="rm-focus__timer" role="timer" aria-live="off" aria-label="Time remaining">
              {clock(remainingMs)}
            </span>
          </PixelPanel>
          <PixelPanel variant="night" className="rm-focus__caption">
            <PixelIcon name={session.station === 'potion' ? 'flask' : 'wand'} scale={2} />
            <span>
              {flipping ? 'The hourglass turns…' : `${state.name ?? 'Your wizard'} is ${session.station === 'potion' ? 'brewing at the potion station' : 'enchanting at the enchantment station'}`}
            </span>
          </PixelPanel>
          <div className="rm-focus__end">
            <HoldButton
              holdMs={HOLD_TO_END_MS}
              label="End session early: press and hold"
              onComplete={endEarly}
              onTick={(p) => state.settings.sound && playHoldTick(p)}
            >
              Hold to end session
            </HoldButton>
            <PixelPanel variant="night" as="p" id="hold-btn-hint" className="rm-focus__hint">
              Ending early keeps only {Math.round(EARLY_END_REWARD_RATE * 100)}% of the XP and gold, with no potion or bonus.
            </PixelPanel>
          </div>
        </div>
      )}

      {celebrating && (
        <div className="rm-celebrate" role="status">
          <Ribbon as="p" color="purple" className="rm-celebrate__ribbon">
            Session complete!
          </Ribbon>
        </div>
      )}

      {!session && !result && (
        <div className="rm-bottom">
          {onBreak ? (
            <PixelPanel variant="ornate-parchment" className="rm-break px-panel--shadow">
              <div className="rm-break__time">
                <p className="rm-break__label">
                  <PixelIcon name="tea" scale={3} /> Break time
                </p>
                <p className="rm-break__timer" role="timer">
                  {clock(breakRemainingMs(state, now))}
                </p>
              </div>
              <div className="rm-break__body">
                <p className="rm-break__hint">Stretch, drink some water, rest your eyes. Or spend your XP in the Library.</p>
                <div className="rm-break__actions">
                  <PixelButton variant="parchment" size="sm" onClick={() => dispatch({ type: 'skipBreak' })}>
                    Skip break
                  </PixelButton>
                  <PixelButton variant="gold" size="sm" icon="play" onClick={() => setSetupOpen(true)}>
                    Start next session
                  </PixelButton>
                </div>
              </div>
            </PixelPanel>
          ) : (
            <PixelButton variant="gold" size="xl" icon="hourglass" className="rm-start" onClick={() => setSetupOpen(true)}>
              Start session
            </PixelButton>
          )}
        </div>
      )}

      {setupOpen && <SessionSetup initial={state.settings.lastSessionMinutes} demo={state.settings.demoSpeed} onStart={start} onClose={() => setSetupOpen(false)} />}

      {result && cardVisible && (
        <ResultCard
          result={result}
          xpUnspent={state.xpUnspent}
          onBreak={() => dispatch({ type: 'acknowledgeResult', takeBreak: true, now: Date.now() })}
          onSkip={() => dispatch({ type: 'acknowledgeResult', takeBreak: false, now: Date.now() })}
        />
      )}
    </div>
  );
}

const LAB_BG = nightBackground('#0b0820', '#1e1538');

/** Sprite frame for the current mode: blinks when idle, stirs while working, hops when cheering, dozes on a break. */
function wizardFrameFor(mode: Mode, tick: number): WizardFrame {
  switch (mode) {
    case 'work':
      return tick % 4 < 2 ? 'work' : 'idle';
    case 'cheer':
      return 'cheer';
    case 'chill':
      return tick % 40 > 24 ? 'sleep' : tick % 16 === 0 ? 'blink' : 'idle';
    default:
      return tick % 18 === 0 || tick % 47 === 0 ? 'blink' : 'idle';
  }
}

/** Candle flames, rune circle, bubbles, sparks, moonbeam and dust: all pure functions of time. */
function drawLabFx(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  s: { station: Station | null; running: boolean; celebrating: boolean; chill: boolean; spot: { x: number; y: number } },
) {
  const { t, zoom: Z } = p;
  const u = Math.max(1, Math.round(Z));

  // Moonbeam from the window across the floor, with dust motes in it.
  const a = p.project(-8, -36, 29);
  const b = p.project(7, -36, 29);
  const c = p.project(16, -4, 0);
  const d = p.project(-2, -4, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(120, 150, 255, 0.07)';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  motes(ctx, Math.min(a.x, d.x), a.y, Math.abs(c.x - a.x) + 4, Math.max(4, c.y - a.y), t, 16, '#dfe6ff', 3);

  // Rune circle on the table: brighter and faster while studying.
  const hot = s.running || s.celebrating;
  const pulse = 0.6 + 0.4 * Math.sin(t * (hot ? 3 : 1.2));
  const rc = hot ? '#ffb347' : 'rgba(255, 179, 71, 0.55)';
  const center = p.project(0, 0, TABLE_TOP + 0.2);
  glow(ctx, center.x, center.y, (hot ? 26 : 16) * Z, 'rgba(255, 150, 60, 0.45)', pulse);
  ring(p, ctx, 0, 0, TABLE_TOP + 0.2, 11, t * (hot ? 0.6 : 0.15), rc, 3);
  ring(p, ctx, 0, 0, TABLE_TOP + 0.2, 8.5, -t * (hot ? 0.4 : 0.1), rc);
  runeLines(p, ctx, 0, 0, TABLE_TOP + 0.2, 8.5, -t * (hot ? 0.4 : 0.1), 5, 2, hot ? '#ffd27a' : 'rgba(255, 210, 122, 0.45)');

  // Candles on the table and sconces on the west wall.
  LAB_CANDLES.forEach(([x, y, h], i) => {
    const q = p.project(x - 15 + 0.5, y - 15 + 0.5, TABLE_TOP + h);
    flame(ctx, q.x, q.y, t, i + 1, Z);
  });
  for (const [y, i] of [
    [-13.5, 7],
    [14.5, 8],
  ] as const) {
    const q = p.project(-50.5, y, 22);
    flame(ctx, q.x, q.y, t, i, Z, 1.4);
  }

  // Cauldron: embers below, bubbles rising (more while brewing).
  const brewing = s.station === 'potion';
  const ember = p.project(CAULDRON.x, CAULDRON.y + 8, 0.5);
  glow(ctx, ember.x, ember.y, 10 * Z, 'rgba(255, 120, 40, 0.6)', 0.6 + 0.3 * Math.sin(t * 7));
  const brew = p.project(CAULDRON.x, CAULDRON.y, 12);
  glow(ctx, brew.x, brew.y, (brewing ? 18 : 10) * Z, 'rgba(110, 230, 120, 0.5)', 0.7);
  const nb = brewing ? 9 : 4;
  for (let i = 0; i < nb; i++) {
    const ph = (t * (brewing ? 0.7 : 0.4) + i / nb) % 1;
    const bx = CAULDRON.x + Math.sin(i * 2.7) * 4 + Math.sin(t * 2 + i) * 0.6;
    const by = CAULDRON.y + Math.cos(i * 1.9) * 3;
    const q = p.project(bx, by, 12 + ph * (brewing ? 14 : 8));
    ctx.globalAlpha = 1 - ph;
    if (ph > 0.85) {
      dot(ctx, q.x - u, q.y, '#c8f7c8', u);
      dot(ctx, q.x + u, q.y, '#c8f7c8', u);
    } else dot(ctx, q.x, q.y, i % 2 ? '#bbf7d0' : '#7be37b', ph < 0.4 && i % 3 === 0 ? u * 2 : u);
  }
  ctx.globalAlpha = 1;

  // Enchanting: sparks orbiting the crystal.
  const enchanting = s.station === 'enchant';
  const cr = p.project(ENCHANT.x, ENCHANT.y, 20);
  glow(ctx, cr.x, cr.y, (enchanting ? 22 : 12) * Z, 'rgba(126, 232, 255, 0.5)', 0.6 + 0.3 * Math.sin(t * 2));
  const ns = enchanting ? 8 : 3;
  for (let i = 0; i < ns; i++) {
    const ang = t * (enchanting ? 2.2 : 0.9) + (i / ns) * Math.PI * 2;
    const q = p.project(ENCHANT.x + Math.cos(ang) * 7, ENCHANT.y + Math.sin(ang) * 7, 18 + Math.sin(t * 3 + i) * 3);
    dot(ctx, q.x, q.y, i % 2 ? P.magic : P.magicPink, u);
  }

  // The wizard's work sparks / break-time steam.
  const w = p.project(s.spot.x, s.spot.y, 0);
  if (s.station) {
    const dir = s.station === 'potion' ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      const ph = (t * 1.6 + i / 3) % 1;
      dot(ctx, w.x + dir * (9 + ph * 6) * Z, w.y - (8 + ph * 8) * Z, ['#fde68a', '#a7f3d0', '#c4b5fd'][i]!, u);
    }
  } else if (s.chill) {
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.5 + i / 3) % 1;
      ctx.globalAlpha = 1 - ph;
      dot(ctx, w.x + 9 * Z + Math.sin(t * 2 + i) * Z, w.y - (14 + ph * 10) * Z, '#e8e4ff', u);
    }
    ctx.globalAlpha = 1;
  }

  // Celebration: sparkles shooting out of the hourglass.
  if (s.celebrating) {
    const h = p.project(0, 0, TABLE_TOP + 20);
    for (let i = 0; i < 16; i++) {
      const ph = (t * 0.9 + i / 16) % 1;
      const ang = (i / 16) * Math.PI * 2 + i;
      dot(ctx, h.x + Math.cos(ang) * ph * 40 * Z, h.y + Math.sin(ang) * ph * 26 * Z, i % 3 ? P.goldLight : P.magicPink, u);
    }
  }
}
