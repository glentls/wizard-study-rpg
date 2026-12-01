import type { ButtonHTMLAttributes, CSSProperties, ElementType, ReactNode } from 'react';
import { playClick, playHover } from '../game/sound';
import { PixelIcon, type IconName } from './icons';
import type { FrameName } from './theme';

/**
 * The pixel UI kit. Every box in the game is one of these, never a bare text block:
 *   <PixelPanel>  framed box (parchment, paper, wood, night, stone, ornate-*)
 *   <PixelButton> framed button with hover lift, press-in, and 8-bit sounds
 *   <PixelBar>    segmented progress bar
 *   <PixelBadge>  small framed chip (currency, level, tags)
 *   <Ribbon>      banner heading
 * Styles live in pixel.css.
 */

export type PanelVariant = 'parchment' | 'paper' | 'wood' | 'night' | 'stone' | 'ornate-parchment' | 'ornate-night' | 'ornate-wood';

export function PixelPanel({
  variant = 'parchment',
  as: Tag = 'div',
  className = '',
  style,
  children,
  ...rest
}: {
  variant?: PanelVariant;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
} & Record<string, unknown>) {
  return (
    <Tag className={`px-panel px-panel--${variant} ${className}`} style={style} {...rest}>
      {children}
    </Tag>
  );
}

export type ButtonVariant = Extract<FrameName, 'gold' | 'purple' | 'wood' | 'parchment' | 'stone' | 'red' | 'green' | 'night'>;

export function PixelButton({
  variant = 'gold',
  size = 'md',
  icon,
  iconRight,
  sfx = true,
  block = false,
  className = '',
  children,
  onClick,
  onPointerEnter,
  type = 'button',
  ...rest
}: {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  icon?: IconName;
  iconRight?: IconName;
  /** Play hover/click sounds. */
  sfx?: boolean;
  block?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const iconScale = size === 'sm' ? 2 : size === 'xl' ? 4 : 3;
  return (
    <button
      type={type}
      className={`px-btn px-btn--${variant} px-btn--${size}${block ? ' px-btn--block' : ''} ${className}`}
      onPointerEnter={(e) => {
        if (sfx && !e.currentTarget.disabled) playHover();
        onPointerEnter?.(e);
      }}
      onClick={(e) => {
        if (sfx) playClick();
        onClick?.(e);
      }}
      {...rest}
    >
      {icon && <PixelIcon name={icon} scale={iconScale} />}
      {children != null && <span className="px-btn__label">{children}</span>}
      {iconRight && <PixelIcon name={iconRight} scale={iconScale} />}
    </button>
  );
}

/** Square icon-only button (close, back, settings). Always needs an accessible label. */
export function PixelIconButton({
  icon,
  label,
  variant = 'wood',
  className = '',
  ...rest
}: { icon: IconName; label: string; variant?: ButtonVariant } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return <PixelButton icon={icon} variant={variant} size="sm" aria-label={label} title={label} className={`px-btn--icon ${className}`} {...rest} />;
}

export function PixelBar({
  value,
  max,
  label,
  variant = 'xp',
  segments = 0,
  className = '',
  style,
}: {
  value: number;
  max: number;
  label: string;
  variant?: 'xp' | 'gold' | 'hp' | 'mana' | 'green' | 'element';
  /** Draw notches every 1/segments (0 = smooth). */
  segments?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className={`px-bar px-bar--${variant} ${className}`}
      style={{ ...style, ['--segments' as string]: segments || undefined }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div className="px-bar__fill" style={{ width: `${pct}%` }} />
      {segments > 0 && <div className="px-bar__notches" />}
    </div>
  );
}

export function PixelBadge({
  icon,
  children,
  variant = 'night',
  className = '',
  title,
}: {
  icon?: IconName;
  children: ReactNode;
  variant?: 'night' | 'parchment' | 'wood';
  className?: string;
  title?: string;
}) {
  return (
    <span className={`px-badge px-badge--${variant} ${className}`} title={title}>
      {icon && <PixelIcon name={icon} scale={2} />}
      <span className="px-badge__text">{children}</span>
    </span>
  );
}

/** Banner ribbon heading, like the "INFO" / "QUESTS" tabs on the moodboard. */
export function Ribbon({ children, as: Tag = 'h2', className = '', color = 'red' }: { children: ReactNode; as?: ElementType; className?: string; color?: 'red' | 'purple' | 'green' | 'blue' }) {
  return <Tag className={`px-ribbon px-ribbon--${color} ${className}`}>{children}</Tag>;
}
