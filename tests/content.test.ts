import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LESSONS, LETTERS, PHONEMES, SCENES, SKILLS, STORIES, WORDS, WORLDS, skillById } from '../src/content';
import { hasArt } from '../src/art/objects';
import { BACKGROUND_KEYS } from '../src/art/backgrounds';
import { GAME_TYPES } from '../src/engine/generators';

describe('content library', () => {
  it('covers all 26 letters with a keyword that exists as a word with art', () => {
    expect(LETTERS).toHaveLength(26);
    for (const l of LETTERS) {
      expect(WORDS.some((w) => w.id === l.keyword), l.keyword).toBe(true);
      expect(hasArt(l.keyword), l.keyword).toBe(true);
    }
  });

  it('has art for every word and scene object, and a background for every scene', () => {
    for (const w of WORDS) expect(hasArt(w.art), w.art).toBe(true);
    for (const s of SCENES) {
      expect(BACKGROUND_KEYS).toContain(s.background);
      for (const o of s.objects) {
        expect(WORDS.some((w) => w.id === o.word), `${s.id}:${o.word}`).toBe(true);
        expect(hasArt(o.art)).toBe(true);
      }
      for (const c of s.containers) expect(hasArt(c.art)).toBe(true);
      // touch boundaries must sit on the stage
      for (const sl of s.slots) { expect(sl.x).toBeGreaterThan(0); expect(sl.x).toBeLessThan(1); expect(sl.y).toBeGreaterThan(0); expect(sl.y).toBeLessThan(1); }
    }
    expect(SCENES).toHaveLength(14);
  });

  it('spells every word consistently with its graphemes and syllables', () => {
    for (const w of WORDS) {
      expect(w.graphemes.join('')).toBe(w.word);
      expect(w.syllables.join('')).toBe(w.word);
      for (const p of w.phonemes) expect(PHONEMES.some((x) => x.id === p), `${w.word}:${p}`).toBe(true);
    }
  });

  it('uses the right syllable counts for the spec examples', () => {
    const count = (id: string) => WORDS.find((w) => w.id === id)!.syllables.length;
    expect(count('cat')).toBe(1);
    expect(count('apple')).toBe(2);
    expect(count('banana')).toBe(3);
    expect(count('watermelon')).toBe(4);
  });

  it('marks CVC words as decodable with one phoneme per letter', () => {
    for (const w of WORDS.filter((x) => x.pattern === 'cvc' && x.decodable)) {
      expect(w.phonemes).toHaveLength(3);
      expect('aeiou').toContain(w.phonemes[1]);
    }
  });

  it('ships a phoneme clip for every phoneme', () => {
    for (const p of PHONEMES) expect(existsSync(join(__dirname, '..', 'public', p.audio)), p.audio).toBe(true);
  });

  it('gives stop sounds a keyword cue instead of an added vowel', () => {
    for (const p of PHONEMES.filter((x) => ['b', 'd', 'g', 'p', 't', 'k'].includes(x.id))) {
      expect(p.say).not.toMatch(/uh\b/);
      expect(p.say).toContain('as in');
    }
  });

  it('defines every lesson completely and with a known game type', () => {
    const ids = new Set<string>();
    for (const l of LESSONS) {
      expect(ids.has(l.id), l.id).toBe(false);
      ids.add(l.id);
      expect(l.objective.length).toBeGreaterThan(5);
      expect(GAME_TYPES).toContain(l.gameType);
      expect(WORLDS.some((w) => w.id === l.world)).toBe(true);
      for (const s of [...l.targetSkills, ...l.prerequisites]) expect(skillById.has(s), `${l.id}: ${s}`).toBe(true);
      expect(l.hints.length).toBeGreaterThan(0);
      expect(l.mastery.threshold).toBe(0.8);
      expect(l.accessibility.narration).toBe(true);
    }
  });

  it('has 25+ distinct game types', () => {
    expect(new Set(LESSONS.map((l) => l.gameType)).size).toBeGreaterThanOrEqual(25);
  });

  it('has skill prerequisites that exist and no self references', () => {
    for (const s of SKILLS) for (const p of s.prereqs) { expect(skillById.has(p), `${s.id} -> ${p}`).toBe(true); expect(p).not.toBe(s.id); }
  });

  it('has stories whose questions have their answer among the options', () => {
    for (const s of STORIES) {
      for (const q of s.questions) expect(q.options).toContain(q.answer);
      for (const p of s.pages) for (const a of p.art) expect(hasArt(a), a).toBe(true);
    }
  });
});

describe('art', () => {
  it('produces well-formed SVG with no repeated attributes on any element', async () => {
    const { ART_KEYS, artSvg } = await import('../src/art/objects');
    for (const k of ART_KEYS) {
      for (const tag of artSvg(k).match(/<[a-zA-Z]+[^>]*>/g) ?? []) {
        const names = [...tag.matchAll(/\s([a-zA-Z:-]+)="/g)].map((m) => m[1]);
        expect(new Set(names).size, `${k}: ${tag.slice(0, 60)}`).toBe(names.length);
      }
    }
  });
});
