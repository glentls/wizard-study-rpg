/** "24:59" or "1:05:00". */
export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "45 min", "1 h", "1 h 30 min". */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

/** "12.5 h" style total for dashboards. */
export function hours(minutes: number): string {
  const h = minutes / 60;
  return h >= 10 ? `${Math.round(h)} h` : `${Math.round(h * 10) / 10} h`;
}

/** Compact span for anything from seconds to days: "8 s", "4 min", "3 h 20 min", "2 d 5 h". */
export function span(ms: number): string {
  if (!Number.isFinite(ms)) return 'forever';
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60 * 24) return duration(m);
  const d = Math.floor(m / (60 * 24));
  const h = Math.round((m - d * 60 * 24) / 60);
  return h ? `${d} d ${h} h` : `${d} d`;
}
