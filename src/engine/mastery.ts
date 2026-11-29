// Adaptive mastery engine.
//
// Every response a child gives is recorded against one or more skills. A skill
// is only "mastered" when the child answers it correctly on their own (first
// try, no hints, not a likely guess) at 80% or more of recent tries, with
// enough independent correct answers spread across at least two sessions.
// Points never unlock anything here: only evidence of understanding does.
//
// Scheduling is a Leitner style spaced repetition: each independent correct
// answer moves the skill up a box (longer gap before review), and a miss
// moves it down two boxes so it comes back soon.

export type SkillStatus = 'not_introduced' | 'introduced' | 'developing' | 'practising' | 'mastered' | 'needs_revision';

export interface Attempt {
  t: number;              // timestamp (ms)
  session: string;        // session id, so we can require spread across sessions
  correct: boolean;       // was the final answer right (after any retries)
  attempts: number;       // tries used, 1 = right first time
  hints: number;          // hint steps shown
  ms: number;             // time to first response
  chose?: string;         // what the child picked when wrong, for confusion tracking
  likelyGuess?: boolean;  // set by the engine
  independent?: boolean;  // set by the engine
}

export interface SkillRecord {
  id: string;
  history: Attempt[];
  total: number;
  independentCorrect: number;
  assistedCorrect: number;
  independentSessions: string[];
  box: number;
  due: number;
  lastSeen: number;
  everMastered: boolean;
  masteredAt?: number;
  confusions: Record<string, number>;
  mistakes: Record<string, number>;
  status: SkillStatus;
}

export interface MasteryRules { threshold: number; minIndependent: number; minSessions: number; window: number }
export const DEFAULT_RULES: MasteryRules = { threshold: 0.8, minIndependent: 4, minSessions: 2, window: 10 };

const DAY = 24 * 60 * 60 * 1000;
// Review gaps per box, in days. Box 0 means "again in this session".
export const BOX_INTERVALS = [0, 0.5, 1, 3, 7, 14, 30];
// Answers faster than this on a multi-option question are treated as possible
// guesses: they still count as correct for the child, but not as evidence.
export const GUESS_MS = 700;
const HISTORY_CAP = 40;

export function newRecord(id: string, now = Date.now()): SkillRecord {
  return {
    id, history: [], total: 0, independentCorrect: 0, assistedCorrect: 0, independentSessions: [],
    box: 0, due: now, lastSeen: 0, everMastered: false, confusions: {}, mistakes: {}, status: 'not_introduced'
  };
}

export function isIndependent(a: Attempt): boolean {
  return a.correct && a.attempts === 1 && a.hints === 0 && !a.likelyGuess;
}

/** Share of the recent window answered right first time, on their own. */
export function recentAccuracy(r: SkillRecord, window = DEFAULT_RULES.window): number {
  const recent = r.history.slice(-window);
  if (recent.length === 0) return 0;
  return recent.filter(isIndependent).length / recent.length;
}

/** Share of the recent window that was eventually right, with or without help. */
export function assistedAccuracy(r: SkillRecord, window = DEFAULT_RULES.window): number {
  const recent = r.history.slice(-window);
  if (recent.length === 0) return 0;
  return recent.filter((a) => a.correct).length / recent.length;
}

export function classify(r: SkillRecord, rules: MasteryRules = DEFAULT_RULES, _now = Date.now()): SkillStatus {
  if (r.total === 0) return 'not_introduced';
  const acc = recentAccuracy(r, rules.window);
  const meetsMastery =
    acc >= rules.threshold &&
    r.history.slice(-rules.window).length >= Math.min(rules.minIndependent, rules.window) &&
    r.independentCorrect >= rules.minIndependent &&
    r.independentSessions.length >= rules.minSessions;
  if (r.everMastered) {
    const last5 = recentAccuracy(r, 5);
    const lastTwoMissed = r.history.slice(-2).every((a) => !isIndependent(a)) && r.history.length >= 2;
    if (last5 < 0.6 || lastTwoMissed) return 'needs_revision';
    if (meetsMastery || acc >= rules.threshold - 0.1) return 'mastered';
    return 'needs_revision';
  }
  if (meetsMastery) return 'mastered';
  if (r.total < 3) return 'introduced';
  if (acc >= 0.5) return 'practising';
  return 'developing';
}

export function recordAttempt(prev: SkillRecord, input: Attempt, opts: { options?: number; rules?: MasteryRules } = {}): SkillRecord {
  const rules = opts.rules ?? DEFAULT_RULES;
  const r: SkillRecord = {
    ...prev,
    history: prev.history.slice(),
    independentSessions: prev.independentSessions.slice(),
    confusions: { ...prev.confusions },
    mistakes: { ...prev.mistakes }
  };
  const a: Attempt = { ...input };
  // A very fast answer on a question with several options might be a lucky
  // tap. Two-option questions are always treated with suspicion when quick.
  const options = opts.options ?? 3;
  a.likelyGuess = a.correct && a.attempts === 1 && options >= 2 && a.ms < GUESS_MS;
  a.independent = isIndependent(a);

  r.history.push(a);
  if (r.history.length > HISTORY_CAP) r.history.splice(0, r.history.length - HISTORY_CAP);
  r.total += 1;
  r.lastSeen = a.t;
  if (a.independent) {
    r.independentCorrect += 1;
    if (!r.independentSessions.includes(a.session)) r.independentSessions.push(a.session);
    if (r.independentSessions.length > 12) r.independentSessions.shift();
  } else if (a.correct) {
    r.assistedCorrect += 1;
  }
  if (a.chose && (!a.correct || a.attempts > 1)) {
    r.confusions[a.chose] = (r.confusions[a.chose] ?? 0) + 1;
  }
  if (!a.correct || a.attempts > 1) {
    const key = a.chose ?? 'unknown';
    r.mistakes[key] = (r.mistakes[key] ?? 0) + 1;
  }

  // Spaced repetition box.
  if (a.independent) r.box = Math.min(r.box + 1, BOX_INTERVALS.length - 1);
  else if (!a.correct || a.hints >= 2) r.box = Math.max(0, r.box - 2);
  else r.box = Math.max(0, r.box - 1);
  r.due = a.t + BOX_INTERVALS[r.box] * DAY;

  r.status = classify(r, rules, a.t);
  if (r.status === 'mastered' && !r.everMastered) {
    r.everMastered = true;
    r.masteredAt = a.t;
  }
  return r;
}

/** Skills a child is ready to use as a foundation for new learning. */
export function isSecure(status: SkillStatus | undefined): boolean {
  return status === 'practising' || status === 'mastered' || status === 'needs_revision';
}

export function topConfusions(r: SkillRecord, n = 2): string[] {
  return Object.entries(r.confusions).sort((a, b) => b[1] - a[1]).filter(([, c]) => c >= 2).slice(0, n).map(([k]) => k);
}

export function isDue(r: SkillRecord, now = Date.now()) {
  return r.total > 0 && r.due <= now;
}

export const STATUS_LABEL: Record<SkillStatus, string> = {
  not_introduced: 'Not started',
  introduced: 'Introduced',
  developing: 'Developing',
  practising: 'Practising',
  mastered: 'Mastered',
  needs_revision: 'Needs revision'
};
