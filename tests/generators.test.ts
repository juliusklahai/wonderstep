import { describe, expect, it } from 'vitest';
import { LESSONS, WORDS, sceneById } from '../src/content';
import { generate } from '../src/engine/generators';
import { makeRng } from '../src/engine/rng';
import { buildAssessment, shouldSkip } from '../src/engine/assessment';
import type { ChoiceData, Question, SceneData } from '../src/engine/types';

const ctx = (seed: number) => ({ rng: makeRng(seed), records: {} });

function checkChoice(q: Question, d: ChoiceData) {
  expect(d.options.map((o) => o.id), q.prompt).toContain(d.answer);
  expect(new Set(d.options.map((o) => o.id)).size, `duplicate options: ${q.prompt}`).toBe(d.options.length);
}

describe('question generators', () => {
  for (const lesson of LESSONS) {
    it(`builds valid questions for ${lesson.id}`, () => {
      for (let seed = 1; seed <= 15; seed++) {
        const qs = generate(lesson, ctx(seed));
        expect(qs.length, lesson.id).toBeGreaterThan(0);
        for (const q of qs) {
          expect(q.prompt.length).toBeGreaterThan(3);
          const d = q.data;
          if (d.kind === 'choice') checkChoice(q, d);
          if (d.kind === 'intro') checkChoice(q, d.follow);
          if (d.kind === 'speak') checkChoice(q, d.fallback);
          if (d.kind === 'scene') {
            const scene = sceneById.get(d.sceneId)!;
            expect(scene).toBeTruthy();
            const uids = new Set(d.objects.map((o) => o.uid));
            const t = d.task;
            if (t.type === 'tap' || t.type === 'tapAll') { expect(t.targets.length).toBeGreaterThan(0); t.targets.forEach((u) => expect(uids.has(u)).toBe(true)); }
            if (t.type === 'tapCount') expect(t.candidates.length).toBeGreaterThanOrEqual(t.count);
            if (t.type === 'dragInto') expect(t.candidates.length).toBeGreaterThanOrEqual(t.count);
            if (t.type === 'dragOut') expect(d.objects.filter((o) => o.inContainer === t.container).length).toBeGreaterThan(t.count - 1);
            if (t.type === 'share') expect(t.total % 2).toBe(0);
          }
          if (d.kind === 'arcade') expect(d.items.filter((i) => i.correct).length).toBeGreaterThanOrEqual(d.needed);
          if (d.kind === 'arrange') for (const id of d.answer) expect(d.tiles.some((t) => t.id === id)).toBe(true);
        }
      }
    });
  }

  it('makes tap tasks unambiguous: only the target matches the instruction', () => {
    const lesson = LESSONS.find((l) => l.id === 'alpha-b-hunt')!;
    for (let seed = 1; seed < 30; seed++) {
      const [q] = generate(lesson, ctx(seed), 1);
      if (q.data.kind !== 'scene') continue;
      const d = q.data as SceneData;
      const matching = d.objects.filter((o) => o.word.startsWith('b'));
      expect(matching.map((m) => m.uid).sort()).toEqual((d.task as any).targets.slice().sort());
    }
  });

  it('gets the maths right in addition, subtraction, sharing and word problems', () => {
    for (const id of ['math-add-basket', 'math-add-10', 'math-sub', 'math-sub-10', 'math-share', 'math-story', 'math-mult', 'math-bonds']) {
      const lesson = LESSONS.find((l) => l.id === id)!;
      for (let seed = 1; seed < 25; seed++) {
        const qs = generate(lesson, ctx(seed), 4);
        for (let i = 0; i < qs.length; i++) {
          const q = qs[i];
          const d = q.data;
          if (d.kind !== 'choice') continue;
          const ans = Number(d.answer);
          const prev = qs[i - 1]?.data;
          if (id.startsWith('math-add') && prev?.kind === 'scene' && prev.task.type === 'dragInto') {
            const start = prev.objects.filter((o) => o.inContainer === 'basket').length;
            expect(ans).toBe(start + prev.task.count);
          }
          if (id.startsWith('math-sub') && prev?.kind === 'scene' && prev.task.type === 'dragOut') {
            const start = prev.objects.filter((o) => o.inContainer === 'basket').length;
            expect(ans).toBe(start - prev.task.count);
          }
          if (id === 'math-share' && prev?.kind === 'scene' && prev.task.type === 'share') expect(ans * 2).toBe(prev.task.total);
          if (id === 'math-mult') { const g = d.show!.find((v) => v.type === 'groups') as any; expect(ans).toBe(g.groups * g.each); }
          if (id === 'math-bonds') { const f = d.show!.find((v) => v.type === 'frame') as any; expect(ans + f.filled).toBe(10); }
          if (id === 'math-story') {
            const nums: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
            const found = [...q.prompt.matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g)].map((m) => nums[m[1]]);
            const [a, b] = found;
            expect(ans).toBe(q.prompt.includes('more') ? a + b : a - b);
          }
        }
      }
    }
  });

  it('uses the confusable letter as a distractor in b/d practice', () => {
    const lesson = LESSONS.find((l) => l.id === 'alpha-confuse-b-d')!;
    const qs = generate(lesson, ctx(3), 10);
    for (const q of qs) {
      const d = q.data as ChoiceData;
      const ids = d.options.map((o) => o.id);
      expect(ids).toContain('b');
      expect(ids).toContain('d');
    }
  });

  it('includes 12 and 21 together in the tricky number fishing game', () => {
    const lesson = LESSONS.find((l) => l.id === 'num-fishing-20')!;
    const qs = generate(lesson, ctx(5), 10);
    for (const q of qs) {
      if (q.data.kind !== 'arcade') continue;
      const target = q.data.items.find((i) => i.correct)!.label;
      if (target === '12') expect(q.data.items.some((i) => i.label === '21')).toBe(true);
      if (target === '21') expect(q.data.items.some((i) => i.label === '12')).toBe(true);
    }
  });

  it('fades spelling hints as the child improves', () => {
    const lesson = LESSONS.find((l) => l.id === 'spell-cvc')!;
    const [early] = generate(lesson, ctx(1), 1);
    expect((early.data as any).showGhost).toBe(true);
    const later = generate(lesson, { rng: makeRng(1), records: { 'spell.cvc': { status: 'practising' } as any } }, 1)[0];
    expect((later.data as any).showGhost).toBe(false);
  });

  it('builds a playful assessment across every listed area', () => {
    const probes = buildAssessment(makeRng(7), 6);
    const areas = new Set(probes.map((p) => p.area));
    for (const a of ['upper', 'lower', 'similar', 'vowel', 'sound', 'begin', 'end', 'blend', 'objects', 'spell', 'numbers', 'count', 'compare', 'operations']) expect(areas.has(a as any), a).toBe(true);
    for (const p of probes) if (p.data.kind === 'choice') expect(p.data.options.map((o) => o.id)).toContain(p.data.answer);
    expect(shouldSkip('upper', [{ area: 'upper', correct: false }, { area: 'upper', correct: false }])).toBe(true);
    expect(shouldSkip('upper', [{ area: 'upper', correct: false }, { area: 'upper', correct: true }])).toBe(false);
  });

  it('never repeats the same word set order, so positions cannot be memorised', () => {
    const lesson = LESSONS.find((l) => l.id === 'word-tap')!;
    const a = generate(lesson, ctx(1), 1)[0].data as SceneData;
    const b = generate(lesson, ctx(2), 1)[0].data as SceneData;
    expect(JSON.stringify(a.objects.map((o) => [o.word, o.slot]))).not.toBe(JSON.stringify(b.objects.map((o) => [o.word, o.slot])));
    expect(WORDS.length).toBeGreaterThanOrEqual(100);
  });
});
