import { useCallback, useEffect, useMemo, useState } from 'react';
import { SpellCard } from '../components/SpellCard';
import { elementIcon, upgradeIcon } from '../components/spellIcons';
import { ELEMENTS, MANA_UPGRADES, WARD, getUpgrade, spellsFor, type ElementId, type UpgradeDef } from '../game/content';
import { maxLevelOf, upgradeCost } from '../game/progression';
import { playClick, playDenied, playHover, playPage } from '../game/sound';
import { upgradeState, type GameState } from '../game/state';
import { useGame } from '../game/store';
import { PixelIcon } from '../pixel/icons';
import { P } from '../pixel/palette';
import { PixelBadge, PixelBar, PixelButton, PixelIconButton, PixelPanel, Ribbon } from '../pixel/PixelUI';
import { SpriteStackScene, type Projection, type StackObject } from '../pixel/SpriteStackScene';
import {
  ROOM,
  libBackWall,
  libBooks,
  libCandle,
  libDesk,
  libFloor,
  libManaShelf,
  libSealedShelf,
  libSideWall,
  libSpellShelf,
  libTallShelf,
  libTree,
} from '../pixel/models/rooms';
import type { Nav } from './nav';
import { ROOM_ANGLE, ROOM_TILT, dot, flame, glow, motes, nightBackground, ring, useRoomCamera, useTick, wizardFrame } from './roomFx';
import './rooms.css';

type Shelf = 'spell' | 'mana';
const ANIM_MS = 380;

const CANDLES = [
  { x: -28, y: -14, z: 38 },
  { x: 26, y: -16, z: 40 },
  { x: -10, y: -22, z: 43 },
  { x: 14, y: 12, z: 35 },
  { x: -20, y: 14, z: 33 },
];
const FLOATING_BOOKS = [
  { x: -19, y: -2, z: 28, rot: 0.4 },
  { x: 19, y: -9, z: 33, rot: -0.7 },
  { x: -4, y: 15, z: 25, rot: 1.6 },
];
const TREE = { x: 0, y: -6 };
const DESK = { x: 11, y: 25 };
const SHELVES = { spell: { x: -36, y: 6 }, mana: { x: 36, y: 6 }, sealed: { x: 35, y: 26 } };

/**
 * The library: a dark-blue arcane hall with tall bookshelves, a glowing magic tree in the middle,
 * floating books and candles, all sprite-stacked pixel art. Spell Scrolls and Mana Scrolls open;
 * a third, chained shelf is sealed for later.
 * Shelf → the spellbook opens on that chapter → pick a spell → the book widens and turns to that
 * spell's page, with its full description, where you invest XP.
 * Back closes everything up again in reverse; one more back returns to the island.
 */
export function LibraryScene({ nav }: { nav: Nav }) {
  const { state, toast } = useGame();
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [scrollClosing, setScrollClosing] = useState(false);
  const [expanded, setExpanded] = useState<ElementId | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [cardClosing, setCardClosing] = useState(false);
  const sound = state.settings.sound;
  const page = useCallback(() => sound && playPage(), [sound]);

  const closeCard = useCallback(() => {
    page();
    setCardClosing(true);
    setTimeout(() => {
      setSelected(null);
      setCardClosing(false);
    }, ANIM_MS);
  }, [page]);

  const closeScroll = useCallback(() => {
    page();
    setScrollClosing(true);
    setTimeout(() => {
      setShelf(null);
      setScrollClosing(false);
    }, ANIM_MS);
  }, [page]);

  const back = useCallback(() => {
    if (selected) closeCard();
    else if (shelf) closeScroll();
  }, [selected, shelf, closeCard, closeScroll]);

  useEffect(() => {
    if (!shelf) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && back();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shelf, back]);

  const openShelf = (s: Shelf) => {
    page();
    setShelf(s);
    setSelected(null);
    // Open the first element with something to do, so the menu never starts empty-looking.
    if (s === 'spell') setExpanded((e) => e ?? 'fire');
  };
  const sealedShelf = () => {
    if (sound) playDenied();
    toast('This shelf is sealed. More scrolls are coming soon.');
  };

  // ------------------------------------------------------------ the diorama
  const cam = useRoomCamera(ROOM.w, ROOM.d, ROOM.libWall);
  const tick = useTick(220);
  const blink = tick % 18 === 0 || tick % 41 === 0;

  const objects = useMemo<StackObject[]>(
    () => [
      { id: 'floor', model: libFloor(), x: 0, y: 0, ground: true },
      { id: 'wall-n', model: libBackWall(), x: -1, y: -38, ground: true },
      { id: 'wall-w', model: libSideWall(), x: -52, y: 0, ground: true },
      ...[-40, -22, 20, 38].map((x) => ({ id: `tall${x}`, model: libTallShelf(), x, y: -32 })),
      { id: 'tree', model: libTree(), ...TREE },
      { id: 'desk', model: libDesk(), ...DESK },
      ...FLOATING_BOOKS.map((b, i) => ({ id: `book${i}`, model: libBooks[i % libBooks.length]!(), ...b, bob: 2, spin: 0.35 * (i % 2 ? -1 : 1) })),
      ...CANDLES.map((c, i) => ({ id: `candle${i}`, model: libCandle(), ...c, bob: 1.2 })),
      { id: 'spell', model: libSpellShelf(), ...SHELVES.spell, label: 'Spell Scrolls', ariaLabel: 'Open the Spell Scrolls', onActivate: () => openShelf('spell') },
      { id: 'mana', model: libManaShelf(), ...SHELVES.mana, label: 'Mana Scrolls', ariaLabel: 'Open the Mana Scrolls', onActivate: () => openShelf('mana') },
      { id: 'sealed', model: libSealedShelf(), ...SHELVES.sealed, label: 'Sealed', ariaLabel: 'Sealed shelf (coming soon)', disabled: true, onActivate: sealedShelf },
      { id: 'wizard', billboard: wizardFrame(blink ? 'blink' : 'idle', 1), x: -22, y: 24 },
    ],
    // openShelf/sealedShelf only close over stable setters, sound and toast.
    [blink, sound],
  );

  return (
    <div className="room library rm-room rm-room--library">
      <SpriteStackScene
        objects={objects}
        pixelSize={cam.pixelSize}
        zoom={cam.zoom}
        tilt={ROOM_TILT}
        initialAngle={ROOM_ANGLE}
        rotatable={false}
        offsetY={cam.offsetY}
        interactive={!shelf}
        background={LIB_BG}
        underlay={libUnderlay}
        overlay={drawLibraryFx}
        className="rm-scene"
        ariaLabel="The library: a glowing magic tree under a tall moonlit window, surrounded by towering bookshelves, floating books and candles"
      />

      {!shelf && (
        <>
          <div className="rm-top">
            <PixelButton variant="wood" size="sm" icon="back" onClick={(e) => nav.go('island', e.currentTarget)}>
              Island
            </PixelButton>
          </div>
          <PixelPanel variant="night" as="p" className="rm-hint">
            <PixelIcon name={state.xpUnspent > 0 ? 'xp' : 'book'} scale={2} />
            <span>{state.xpUnspent > 0 ? `You have ${state.xpUnspent} XP to invest. Pick a shelf.` : 'Pick a shelf to browse your spells. Study in the Laboratory to earn XP.'}</span>
          </PixelPanel>
        </>
      )}

      {shelf && (
        <div className="rm-book-layer" onClick={(e) => e.target === e.currentTarget && back()}>
          <div
            className={`rm-book${scrollClosing ? ' rm-book--closing' : ''}${selected && !cardClosing ? ' rm-book--deep' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={selected ? 'spell-card-title' : 'scroll-title'}
          >
            <nav className="rm-book__tabs" aria-label="Chapters">
              {(
                [
                  ['spell', 'Spells', 'fire', 'red'],
                  ['mana', 'Mana', 'potion', 'blue'],
                ] as const
              ).map(([id, name, icon, color]) => (
                <button
                  key={id}
                  type="button"
                  className={`rm-tab rm-tab--${color}${shelf === id ? ' rm-tab--on' : ''}`}
                  aria-pressed={shelf === id}
                  onPointerEnter={() => sound && playHover()}
                  onClick={() => shelf !== id || selected ? openShelf(id) : undefined}
                >
                  <PixelIcon name={icon} scale={2} />
                  <span>{name}</span>
                </button>
              ))}
              <button type="button" className="rm-tab rm-tab--sealed" aria-disabled="true" onClick={sealedShelf} onPointerEnter={() => sound && playHover()}>
                <PixelIcon name="lock" scale={2} />
                <span>Sealed</span>
              </button>
            </nav>
            <PixelPanel variant="ornate-parchment" className="rm-book__paper px-panel--shadow">
              <div className="rm-book__spine" aria-hidden="true" />
              {selected ? (
                <SpellCard id={selected} onBack={closeCard} closing={cardClosing} />
              ) : (
                <div className="rm-book__menu rm-page" key={shelf}>
                  <div className="rm-book__head">
                    <PixelIconButton icon="back" label="Close the book" onClick={closeScroll} />
                    <Ribbon color={shelf === 'spell' ? 'red' : 'blue'} className="rm-book__title">
                      <span id="scroll-title">{shelf === 'spell' ? 'Spell Scrolls' : 'Mana Scrolls'}</span>
                    </Ribbon>
                    <PixelBadge icon="xp" title="Unspent XP">
                      {state.xpUnspent}
                    </PixelBadge>
                  </div>

                  {shelf === 'spell' ? (
                    <ul className="rm-els">
                      {ELEMENTS.map((el) => {
                        const open = expanded === el.id;
                        return (
                          <li key={el.id} className={`rm-el${el.available ? '' : ' rm-el--sealed'}${open ? ' rm-el--open' : ''}`} style={{ ['--el' as string]: el.color }}>
                            <button
                              type="button"
                              className="rm-el__head"
                              aria-expanded={el.available ? open : undefined}
                              aria-disabled={!el.available || undefined}
                              onPointerEnter={() => sound && playHover()}
                              onClick={() => {
                                if (!el.available) {
                                  if (sound) playDenied();
                                  toast(`${el.name} magic is sealed for now. Coming soon!`);
                                  return;
                                }
                                if (sound) playClick();
                                setExpanded(open ? null : el.id);
                              }}
                            >
                              <span className="rm-slot">
                                <PixelIcon name={el.available ? elementIcon(el.id) : 'lock'} scale={3} />
                              </span>
                              <span className="rm-el__name">{el.name}</span>
                              <span className="rm-el__meta">{el.available ? learnedSummary(state, spellsFor(el.id)) : 'Sealed'}</span>
                              {el.available && <span className={`rm-chev${open ? ' rm-chev--open' : ''}`} aria-hidden="true" />}
                            </button>
                            {el.available && open && (
                              <div className="rm-el__body rm-unfold">
                                <p className="rm-el__blurb">{el.blurb}</p>
                                <ul className="rm-ups">
                                  {spellsFor(el.id).map((u) => (
                                    <UpgradeRow key={u.id} def={u} state={state} onOpen={() => (page(), setSelected(u.id))} />
                                  ))}
                                </ul>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <ul className="rm-ups rm-ups--flat">
                      {/* The Ward opens the dungeon portal, so it sits at the top of the shelf. */}
                      {[WARD, ...MANA_UPGRADES].map((u) => (
                        <UpgradeRow key={u.id} def={u} state={state} onOpen={() => (page(), setSelected(u.id))} />
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </PixelPanel>
          </div>
        </div>
      )}
    </div>
  );
}

function learnedSummary(state: GameState, defs: UpgradeDef[]): string {
  const learned = defs.filter((d) => upgradeState(state, d.id).level > 0).length;
  return `${learned}/${defs.length} learned`;
}

function UpgradeRow({ def, state, onOpen }: { def: UpgradeDef; state: GameState; onOpen: () => void }) {
  const cur = upgradeState(state, def.id);
  const locked = def.requires ? upgradeState(state, def.requires).level < 1 : false;
  const maxed = cur.level >= maxLevelOf(def);
  const cost = maxed ? 1 : upgradeCost(def, cur.level);
  return (
    <li>
      <button type="button" className={`rm-up${locked ? ' rm-up--locked' : ''}${maxed ? ' rm-up--maxed' : ''}`} onClick={onOpen} onPointerEnter={() => state.settings.sound && playHover()}>
        <span className="rm-slot">
          <PixelIcon name={locked ? 'lock' : upgradeIcon(def)} scale={3} />
        </span>
        <span className="rm-up__body">
          <span className="rm-up__name">
            {def.name} <span className="rm-chip">{def.role}</span>
          </span>
          <span className="rm-up__desc">{def.description}</span>
          <span className="rm-up__sub">
            {locked ? `Learn ${getUpgrade(def.requires!)?.name} first` : maxed ? (def.kind === 'ward' ? 'Learned · portal open' : 'Mastered') : cur.level === 0 ? 'Not learned' : `Level ${cur.level}`}
          </span>
          {!locked && <PixelBar value={maxed ? 1 : cur.progress} max={cost} variant="element" className="rm-up__bar" label={`${def.name} progress`} />}
        </span>
        {cur.level > 0 && (
          <PixelBadge variant="wood" className="rm-up__lvl">
            Lv {cur.level}
          </PixelBadge>
        )}
      </button>
    </li>
  );
}

const LIB_BG = nightBackground('#070b1f', '#121a3d');

function libUnderlay(ctx: CanvasRenderingContext2D, p: Projection) {
  // A big moon framed by the tall window (only visible through the hole).
  const m = p.project(-4, -42, 34);
  const r = Math.max(4, Math.round(4 * p.zoom));
  glow(ctx, m.x, m.y, r * 5, 'rgba(140, 170, 255, 0.55)', 0.7);
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.round(Math.sqrt(r * r - dy * dy));
    ctx.fillStyle = dy < 0 ? '#eef2ff' : '#c9d4f5';
    ctx.fillRect(m.x - w, m.y + dy, w * 2, 1);
  }
}

function drawLibraryFx(ctx: CanvasRenderingContext2D, p: Projection) {
  const { t, zoom: Z } = p;
  const u = Math.max(1, Math.round(Z));

  // Moonbeam onto the rug.
  const a = p.project(-7, -36, 40);
  const b = p.project(7, -36, 40);
  const c = p.project(12, 4, 0);
  const d = p.project(-10, 4, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(110, 140, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // The tree glows and breathes; fireflies drift around its canopy; a rune ring circles the roots.
  const crown = p.project(TREE.x, TREE.y, 38);
  glow(ctx, crown.x, crown.y, 40 * Z, 'rgba(110, 240, 200, 0.4)', 0.6 + 0.25 * Math.sin(t * 1.3));
  ring(p, ctx, TREE.x, TREE.y, 2.2, 18, t * 0.12, 'rgba(255, 210, 122, 0.7)', 4);
  for (let i = 0; i < 14; i++) {
    const ang = t * (0.2 + (i % 4) * 0.06) + i * 1.7;
    const rad = 10 + (i % 5) * 3;
    const q = p.project(TREE.x + Math.cos(ang) * rad, TREE.y + Math.sin(ang) * rad * 0.8, 26 + ((i * 7) % 22) + Math.sin(t * 2 + i) * 2);
    ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.7 + i));
    dot(ctx, q.x, q.y, i % 3 ? P.goldLight : P.magic, u);
  }
  ctx.globalAlpha = 1;

  // Floating candles (positions match the bobbing models closely enough at this scale).
  CANDLES.forEach((cd, i) => {
    const bob = Math.sin(t * 1.6 + cd.x * 0.13 + cd.y * 0.07) * 1.2;
    const q = p.project(cd.x, cd.y, cd.z + 5 + bob);
    flame(ctx, q.x, q.y, t, i + 11, Z, 0.9);
  });

  // The crystal ball on the desk, and the glowing books on the two magic shelves.
  const ball = p.project(DESK.x + 4, DESK.y, 14);
  glow(ctx, ball.x, ball.y, 18 * Z, 'rgba(90, 170, 255, 0.6)', 0.65 + 0.3 * Math.sin(t * 2.4));
  for (const [s, col] of [
    [SHELVES.spell, 'rgba(255, 160, 70, 0.45)'],
    [SHELVES.mana, 'rgba(126, 232, 255, 0.45)'],
  ] as const) {
    const q = p.project(s.x, s.y + 3, 18);
    glow(ctx, q.x, q.y, 16 * Z, col, 0.45 + 0.2 * Math.sin(t * 1.8 + s.x));
  }

  // Dust in the air.
  motes(ctx, 0, 0, p.width, p.height, t, 30, '#b9c6ff', 9);
}
