import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * A button that only fires after being held down for `holdMs`, so a stray tap can't trigger it.
 * Works with mouse, touch and keyboard (hold Space or Enter). A fill sweeps across while held
 * and drains away if you let go early.
 */
export function HoldButton({
  holdMs,
  onComplete,
  onTick,
  className = '',
  label,
  children,
}: {
  holdMs: number;
  onComplete: () => void;
  /** Called a few times while held, with progress 0..1 (for a sound or haptic tick). */
  onTick?: (progress: number) => void;
  className?: string;
  label: string;
  children: ReactNode;
}) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [nudge, setNudge] = useState(0);
  const startedAt = useRef<number | null>(null);
  const frame = useRef(0);
  const ticks = useRef(0);
  const done = useRef(false);

  const stop = (completed: boolean) => {
    cancelAnimationFrame(frame.current);
    const heldFor = startedAt.current === null ? 0 : performance.now() - startedAt.current;
    startedAt.current = null;
    setHolding(false);
    setProgress(0);
    // A quick tap: remind the player this button needs holding.
    if (!completed && heldFor < 350) setNudge((n) => n + 1);
  };

  const step = () => {
    if (startedAt.current === null) return;
    const p = Math.min(1, (performance.now() - startedAt.current) / holdMs);
    setProgress(p);
    const tick = Math.floor(p * 4);
    if (tick > ticks.current && p < 1) {
      ticks.current = tick;
      onTick?.(p);
    }
    if (p >= 1 && !done.current) {
      done.current = true;
      stop(true);
      onComplete();
      return;
    }
    frame.current = requestAnimationFrame(step);
  };

  const begin = () => {
    if (startedAt.current !== null) return;
    done.current = false;
    ticks.current = 0;
    startedAt.current = performance.now();
    setHolding(true);
    frame.current = requestAnimationFrame(step);
  };

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return (
    <button
      type="button"
      className={`hold-btn${holding ? ' hold-btn--holding' : ''} ${className}`}
      style={{ ['--hold' as string]: progress }}
      aria-label={label}
      aria-describedby="hold-btn-hint"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        begin();
      }}
      onPointerUp={() => startedAt.current !== null && stop(false)}
      onPointerCancel={() => startedAt.current !== null && stop(false)}
      onLostPointerCapture={() => startedAt.current !== null && stop(false)}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && startedAt.current !== null) stop(false);
      }}
      onBlur={() => startedAt.current !== null && stop(false)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => e.preventDefault()}
    >
      <span className="hold-btn__fill" aria-hidden="true" />
      <span className="hold-btn__label" key={nudge} data-nudge={nudge > 0 || undefined}>
        {children}
      </span>
    </button>
  );
}
