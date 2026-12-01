import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { PixelIcon } from '../pixel/icons';
import { SAVE_KEY } from './config';
import { playBreakOver, playComplete } from './sound';
import { duration } from './format';
import { fetchServerNow } from './serverTime';
import { detectClockJump, gameReducer, isSessionDue, serverClockCorrection, sessionEndsAt, type GameAction, type GameState } from './state';
import { loadState, sanitizeState, saveState } from './storage';

interface Toast {
  id: number;
  text: string;
}

interface GameContextValue {
  state: GameState;
  dispatch: (action: GameAction) => void;
  toast: (text: string) => void;
}

const GameContext = createContext<GameContextValue | null>(null);

function notify(title: string, body: string, enabled: boolean) {
  if (!enabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return;
  try {
    new Notification(title, { body });
  } catch {
    /* some mobile browsers only allow notifications from a service worker */
  }
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, undefined, () => loadState(Date.now()));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  // Persist every change.
  useEffect(() => saveState(state), [state]);

  // Another tab changed the save: adopt it so two tabs never overwrite each other's progress.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SAVE_KEY || !e.newValue) return;
      try {
        const next = sanitizeState(JSON.parse(e.newValue), Date.now());
        if (next) dispatch({ type: 'replace', state: next });
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Finish the session when its time is up. Time is computed from timestamps, so a refresh or a
  // closed tab never loses or double-counts study time. Two clock guards stop a changed device
  // clock from finishing a session early:
  //  1. While the app is open, the wall clock is compared with the monotonic clock every tick.
  //     A jump is removed from the session straight away.
  //  2. The session is anchored to the host server's clock at the start. Before it is credited
  //     (and after any jump, or when the tab comes back), the server clock has the final say,
  //     which also catches a clock changed while the app was closed, and gives back real time
  //     lost to a sleeping laptop. Offline, guard 1 is all there is.
  const sessionId = state.activeSession?.id;
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let inflight: Promise<number | null> | null = null;
    let completing = false;
    let lastVerify = 0;
    let jumpedMs = 0; // removed by the device guard since the last server check
    let last = { wall: Date.now(), mono: performance.now() };
    const current = () => {
      const s = stateRef.current.activeSession;
      return s && s.id === sessionId ? s : null;
    };
    const tellIfRemoved = (removedMs: number) => {
      if (removedMs > 60_000) toast(`Your device clock jumped, so ${duration(removedMs / 60_000)} didn't count towards this session.`);
    };

    // Only anchor sessions this page has watched from the start; an older session's elapsed time can't be trusted.
    const canAnchor = Date.now() - (current()?.startedAt ?? 0) < 10_000;
    const anchor = () => {
      const s = current();
      if (!canAnchor || !s || s.serverStartedAt !== null) return;
      void fetchServerNow().then((serverNow) => {
        const cur = current();
        if (cancelled || serverNow === null || !cur) return;
        dispatch({ type: 'anchorSession', id: cur.id, serverStartedAt: serverNow - (Date.now() - cur.startedAt) });
      });
    };

    /**
     * Lets the server clock correct the session. Resolves to the ms it removed (negative = gave back),
     * or null if it couldn't check. Tells the player when time ended up not counting.
     */
    const verify = (): Promise<number | null> => {
      if (inflight) return inflight;
      const s = current();
      if (!s || s.serverStartedAt === null) return Promise.resolve(null);
      lastVerify = Date.now();
      inflight = fetchServerNow().then((serverNow) => {
        inflight = null;
        const cur = current();
        if (cancelled || serverNow === null || !cur) return null;
        const ms = serverClockCorrection(cur, Date.now(), serverNow);
        if (ms !== 0) dispatch({ type: 'shiftSessionClock', id: cur.id, ms });
        tellIfRemoved(jumpedMs + ms);
        jumpedMs = 0;
        return ms;
      });
      return inflight;
    };

    const finish = () => {
      const s = current();
      const now = Date.now();
      if (cancelled || !s || !isSessionDue(s, now)) return;
      const live = now - sessionEndsAt(s) < 10_000; // don't chime for sessions that ended while the app was closed
      if (live) {
        if (stateRef.current.settings.sound) playComplete();
        navigator.vibrate?.([180, 90, 180]);
        notify('Session complete! 🧪', 'Your potion is ready. Come collect your rewards.', stateRef.current.settings.notifications);
      }
      dispatch({ type: 'completeSession', now });
    };

    const tick = () => {
      const s = current();
      if (!s || completing) return;
      const now = Date.now();
      const mono = performance.now();
      const jump = detectClockJump(last, { wall: now, mono });
      last = { wall: now, mono };
      if (jump !== 0) {
        dispatch({ type: 'shiftSessionClock', id: s.id, ms: jump });
        jumpedMs += jump;
        void verify().then((fix) => {
          if (fix === null) {
            tellIfRemoved(jumpedMs); // offline: the device guard's correction stands
            jumpedMs = 0;
          }
        });
        return; // judge "is it due?" on the next tick, once the shift has landed
      }
      if (!isSessionDue(s, now)) return;
      if (s.serverStartedAt === null) return finish();
      completing = true;
      void verify().then((fix) => {
        completing = false;
        // Corrected by the server: the next tick decides again with the fixed start time.
        if (!fix) finish();
      });
    };

    const onVisible = () => {
      tick();
      if (document.visibilityState === 'visible' && Date.now() - lastVerify > 15_000) void verify();
    };

    anchor();
    void verify();
    tick();
    const timer = setInterval(tick, 250);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', anchor);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', anchor);
    };
  }, [sessionId, toast]);

  // End the break when its timer runs out.
  const breakEndsAt = state.breakEndsAt;
  useEffect(() => {
    if (breakEndsAt === null) return;
    const remaining = breakEndsAt - Date.now();
    if (remaining <= 0) {
      dispatch({ type: 'skipBreak' });
      return;
    }
    const timer = setTimeout(() => {
      if (stateRef.current.settings.sound) playBreakOver();
      notify('Break is over ⏳', 'Ready for another study session?', stateRef.current.settings.notifications);
      toast('Break is over. Ready for another session?');
      dispatch({ type: 'skipBreak' });
    }, remaining);
    return () => clearTimeout(timer);
  }, [breakEndsAt, toast]);

  const value = useMemo(() => ({ state, dispatch, toast }), [state, toast]);

  return (
    <GameContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <PixelIcon name="sparkle" scale={2} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </GameContext.Provider>
  );
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}

/** Re-renders the caller every `ms` while `active` is true, returning the current time. */
export function useNow(ms: number, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms, active]);
  return now;
}

export function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}
