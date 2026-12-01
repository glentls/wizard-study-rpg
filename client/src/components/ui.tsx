import { useEffect, useRef, type ReactNode } from 'react';
import { playPage } from '../game/sound';
import { PixelButton, PixelIconButton, Ribbon } from '../pixel/PixelUI';

/** Pixel modal: an ornate parchment page that pops in with a page-turn sound. */
export function Modal({
  title,
  children,
  onClose,
  className = '',
  labelledBy,
}: {
  title?: ReactNode;
  children: ReactNode;
  onClose?: () => void;
  className?: string;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    playPage();
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('[autofocus], input, button:not([disabled]):not(.modal__close)');
    first?.focus();
    return () => prev?.focus?.();
  }, []);

  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} className={`modal parchment ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? 'modal-title'}>
        {onClose && <PixelIconButton icon="close" label="Close" variant="red" className="modal__close" onClick={onClose} />}
        {title && (
          <Ribbon as="h2" color="purple" className="modal__title modal__ribbon">
            <span id="modal-title">{title}</span>
          </Ribbon>
        )}
        {children}
      </div>
    </div>
  );
}

export function Bar({ value, max, className = '', label }: { value: number; max: number; className?: string; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`bar ${className}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="bar__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <PixelButton variant="wood" size="sm" icon="back" className="back-btn" onClick={onClick}>
      {label}
    </PixelButton>
  );
}
