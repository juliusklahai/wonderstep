// Audio: narration (speech synthesis), phoneme clips, sound effects and
// gentle background music, all generated or stored locally so they work
// offline. Recorded narration can replace any of it later without code
// changes: drop files into public/audio and list them in content.
import { phonemeById } from '../content';

const BASE = import.meta.env.BASE_URL ?? './';
interface AudioPrefs { rate: number; voiceOn: boolean; sfx: number; music: number }
const prefs: AudioPrefs = { rate: 0.9, voiceOn: true, sfx: 0.7, music: 0.25 };
export function setAudioPrefs(p: Partial<AudioPrefs>) {
  Object.assign(prefs, p);
  if (musicGain) musicGain.gain.value = prefs.music * 0.12;
}

// ------------------------------------------------------------ Web Audio
let ctx: AudioContext | null = null;
export function audioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const C = window.AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.3) {
  const c = audioCtx();
  if (!c || prefs.sfx <= 0) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0, c.currentTime + start);
  g.gain.linearRampToValueAtTime(vol * prefs.sfx, c.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

export const sfx = {
  tap: () => tone(660, 0, 0.08, 'triangle', 0.2),
  pop: () => { tone(900, 0, 0.06, 'square', 0.12); tone(1400, 0.03, 0.08, 'sine', 0.15); },
  correct: () => { tone(523, 0, 0.15, 'triangle'); tone(659, 0.1, 0.15, 'triangle'); tone(784, 0.2, 0.25, 'triangle'); },
  // A soft, low "hmm" rather than a buzzer: mistakes are part of learning.
  tryAgain: () => { tone(392, 0, 0.18, 'sine', 0.18); tone(349, 0.14, 0.22, 'sine', 0.14); },
  drop: () => tone(440, 0, 0.1, 'triangle', 0.2),
  whoosh: () => { tone(300, 0, 0.2, 'sawtooth', 0.04); tone(600, 0.05, 0.2, 'sine', 0.06); },
  clap: () => { tone(180, 0, 0.08, 'square', 0.15); tone(120, 0.01, 0.12, 'triangle', 0.2); },
  fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.25, 'triangle', 0.25)),
  count: (i: number) => tone(440 + i * 40, 0, 0.12, 'sine', 0.2)
};

// ------------------------------------------------------------ music
let musicGain: GainNode | null = null;
let musicTimer: number | null = null;
const SCALE = [261.6, 293.7, 329.6, 392, 440, 523.3]; // pentatonic, calm
export function startMusic() {
  const c = audioCtx();
  if (!c || musicTimer !== null) return;
  musicGain = c.createGain();
  musicGain.gain.value = prefs.music * 0.12;
  musicGain.connect(c.destination);
  let step = 0;
  const play = () => {
    if (!musicGain || prefs.music <= 0) return;
    const f = SCALE[[0, 2, 4, 3, 1, 2, 5, 4][step % 8]];
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = f / (step % 16 < 8 ? 1 : 2);
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(1, c.currentTime + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.9);
    o.connect(g).connect(musicGain);
    o.start();
    o.stop(c.currentTime + 1);
    step++;
  };
  musicTimer = window.setInterval(play, 700);
}
export function stopMusic() {
  if (musicTimer !== null) clearInterval(musicTimer);
  musicTimer = null;
  musicGain?.disconnect();
  musicGain = null;
}

// ------------------------------------------------------------ speech
let voice: SpeechSynthesisVoice | null = null;
function pickVoice() {
  if (typeof speechSynthesis === 'undefined') return null;
  const vs = speechSynthesis.getVoices();
  // Prefer clear British or African English voices, then any English voice.
  const pref = ['en-NG', 'en-GH', 'en-ZA', 'en-KE', 'en-GB', 'en-AU', 'en-US', 'en'];
  for (const p of pref) {
    const v = vs.find((x) => x.lang.replace('_', '-').startsWith(p) && /female|samantha|serena|karen|moira|tessa|google uk english female|libby|sonia/i.test(x.name))
      ?? vs.find((x) => x.lang.replace('_', '-').startsWith(p));
    if (v) return v;
  }
  return vs[0] ?? null;
}
if (typeof speechSynthesis !== 'undefined') {
  speechSynthesis.onvoiceschanged = () => { voice = pickVoice(); };
}

let speakToken = 0;
export function stopSpeaking() {
  speakToken++;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  currentClip?.pause();
}

/** Speak text. Resolves when finished (or quickly if speech is unavailable). */
export function say(text: string, opts: { rate?: number; interrupt?: boolean } = {}): Promise<void> {
  if (!prefs.voiceOn || typeof speechSynthesis === 'undefined' || !text) return Promise.resolve();
  if (opts.interrupt !== false) stopSpeaking();
  const token = speakToken;
  voice ??= pickVoice();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? 'en-GB';
    u.rate = (opts.rate ?? 1) * prefs.rate;
    u.pitch = 1.1;
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    u.onend = finish;
    u.onerror = finish;
    // Safety: some browsers never fire onend.
    setTimeout(finish, 1200 + text.length * 90 / u.rate);
    if (token === speakToken) speechSynthesis.speak(u);
    else finish();
  });
}

// ------------------------------------------------------------ phonemes
let currentClip: HTMLAudioElement | null = null;
const clipCache = new Map<string, HTMLAudioElement>();
function clip(id: string): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  const ph = phonemeById.get(id);
  if (!ph) return null;
  if (!clipCache.has(id)) {
    const a = new Audio(`${BASE}${ph.audio}`);
    a.preload = 'auto';
    clipCache.set(id, a);
  }
  return clipCache.get(id)!;
}

/**
 * Play a single phoneme from its clip. Falls back to the text-to-speech
 * approximation from content/phonemes.json when the clip cannot play.
 */
export async function playPhoneme(id: string): Promise<void> {
  const a = clip(id);
  if (a) {
    try {
      currentClip?.pause();
      currentClip = a;
      a.currentTime = 0;
      a.volume = Math.min(1, 0.4 + prefs.sfx);
      await a.play();
      await new Promise<void>((res) => { a.onended = () => res(); setTimeout(res, 1500); });
      return;
    } catch { /* fall through */ }
  }
  const ph = phonemeById.get(id);
  if (ph) await say(ph.say, { interrupt: false, rate: 0.8 });
}

/** Sound out a word: each phoneme separately, then blended. */
export async function soundOut(phonemes: string[], wordText?: string, onStep?: (i: number) => void) {
  for (let i = 0; i < phonemes.length; i++) {
    onStep?.(i);
    await playPhoneme(phonemes[i]);
    await new Promise((r) => setTimeout(r, 220));
  }
  onStep?.(-1);
  if (wordText) await say(wordText, { interrupt: false });
}

export function unlockAudio() {
  audioCtx();
  // iOS needs a user gesture before speech; a silent utterance unlocks it.
  if (typeof speechSynthesis !== 'undefined' && !voice) { voice = pickVoice(); }
}
