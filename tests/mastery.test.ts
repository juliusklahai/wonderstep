import { describe, expect, it } from 'vitest';
import { GUESS_MS, classify, newRecord, recentAccuracy, recordAttempt, topConfusions, type SkillRecord } from '../src/engine/mastery';
import { makeRng } from '../src/engine/rng';

const DAY = 86400000;
function answer(r: SkillRecord, o: { correct: boolean; attempts?: number; hints?: number; ms?: number; session?: string; t?: number; chose?: string }, options = 3) {
  return recordAttempt(r, { t: o.t ?? Date.now(), session: o.session ?? 's1', correct: o.correct, attempts: o.attempts ?? 1, hints: o.hints ?? 0, ms: o.ms ?? 2500, chose: o.chose }, { options });
}

describe('mastery engine', () => {
  it('starts as not introduced and moves to introduced', () => {
    let r = newRecord('letter.lower.b');
    expect(classify(r)).toBe('not_introduced');
    r = answer(r, { correct: true });
    expect(r.status).toBe('introduced');
  });

  it('does not master a skill inside a single session, however many right answers', () => {
    let r = newRecord('x');
    for (let i = 0; i < 12; i++) r = answer(r, { correct: true, session: 'only' });
    expect(r.status).not.toBe('mastered');
    expect(r.status).toBe('practising');
  });

  it('masters at 80%+ independent accuracy across two sessions', () => {
    let r = newRecord('x');
    const t = Date.now();
    for (let i = 0; i < 3; i++) r = answer(r, { correct: true, session: 'a', t });
    r = answer(r, { correct: false, attempts: 3, session: 'a', t });
    for (let i = 0; i < 4; i++) r = answer(r, { correct: true, session: 'b', t: t + DAY });
    expect(recentAccuracy(r)).toBeGreaterThanOrEqual(0.8);
    expect(r.status).toBe('mastered');
    expect(r.everMastered).toBe(true);
  });

  it('counts hinted or second-try answers as assisted, not independent', () => {
    let r = newRecord('x');
    r = answer(r, { correct: true, hints: 1 });
    r = answer(r, { correct: true, attempts: 2 });
    expect(r.independentCorrect).toBe(0);
    expect(r.assistedCorrect).toBe(2);
    let m = newRecord('y');
    for (let s = 0; s < 4; s++) for (let i = 0; i < 4; i++) m = answer(m, { correct: true, hints: 1, session: `s${s}` });
    expect(m.status).not.toBe('mastered');
  });

  it('treats very fast taps as possible guesses that do not prove mastery', () => {
    let r = newRecord('x');
    for (let s = 0; s < 3; s++) for (let i = 0; i < 5; i++) r = answer(r, { correct: true, ms: GUESS_MS - 200, session: `s${s}` });
    expect(r.independentCorrect).toBe(0);
    expect(r.status).not.toBe('mastered');
  });

  it('cannot be passed by random guessing over many sessions', () => {
    // A child tapping randomly on 3-option questions, at a normal pace, with
    // retries until right. Mastery must never be reached.
    const rng = makeRng(42);
    let r = newRecord('letter.lower.d');
    for (let s = 0; s < 30; s++) {
      for (let i = 0; i < 6; i++) {
        let attempts = 1;
        while (rng.int(1, 3) !== 1 && attempts < 4) attempts++;
        r = answer(r, { correct: attempts < 4, attempts, session: `s${s}`, t: Date.now() + s * DAY, ms: 1500 + rng.int(0, 2000) });
      }
      expect(r.status).not.toBe('mastered');
    }
  });

  it('flags needs revision when a mastered skill slips', () => {
    let r = newRecord('x');
    const t = Date.now();
    for (let s = 0; s < 3; s++) for (let i = 0; i < 3; i++) r = answer(r, { correct: true, session: `s${s}`, t: t + s * DAY });
    expect(r.status).toBe('mastered');
    r = answer(r, { correct: false, attempts: 4, session: 'late', t: t + 20 * DAY });
    r = answer(r, { correct: false, attempts: 4, session: 'late', t: t + 20 * DAY });
    expect(r.status).toBe('needs_revision');
  });

  it('schedules reviews further apart after independent success and sooner after misses', () => {
    let r = newRecord('x');
    const t = Date.now();
    r = answer(r, { correct: true, t });
    const gap1 = r.due - t;
    r = answer(r, { correct: true, t });
    const gap2 = r.due - t;
    expect(gap2).toBeGreaterThan(gap1);
    r = answer(r, { correct: false, attempts: 4, t });
    expect(r.due - t).toBeLessThan(gap2);
  });

  it('tracks confusions such as b chosen for d', () => {
    let r = newRecord('letter.lower.d');
    r = answer(r, { correct: false, attempts: 2, chose: 'b' });
    r = answer(r, { correct: true, attempts: 2, chose: 'b' });
    expect(r.confusions.b).toBe(2);
    expect(topConfusions(r)).toEqual(['b']);
  });
});
