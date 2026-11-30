/** Tiny synthesized chimes, so the game needs no audio files. */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(ac: AudioContext, freq: number, start: number, length: number, gain = 0.12, type: OscillatorType = 'sine', glideTo?: number) {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, start + length);
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(g).connect(ac.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

/** Played when a study session starts: the hourglass turning over, then a soft bell. */
export function playStart() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  tone(ac, 220, t, 0.5, 0.07, 'triangle', 440); // the whoosh of the flip
  [392, 587.33].forEach((f, i) => tone(ac, f, t + 0.55 + i * 0.16, 1.1, 0.1));
}

/** Played when a session is ended early with the hold button: a falling, muted pair. */
export function playEndEarly() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  [440, 329.63].forEach((f, i) => tone(ac, f, t + i * 0.2, 0.6, 0.09, 'triangle'));
}

/** Rising tick while the end button is held. `p` is 0..1 hold progress. */
export function playHoldTick(p: number) {
  const ac = audio();
  if (!ac) return;
  tone(ac, 300 + p * 500, ac.currentTime, 0.08, 0.03, 'square');
}

/** Played when a study session finishes. */
export function playComplete() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ac, f, t + i * 0.12, 0.9));
}

/** Played when a break ends. */
export function playBreakOver() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  [783.99, 659.25].forEach((f, i) => tone(ac, f, t + i * 0.18, 0.7));
}

/** Soft click for investing XP. */
export function playInvest(levelUp: boolean) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  if (levelUp) [659.25, 987.77, 1318.5].forEach((f, i) => tone(ac, f, t + i * 0.08, 0.5, 0.1));
  else tone(ac, 880, t, 0.15, 0.06);
}

/** Unlocks audio on the first user gesture (browsers block it before that). */
export function primeAudio() {
  audio();
}

/** A light coin clink when the wizard clears a floor. */
export function playCoin() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  [1318.5, 1760].forEach((f, i) => tone(ac, f, t + i * 0.06, 0.18, 0.04, 'triangle'));
}
