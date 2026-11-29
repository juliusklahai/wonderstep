import { describe, expect, it } from 'vitest';
import { LESSONS, WORLDS, lessonById } from '../src/content';
import { buildSession, confusionLessons, lessonState, nextNewLesson, worldUnlocked, type Records } from '../src/engine/curriculum';
import { newRecord, recordAttempt, type SkillRecord } from '../src/engine/mastery';
import { makeRng } from '../src/engine/rng';

const DAY = 86400000;
function practise(records: Records, id: string, n: number, correct = true, sessions = 2, t0 = Date.now() - 10 * DAY): Records {
  let r: SkillRecord = records[id] ?? newRecord(id);
  for (let s = 0; s < sessions; s++) for (let i = 0; i < n; i++) r = recordAttempt(r, { t: t0 + s * DAY, session: `s${s}`, correct, attempts: correct ? 1 : 3, hints: 0, ms: 2500 }, { options: 3 });
  return { ...records, [id]: r };
}

describe('curriculum and daily sessions', () => {
  it('starts a brand new child at the beginning with only open worlds', () => {
    expect(nextNewLesson({}, 'literacy')?.id).toBe('alpha-s-meet');
    expect(nextNewLesson({}, 'maths')?.id).toBe('num-1-meet');
    const open = WORLDS.filter((w) => worldUnlocked(w, {})).map((w) => w.id);
    expect(open).toEqual(['alphabet', 'numbers']);
  });

  it('unlocks worlds through skills, never through points', () => {
    const vowels = WORLDS.find((w) => w.id === 'vowels')!;
    expect(worldUnlocked(vowels, {})).toBe(false);
    let r: Records = {};
    for (const l of ['a', 'e', 'i']) r = practise(r, `letter.upper.${l}`, 3);
    expect(worldUnlocked(vowels, r)).toBe(true);
  });

  it('keeps lessons locked until prerequisites have independent evidence', () => {
    const l = lessonById.get('phon-blend')!;
    expect(lessonState(l, {})).toBe('locked');
    let r: Records = {};
    for (const p of [...l.prerequisites, 'letter.sound.s', 'letter.sound.a']) r = practise(r, p, 3);
    expect(lessonState(l, r)).toBe('new');
  });

  it('builds a balanced session that fits the chosen minutes', () => {
    let r: Records = {};
    for (const p of ['letter.upper.s', 'letter.lower.s', 'letter.sound.s', 'count.5', 'letter.upper.a']) r = practise(r, p, 4);
    r = practise(r, 'letter.lower.a', 3, false, 1);
    for (const m of [5, 10, 15, 20] as const) {
      const plan = buildSession({ records: r, minutes: m, rng: makeRng(m), now: Date.now() });
      const total = plan.items.reduce((a, i) => a + i.questions, 0);
      expect(total).toBeLessThanOrEqual(Math.round(m * 3.6) + 6);
      expect(plan.items.length).toBeGreaterThan(1);
      const segs = plan.items.map((i) => i.segment);
      expect(segs).toContain('new');
      expect(segs).toContain('warmup');
      for (const i of plan.items) expect(lessonById.has(i.lessonId)).toBe(true);
    }
  });

  it('adds targeted practice when a child keeps confusing b and d', () => {
    let r: SkillRecord = newRecord('letter.lower.b');
    for (let i = 0; i < 4; i++) r = recordAttempt(r, { t: Date.now(), session: 'x', correct: false, attempts: 3, hints: 1, ms: 3000, chose: 'd' }, { options: 4 });
    const records = { 'letter.lower.b': r };
    expect(confusionLessons(records).map((c) => c.lessonId)).toContain('alpha-confuse-b-d');
    const plan = buildSession({ records, minutes: 10, rng: makeRng(1) });
    expect(plan.items.some((i) => i.lessonId === 'alpha-confuse-b-d' && i.segment === 'practice')).toBe(true);
  });

  it('puts due reviews into the session (spaced repetition)', () => {
    const r = practise({}, 'count.5', 3, true, 2, Date.now() - 40 * DAY);
    const plan = buildSession({ records: r, minutes: 10, rng: makeRng(2) });
    expect(plan.items.some((i) => i.segment === 'revision' || i.segment === 'warmup')).toBe(true);
  });

  it('includes lessons a parent assigned', () => {
    const plan = buildSession({ records: {}, minutes: 10, rng: makeRng(3), assigned: ['count-fruit-5'] });
    expect(plan.items.some((i) => i.lessonId === 'count-fruit-5' && i.segment === 'assigned')).toBe(true);
  });

  it('every lesson is reachable: its prerequisites are targets of earlier lessons or open skills', () => {
    const taught = new Set(LESSONS.flatMap((l) => l.targetSkills));
    for (const l of LESSONS) for (const p of l.prerequisites) expect(taught.has(p) || /^(letter|number)\./.test(p), `${l.id} needs ${p}`).toBe(true);
  });
});
