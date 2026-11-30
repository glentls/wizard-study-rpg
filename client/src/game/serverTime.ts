/**
 * A clock the player can't change: the `Date` header of a request to wherever the game is hosted.
 *
 * There is no game backend yet, but every web server stamps its responses with its own time, so a
 * tiny HEAD request is enough to check that a session really lasted as long as the device claims.
 * It resolves to null when offline (or on hosts that hide the header), and the game then falls
 * back to the on-device clock guard.
 */
export async function fetchServerNow(timeoutMs = 4000): Promise<number | null> {
  if (typeof fetch === 'undefined' || typeof location === 'undefined') return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), timeoutMs);
  try {
    const sentAt = Date.now();
    const res = await fetch(`${location.origin}/?clock=${sentAt}`, { method: 'HEAD', cache: 'no-store', signal: controller?.signal });
    const header = res.headers.get('date');
    const serverDate = header ? Date.parse(header) : NaN;
    if (!Number.isFinite(serverDate)) return null;
    // A CDN may serve a cached copy; its Age header says how old that Date stamp is.
    const age = Number(res.headers.get('age')) || 0;
    // The header has whole-second precision and was stamped somewhere mid-flight.
    const halfTrip = (Date.now() - sentAt) / 2;
    return serverDate + age * 1000 + 500 + halfTrip;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
