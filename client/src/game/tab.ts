/**
 * The browser tab as a signal: its title and icon. When a session ends while the player is in
 * another tab, the title flashes and the icon gets a badge until they come back to collect.
 */
import { useEffect } from 'react';

export const BASE_TITLE = 'Wizard Study';

function emojiIcon(emoji: string, badge: boolean): string {
  const dot = badge ? "<circle cx='80' cy='20' r='18' fill='%23ef4444' stroke='white' stroke-width='5'/>" : '';
  return `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${emoji}</text>${dot}</svg>`;
}

export function setFavicon(emoji: string, badge = false) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  const href = emojiIcon(emoji, badge);
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
}

/**
 * While `active`, prompt the player to come back: in a background tab the title alternates
 * between `message` and the game name and the icon shows a red badge; once the tab is visible
 * the title settles on `message`. Restores the normal title and icon when it ends.
 */
export function useTabAlert(active: boolean, message: string, emoji: string) {
  useEffect(() => {
    if (!active) return;
    let flip = false;
    const render = () => {
      const hidden = document.visibilityState === 'hidden';
      flip = hidden ? !flip : false;
      document.title = flip ? BASE_TITLE : message;
      setFavicon(emoji, hidden);
    };
    render();
    const timer = setInterval(render, 1000);
    document.addEventListener('visibilitychange', render);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', render);
      document.title = BASE_TITLE;
      setFavicon('🧙');
    };
  }, [active, message, emoji]);
}
