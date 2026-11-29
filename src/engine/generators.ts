// Question generators: one per game type. Each turns a data-driven lesson
// into concrete, randomised questions using the shared content library.
import {
  LESSONS, LETTERS, SCENES, SIGHT_WORDS, STORIES, WORDS, beginSound, letterByLower, plural, sceneById, storyById, word
} from '../content';
import type { Lesson, SceneDef, Word } from '../content';
import type { Rng } from './rng';
import { recentAccuracy, type SkillRecord } from './mastery';
import type { ChoiceData, Option, PlacedObject, Question, QuestionData, Visual } from './types';

export interface GenContext {
  rng: Rng;
  records: Record<string, SkillRecord>;
  /** true when this lesson runs as a mastery check (hints held back) */
  check?: boolean;
}
type Gen = (lesson: Lesson, ctx: GenContext, n: number) => Question[];

export const FONTS = ['"Trebuchet MS", sans-serif', 'Georgia, serif', '"Courier New", monospace', 'Verdana, sans-serif', '"Comic Sans MS", "Chalkboard SE", cursive'];
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
export const numberWord = (n: number) => NUMBER_WORDS[n] ?? String(n);
const COUNTABLE = ['mango', 'banana', 'orange', 'apple', 'egg', 'fish', 'shell', 'coconut', 'lemon', 'tomato', 'star', 'ball', 'flower', 'nut', 'cup'];

let uidCounter = 0;
const uid = (p: string) => `${p}-${++uidCounter}`;
const status = (ctx: GenContext, id: string) => ctx.records[id]?.status ?? 'not_introduced';
const acc = (ctx: GenContext, id: string) => (ctx.records[id] ? recentAccuracy(ctx.records[id]) : 0);

/** Weighted pick that favours items the child is weakest on or has not seen. */
const recentPicks: string[] = [];
function pickWeak<T>(ctx: GenContext, items: T[], skillOf: (t: T) => string): T {
  // avoid the last few picks so a lesson does not repeat the same item
  const fresh = items.filter((t) => !recentPicks.includes(skillOf(t)));
  const out = pickWeighted(ctx, fresh.length ? fresh : items, skillOf);
  recentPicks.push(skillOf(out));
  if (recentPicks.length > 4) recentPicks.shift();
  return out;
}
function pickWeighted<T>(ctx: GenContext, items: T[], skillOf: (t: T) => string): T {
  const weighted = items.map((t) => {
    const r = ctx.records[skillOf(t)];
    let w = 1;
    if (!r) w = 1.2;
    else if (r.status === 'needs_revision' || r.status === 'developing') w = 3;
    else if (r.status === 'practising' || r.status === 'introduced') w = 2;
    else if (r.status === 'mastered') w = 0.6;
    return { t, w };
  });
  const sum = weighted.reduce((s, x) => s + x.w, 0);
  let roll = ctx.rng.next() * sum;
  for (const x of weighted) { roll -= x.w; if (roll <= 0) return x.t; }
  return weighted[weighted.length - 1].t;
}

function introducedLetters(ctx: GenContext): string[] {
  const seen = LETTERS.map((l) => l.lower).filter((l) => status(ctx, `letter.upper.${l}`) !== 'not_introduced' || status(ctx, `letter.lower.${l}`) !== 'not_introduced');
  return seen.length >= 4 ? seen : ['s', 'a', 'm', 't', 'i', 'p'];
}

/** Distractor letters: known confusables, the child's own past confusions, then random. */
function letterDistractors(ctx: GenContext, l: string, n: number, pool?: string[]): string[] {
  const out = new Set<string>();
  const rec = ctx.records[`letter.lower.${l}`];
  if (rec) Object.entries(rec.confusions).sort((a, b) => b[1] - a[1]).forEach(([k]) => k.length === 1 && k !== l && out.add(k.toLowerCase()));
  if (pool) pool.filter((x) => x !== l).forEach((x) => out.add(x));
  letterByLower.get(l)?.confusables.forEach((c) => out.add(c));
  const all = ctx.rng.shuffle(LETTERS.map((x) => x.lower));
  for (const x of all) { if (out.size >= n + 2) break; if (x !== l) out.add(x); }
  return ctx.rng.shuffle([...out].slice(0, Math.max(n, 2))).slice(0, n);
}

const artOpt = (w: string): Option => ({ id: w, visual: { type: 'art', value: w, label: w }, speak: w });
const letterVis = (v: string, font?: string): Visual => ({ type: 'letter', value: v, font });

function choice(options: Option[], answer: string, show?: Visual[], layout?: 'row' | 'grid'): ChoiceData {
  return { kind: 'choice', options, answer, show, layout };
}

function q(lesson: Lesson, ctx: GenContext, partial: Omit<Question, 'id' | 'lessonId' | 'gameType' | 'optionCount'> & { optionCount?: number }, again?: () => Question): Question {
  const data = partial.data as QuestionData;
  const optionCount = partial.optionCount ?? (data.kind === 'choice' ? data.options.length : 3);
  return { id: uid(lesson.id), lessonId: lesson.id, gameType: lesson.gameType, optionCount, check: ctx.check, ...partial, similar: again };
}

const repeat = (n: number, f: (i: number) => Question | null) => {
  const out: Question[] = [];
  for (let i = 0; i < n * 3 && out.length < n; i++) { const x = f(out.length); if (x) out.push(x); }
  return out;
};

// ------------------------------------------------------------------ scenes
function scenesWith(pred: (w: Word) => boolean, min = 1): SceneDef[] {
  return SCENES.filter((s) => s.objects.filter((o) => pred(word(o.word))).length >= min);
}

/** Place objects across shuffled scene slots. */
function place(ctx: GenContext, scene: SceneDef, words: string[]): PlacedObject[] {
  const slots = ctx.rng.shuffle(scene.slots.map((_, i) => i));
  return words.slice(0, slots.length).map((w, i) => ({ uid: uid(w), art: w, word: w, slot: slots[i] }));
}

function sceneDistractors(ctx: GenContext, scene: SceneDef, exclude: (w: Word) => boolean, n: number): string[] {
  return ctx.rng.sample(scene.objects.map((o) => o.word).filter((w) => !exclude(word(w))), n);
}

// ------------------------------------------------------------------ helpers for words
const cvcWords = WORDS.filter((w) => w.pattern === 'cvc' && w.decodable);
const startsWithLetter = (w: Word, l: string) => w.word[0] === l && beginSound(w) === (letterByLower.get(l)?.sound ?? l);

function spellingOf(w: Word, mode: 'letters' | 'sounds') {
  return mode === 'sounds' ? w.graphemes : w.word.split('');
}

// ------------------------------------------------------------------ generators
const G: Record<string, Gen> = {
  'letter-intro': (lesson, ctx) => {
    const l: string = lesson.params.letter;
    const L = l.toUpperCase();
    const info = letterByLower.get(l)!;
    const dist = letterDistractors(ctx, l, 2);
    const keywordWord = word(info.keyword);
    const otherPics = ctx.rng.sample(WORDS.filter((w) => !w.word.includes(l) && w.level <= 2), 2).map((w) => w.id);
    const soundPrompt = keywordWord.word[0] === l ? `Which one begins with the sound of ${L}?` : `Which one has the sound of ${L} at the end?`;
    return [
      q(lesson, ctx, {
        skillIds: [`letter.upper.${l}`],
        prompt: `This is ${L}. Touch the big ${L}.`,
        soundHint: { phonemes: [info.sound] },
        data: { kind: 'intro', letter: l, follow: choice(ctx.rng.shuffle([L, ...dist.map((d) => d.toUpperCase())]).map((x) => ({ id: x, visual: letterVis(x) })), L) }
      }),
      q(lesson, ctx, {
        skillIds: [`letter.lower.${l}`],
        prompt: `Now touch the little ${l}.`,
        soundHint: { phonemes: [info.sound] },
        data: choice(ctx.rng.shuffle([l, ...dist]).map((x) => ({ id: x, visual: letterVis(x) })), l)
      }),
      q(lesson, ctx, {
        skillIds: [`letter.sound.${l}`],
        prompt: soundPrompt,
        soundHint: { phonemes: [info.sound], say: keywordWord.word },
        data: choice(ctx.rng.shuffle([keywordWord.id, ...otherPics]).map(artOpt), keywordWord.id)
      })
    ];
  },

  'letter-find': (lesson, ctx, n) => {
    const pool: string[] | undefined = lesson.params.pool;
    const letters = pool ?? introducedLetters(ctx);
    const gen = (): Question => {
      const l = pickWeak(ctx, letters, (x) => `letter.lower.${x}`);
      const upper = !pool && ctx.rng.next() < 0.35;
      const target = upper ? l.toUpperCase() : l;
      const dist = letterDistractors(ctx, l, pool ? 3 : 3, pool).map((d) => (upper ? d.toUpperCase() : d));
      const fonts = lesson.params.fonts || ctx.rng.next() < 0.5;
      // repeat the target in a second font in confusion drills, so children look at shape, not a single picture
      const opts = ctx.rng.shuffle([target, ...dist]).map((x, i) => ({ id: x + (i > 9 ? i : ''), visual: letterVis(x, fonts ? ctx.rng.pick(FONTS) : undefined) }));
      const skills = [upper ? `letter.upper.${l}` : `letter.lower.${l}`];
      if (pool && lesson.targetSkills[0]) skills.push(lesson.targetSkills[0]);
      return q(lesson, ctx, {
        skillIds: skills,
        prompt: upper ? `Touch the big letter ${l.toUpperCase()}.` : `Touch the letter ${l}.`,
        cue: target,
        soundHint: { phonemes: [letterByLower.get(l)!.sound], say: letterByLower.get(l)!.keyword },
        data: choice(opts, target, undefined, 'grid')
      }, () => gen());
    };
    return repeat(n, gen);
  },

  'balloon-pop': (lesson, ctx, n) => repeat(n, () => {
    if (lesson.params.vowels) {
      const vowels = ctx.rng.sample(['a', 'e', 'i', 'o', 'u'], 3);
      const cons = ctx.rng.sample('bcdfghjklmnprstvwz'.split(''), 5);
      return q(lesson, ctx, {
        skillIds: ['vowel.identify'], prompt: 'Pop all the vowel balloons. A, e, i, o, u.', cue: 'a e i o u',
        data: { kind: 'arcade', mode: 'balloons', needed: vowels.length, items: ctx.rng.shuffle([...vowels.map((v) => ({ uid: uid('b'), label: v, correct: true })), ...cons.map((c) => ({ uid: uid('b'), label: c, correct: false }))]) },
        optionCount: 8
      });
    }
    const l: string = lesson.params.letter;
    const mix = lesson.params.mixCase;
    const targets = mix ? [l, l.toUpperCase(), l] : [l, l, l];
    const dist = letterDistractors(ctx, l, 5);
    return q(lesson, ctx, {
      skillIds: [`letter.lower.${l}`, ...(mix ? [`letter.upper.${l}`] : [])],
      prompt: mix ? `Pop every balloon with ${l.toUpperCase()}, big or small.` : `Pop every balloon with the letter ${l}.`,
      cue: mix ? `${l.toUpperCase()} ${l}` : l,
      soundHint: { phonemes: [letterByLower.get(l)!.sound] },
      data: { kind: 'arcade', mode: 'balloons', needed: targets.length, items: ctx.rng.shuffle([...targets.map((t) => ({ uid: uid('b'), label: t, correct: true, font: ctx.rng.pick(FONTS) })), ...dist.map((d) => ({ uid: uid('b'), label: mix && ctx.rng.next() < 0.5 ? d.toUpperCase() : d, correct: false, font: ctx.rng.pick(FONTS) }))]) },
      optionCount: 8
    });
  }),

  tracing: (lesson, ctx, n) => repeat(n, (i) => q(lesson, ctx, {
    skillIds: lesson.targetSkills,
    prompt: i === 0 ? lesson.audio : `Once more. Trace ${lesson.params.glyph} on your own.`,
    data: { kind: 'trace', glyph: lesson.params.glyph },
    optionCount: 1
  })),

  'treasure-hunt': (lesson, ctx, n) => {
    const gen = (): Question | null => {
      if (lesson.params.syllables) {
        const beats = ctx.rng.int(1, 4);
        const scenes = scenesWith((w) => w.syllables.length === beats);
        const scene = ctx.rng.pick(scenes);
        const target = ctx.rng.pick(scene.objects.map((o) => word(o.word)).filter((w) => w.syllables.length === beats));
        const others = sceneDistractors(ctx, scene, (w) => w.syllables.length === beats, 5);
        const objs = place(ctx, scene, ctx.rng.shuffle([target.id, ...others]));
        return q(lesson, ctx, {
          skillIds: ['syllable.count', `word.${target.id}`],
          prompt: `Find the thing whose name has ${numberWord(beats)} ${beats === 1 ? 'beat' : 'beats'}.`, cue: '👏'.repeat(beats),
          soundHint: { say: target.syllables.join(', ') },
          data: { kind: 'scene', sceneId: scene.id, objects: objs, task: { type: 'tap', targets: objs.filter((o) => o.word === target.id).map((o) => o.uid) } },
          optionCount: objs.length
        }, () => gen()!);
      }
      const l: string = lesson.params.letter;
      const scenes = scenesWith((w) => startsWithLetter(w, l));
      const scene = scenes.length ? ctx.rng.pick(scenes) : null;
      if (!scene) {
        // Fallback for rare letters (like x, which mostly ends words): a picture choice.
        const begins = WORDS.filter((w) => startsWithLetter(w, l));
        const ends = WORDS.filter((w) => w.word.endsWith(l));
        const atEnd = begins.length === 0;
        const target = ctx.rng.pick(atEnd ? (ends.length ? ends : [word(letterByLower.get(l)!.keyword)]) : begins);
        const others = ctx.rng.sample(WORDS.filter((w) => !w.word.includes(l) && w.level <= 3), 3).map((w) => w.id);
        return q(lesson, ctx, {
          skillIds: [`letter.sound.${l}`], prompt: atEnd ? `Find something that ends with ${l.toUpperCase()}.` : `Find something that begins with ${l.toUpperCase()}.`, cue: l.toUpperCase(),
          soundHint: { phonemes: [letterByLower.get(l)!.sound] },
          data: choice(ctx.rng.shuffle([target.id, ...others]).map(artOpt), target.id)
        }, () => gen()!);
      }
      const target = ctx.rng.pick(scene.objects.map((o) => word(o.word)).filter((w) => startsWithLetter(w, l)));
      const others = sceneDistractors(ctx, scene, (w) => w.word[0] === l, 5);
      const objs = place(ctx, scene, ctx.rng.shuffle([target.id, ...others]));
      return q(lesson, ctx, {
        skillIds: [`letter.sound.${l}`, `word.${target.id}`],
        prompt: `Find something that begins with ${l.toUpperCase()}.`, cue: l.toUpperCase(),
        soundHint: { phonemes: [letterByLower.get(l)!.sound] },
        data: { kind: 'scene', sceneId: scene.id, objects: objs, task: { type: 'tap', targets: objs.filter((o) => o.word === target.id).map((o) => o.uid) } },
        optionCount: objs.length
      }, () => gen()!);
    };
    return repeat(n, gen);
  },

  'sound-detective': (lesson, ctx, n) => {
    const position: 'begin' | 'end' | 'middle' | 'any' = lesson.params.position;
    const has = (w: Word, s: string) => {
      const p = w.phonemes;
      if (position === 'begin') return p[0] === s;
      if (position === 'end') return p[p.length - 1] === s;
      if (position === 'middle') return p.slice(1, -1).includes(s);
      return p.includes(s);
    };
    const gen = (): Question | null => {
      let sounds: string[] = lesson.params.soundSet ?? (lesson.params.sound ? [lesson.params.sound] : ['s', 'm', 't', 'p', 'b', 'k', 'd', 'f', 'g', 'n']);
      sounds = sounds.filter((s) => scenesWith((w) => has(w, s), 2).length > 0);
      if (!sounds.length) return null;
      const s = ctx.rng.pick(sounds);
      const scene = ctx.rng.pick(scenesWith((w) => has(w, s), 2));
      const matches = ctx.rng.sample(scene.objects.map((o) => o.word).filter((w) => has(word(w), s)), 3);
      const others = sceneDistractors(ctx, scene, (w) => w.phonemes.includes(s), 7 - matches.length);
      const objs = place(ctx, scene, ctx.rng.shuffle([...matches, ...others]));
      const where = position === 'begin' ? 'begins with' : position === 'end' ? 'ends with' : 'has';
      const skill = lesson.targetSkills[0];
      return q(lesson, ctx, {
        skillIds: [skill, ...matches.map((m) => `word.${m}`)],
        prompt: `Listen. Tap everything that ${where} this sound.`,
        cue: s,
        soundHint: { phonemes: [s] },
        data: { kind: 'scene', sceneId: scene.id, objects: objs, task: { type: 'tapAll', targets: objs.filter((o) => matches.includes(o.word)).map((o) => o.uid) } },
        optionCount: objs.length
      }, () => gen()!);
    };
    return repeat(n, gen);
  },

  'case-match': (lesson, ctx, n) => repeat(n, () => {
    const ls = ctx.rng.sample(introducedLetters(ctx), 4);
    return q(lesson, ctx, {
      skillIds: ['alphabet.case-match', ...ls.map((l) => `letter.lower.${l}`)],
      prompt: 'Match each big letter with its small letter.',
      data: { kind: 'pairs', memory: false, pairs: ls.map((l) => ({ key: l, a: letterVis(l.toUpperCase()), b: letterVis(l) })) },
      optionCount: 4
    });
  }),

  'vowel-rescue': (lesson, ctx, n) => {
    const gen = (): Question => {
      const w = ctx.rng.pick(cvcWords);
      const v = w.word[1];
      const opts = ctx.rng.shuffle([v, ...ctx.rng.sample('aeiou'.replace(v, '').split(''), 2)]);
      return q(lesson, ctx, {
        skillIds: ['vowel.missing', `vowel.short.${v}`, `word.${w.id}`],
        prompt: `This is a ${w.word}. Which vowel is missing?`,
        display: 'Which vowel is missing?',
        soundHint: { phonemes: [v], say: w.word },
        data: choice(opts.map((o) => ({ id: o, visual: letterVis(o), speak: undefined })), v, [{ type: 'art', value: w.id }, { type: 'text', value: `${w.word[0]} _ ${w.word[2]}`, big: true }])
      }, gen);
    };
    return repeat(n, gen);
  },

  'word-blocks': (lesson, ctx, n) => {
    const gen = (): Question => {
      const w = pickWeak(ctx, cvcWords, (x) => `word.${x.id}`);
      const others = ctx.rng.sample(cvcWords.filter((x) => x.id !== w.id && (x.word[0] === w.word[0] || x.word[2] === w.word[2] || x.word[1] === w.word[1])), 2);
      while (others.length < 2) others.push(ctx.rng.pick(cvcWords.filter((x) => x.id !== w.id && !others.includes(x))));
      return q(lesson, ctx, {
        skillIds: ['phonics.blend.cvc', `word.${w.id}`],
        prompt: 'Listen to the sounds and blend them. Which picture is it?',
        soundHint: { phonemes: w.phonemes },
        data: choice(ctx.rng.shuffle([w, ...others]).map((x) => artOpt(x.id)), w.id, [{ type: 'text', value: w.graphemes.join('  ·  '), big: true }])
      }, gen);
    };
    return repeat(n, gen);
  },

  'spelling-puzzle': (lesson, ctx, n) => {
    const mode: 'letters' | 'sounds' = lesson.params.mode === 'sounds' ? 'sounds' : 'letters';
    const pool = lesson.params.pattern === 'cvc' ? cvcWords : WORDS.filter((w) => w.word.length >= (lesson.params.minLen ?? 4) && w.word.length <= 6);
    const skill = lesson.targetSkills[0];
    const gen = (): Question => {
      const w = pickWeak(ctx, pool, (x) => `word.${x.id}`);
      const parts = spellingOf(w, mode);
      const extra = letterDistractors(ctx, parts[0][0], 2).filter((x) => !parts.includes(x));
      const soundOf = (i: number, p: string) => (mode === 'sounds' && i < parts.length && w.graphemes.length === w.phonemes.length ? w.phonemes[i] : letterByLower.get(p[0])?.sound ?? p);
      const tiles = ctx.rng.shuffle([...parts, ...extra].map((p, i) => ({ id: `${i}:${p}`, label: p, speak: soundOf(i, p) })));
      const answer = parts.map((p) => tiles.find((t) => t.label === p && !(t as any).used && ((t as any).used = true))!.id);
      tiles.forEach((t) => delete (t as any).used);
      // Hints fade with mastery: faint ghost letters until the child is practising.
      const st = status(ctx, skill);
      const ghost = st === 'not_introduced' || st === 'introduced' || st === 'developing';
      return q(lesson, ctx, {
        skillIds: [skill, `word.${w.id}`],
        prompt: mode === 'sounds' ? `Build ${w.word}, one sound at a time.` : `Spell ${w.word}.`,
        display: mode === 'sounds' ? 'Build the word, one sound at a time.' : 'Spell the word.',
        soundHint: { phonemes: w.phonemes, say: w.word },
        data: { kind: 'arrange', style: mode === 'sounds' ? 'sounds' : 'letters', tiles, answer, picture: w.id, showGhost: ghost },
        optionCount: tiles.length
      }, gen);
    };
    return repeat(n, gen);
  },

  'syllable-clap': (lesson, ctx, n) => {
    const gen = (): Question => {
      const beats = ctx.rng.int(1, lesson.params.max ?? 4);
      const w = ctx.rng.pick(WORDS.filter((x) => x.syllables.length === beats));
      return q(lesson, ctx, {
        skillIds: ['syllable.count', `word.${w.id}`],
        prompt: `Say ${w.word}. Clap the drum for every beat.`,
        soundHint: { say: w.syllables.join('... ') },
        data: { kind: 'clap', word: w.id, syllables: w.syllables },
        optionCount: 4
      }, gen);
    };
    return repeat(n, gen);
  },

  'syllable-train': (lesson, ctx, n) => {
    const gen = (): Question => {
      const w = ctx.rng.pick(WORDS.filter((x) => x.syllables.length >= 2));
      const tiles = w.syllables.map((s, i) => ({ id: `${i}:${s}`, label: s, speak: s }));
      return q(lesson, ctx, {
        skillIds: ['syllable.build', `word.${w.id}`],
        prompt: `Make the word ${w.word}. Put the train cars in order.`,
        display: 'Put the train cars in order to make the word.',
        soundHint: { say: w.syllables.join('... ') },
        data: { kind: 'arrange', style: 'train', tiles: ctx.rng.shuffle(tiles), answer: tiles.map((t) => t.id), picture: w.id },
        optionCount: tiles.length
      }, gen);
    };
    return repeat(n, gen);
  },

  'object-hunt': (lesson, ctx, n) => {
    const gen = (): Question => {
      const scene = lesson.params.scene && ctx.rng.next() < 0.5 ? sceneById.get(lesson.params.scene)! : ctx.rng.pick(SCENES);
      const target = pickWeak(ctx, scene.objects.map((o) => word(o.word)), (w) => `word.${w.id}`);
      const others = sceneDistractors(ctx, scene, (w) => w.id === target.id, 6);
      const objs = place(ctx, scene, ctx.rng.shuffle([target.id, ...others]));
      return q(lesson, ctx, {
        skillIds: ['word.vocab', `word.${target.id}`],
        prompt: `Touch the ${target.word}.`,
        soundHint: { say: target.word },
        data: { kind: 'scene', sceneId: scene.id, objects: objs, task: { type: 'tap', targets: objs.filter((o) => o.word === target.id).map((o) => o.uid) } },
        optionCount: objs.length
      }, gen);
    };
    return repeat(n, gen);
  },

  'shape-discovery': (lesson, ctx, n) => {
    const shapes = ['circle', 'square', 'triangle', 'star'];
    const gen = (): Question => {
      const scene = sceneById.get(ctx.rng.pick(['classroom', 'space']))!;
      const target = ctx.rng.pick(shapes);
      const others = sceneDistractors(ctx, scene, (w) => w.id === target, 6);
      const objs = place(ctx, scene, ctx.rng.shuffle([target, ...others]));
      return q(lesson, ctx, {
        skillIds: ['math.shapes'],
        prompt: `Touch the ${target}.`,
        soundHint: { say: target === 'triangle' ? 'A triangle has three sides' : target === 'square' ? 'A square has four sides the same' : target === 'circle' ? 'A circle is round' : 'A star has five points' },
        data: { kind: 'scene', sceneId: scene.id, objects: objs, task: { type: 'tap', targets: objs.filter((o) => o.word === target).map((o) => o.uid) } },
        optionCount: objs.length
      }, gen);
    };
    return repeat(n, gen);
  },

  'word-read': (lesson, ctx, n) => {
    const pool = lesson.params.pattern === 'cvc' ? cvcWords : WORDS.filter((w) => w.word.length >= (lesson.params.minLen ?? 4) && w.word.length <= 7);
    const gen = (): Question => {
      const w = pickWeak(ctx, pool, (x) => `word.${x.id}`);
      const others = ctx.rng.sample(pool.filter((x) => x.id !== w.id), 2);
      return q(lesson, ctx, {
        skillIds: [lesson.targetSkills[0], `word.${w.id}`],
        prompt: 'Read the word. Then touch its picture.',
        soundHint: { phonemes: w.decodable ? w.phonemes : undefined, say: w.decodable ? undefined : w.syllables.join(' ') },
        data: choice(ctx.rng.shuffle([w, ...others]).map((x) => ({ id: x.id, visual: { type: 'art', value: x.id } })), w.id, [{ type: 'text', value: w.word, big: true }])
      }, gen);
    };
    return repeat(n, gen);
  },

  'memory-cards': (lesson, ctx, n) => repeat(n, () => {
    const ws = ctx.rng.sample(cvcWords, 4);
    return q(lesson, ctx, {
      skillIds: ['word.cvc', ...ws.map((w) => `word.${w.id}`)],
      prompt: 'Turn over two cards. Find a picture and its word.',
      data: { kind: 'pairs', memory: true, pairs: ws.map((w) => ({ key: w.id, a: { type: 'art', value: w.id }, b: { type: 'text', value: w.word } })) },
      optionCount: 8
    });
  }),

  'sight-words': (lesson, ctx, n) => {
    const gen = (): Question => {
      const w = ctx.rng.pick(SIGHT_WORDS);
      const others = ctx.rng.sample(SIGHT_WORDS.filter((x) => x !== w && x.toLowerCase() !== w.toLowerCase()), 3);
      return q(lesson, ctx, {
        skillIds: ['word.sight'],
        prompt: `Touch the word "${w}".`,
        soundHint: { say: w },
        data: choice(ctx.rng.shuffle([w, ...others]).map((x) => ({ id: x, visual: { type: 'text', value: x } })), w, undefined, 'grid')
      }, gen);
    };
    return repeat(n, gen);
  },

  'missing-letter': (lesson, ctx, n) => {
    const gen = (): Question => {
      const w = ctx.rng.pick(WORDS.filter((x) => x.word.length >= 3 && x.word.length <= 5 && x.decodable));
      const first = ctx.rng.next() < 0.6;
      const idx = first ? 0 : w.word.length - 1;
      const letter = w.word[idx];
      const shown = w.word.split('').map((c, i) => (i === idx ? '_' : c)).join(' ');
      const opts = ctx.rng.shuffle([letter, ...letterDistractors(ctx, letter, 2)]);
      return q(lesson, ctx, {
        skillIds: ['spell.missing', `word.${w.id}`],
        prompt: `This is a ${w.word}. Which letter is missing?`,
        display: 'Which letter is missing?',
        soundHint: { phonemes: [first ? w.phonemes[0] : w.phonemes[w.phonemes.length - 1]], say: w.word },
        data: choice(opts.map((o) => ({ id: o, visual: letterVis(o) })), letter, [{ type: 'art', value: w.id }, { type: 'text', value: shown, big: true }])
      }, gen);
    };
    return repeat(n, gen);
  },

  'spell-fix': (lesson, ctx, n) => {
    const gen = (): Question => {
      const w = ctx.rng.pick(WORDS.filter((x) => x.word.length >= 3 && x.word.length <= 6));
      const wrong = new Set<string>();
      for (let t = 0; t < 20 && wrong.size < 2; t++) {
        const chars = w.word.split('');
        const i = ctx.rng.int(0, chars.length - 1);
        if (ctx.rng.next() < 0.5 && i < chars.length - 1) [chars[i], chars[i + 1]] = [chars[i + 1], chars[i]];
        else chars[i] = letterDistractors(ctx, chars[i], 1)[0] ?? 'x';
        const s = chars.join('');
        if (s !== w.word) wrong.add(s);
      }
      return q(lesson, ctx, {
        skillIds: ['spell.correct', `word.${w.id}`],
        prompt: `This is a ${w.word}. Which one is spelled the right way?`,
        display: 'Which one is spelled the right way?',
        soundHint: { phonemes: w.decodable ? w.phonemes : undefined, say: w.word },
        data: choice(ctx.rng.shuffle([w.word, ...wrong]).map((x) => ({ id: x, visual: { type: 'text', value: x } })), w.word, [{ type: 'art', value: w.id }])
      }, gen);
    };
    return repeat(n, gen);
  },

  pronunciation: (lesson, ctx, n) => repeat(n, () => {
    const w = pickWeak(ctx, WORDS.filter((x) => x.level <= 3), (x) => `word.${x.id}`);
    const others = ctx.rng.sample(WORDS.filter((x) => x.id !== w.id && x.category !== w.category), 2);
    return q(lesson, ctx, {
      skillIds: ['word.vocab', `word.${w.id}`],
      prompt: `This is a ${w.word}. Can you say ${w.word}?`,
      soundHint: { say: w.syllables.join('... ') },
      data: { kind: 'speak', word: w.id, fallback: choice(ctx.rng.shuffle([w, ...others]).map((x) => artOpt(x.id)), w.id) },
      optionCount: 3
    });
  }),

  story: (lesson, ctx) => {
    const story = storyById.get(lesson.params.story)!;
    const out: Question[] = [q(lesson, ctx, { skillIds: [], prompt: story.title, data: { kind: 'story', storyId: story.id }, optionCount: 1 })];
    for (const sq of story.questions) {
      out.push(q(lesson, ctx, {
        skillIds: ['read.comprehension'],
        prompt: sq.q,
        soundHint: { say: sq.q },
        data: choice(ctx.rng.shuffle(sq.options).map((o) => {
          const w = WORDS.find((x) => x.id === o);
          return w ? { id: o, visual: { type: 'art', value: o, label: o }, speak: o } : { id: o, visual: { type: 'text', value: o }, speak: o };
        }), sq.answer, [{ type: 'text', value: sq.q }])
      }));
    }
    return out;
  },

  'sentence-builder': (lesson, ctx, n) => {
    const sentences = STORIES.flatMap((s) => s.pages.map((p) => p.text)).filter((t) => t.split(' ').length <= 6 && !t.includes('"'));
    const gen = (): Question => {
      const sentence = ctx.rng.pick(sentences);
      const parts = sentence.split(' ');
      const tiles = parts.map((p, i) => ({ id: `${i}:${p}`, label: p, speak: p.replace(/[.,!?]/g, '') }));
      return q(lesson, ctx, {
        skillIds: ['read.build', 'read.sentence'],
        prompt: `Listen. ${sentence} Now build the sentence.`,
        display: 'Listen, then build the sentence.',
        soundHint: { say: sentence },
        data: { kind: 'arrange', style: 'words', tiles: ctx.rng.shuffle(tiles), answer: tiles.map((t) => t.id) },
        optionCount: tiles.length
      }, gen);
    };
    return repeat(n, gen);
  },

  'story-sequence': (lesson, ctx, n) => repeat(n, () => {
    const story = ctx.rng.pick(STORIES);
    const tiles = story.sequence.map((pi) => ({ id: `p${pi}`, label: story.pages[pi].text, speak: story.pages[pi].text, art: story.pages[pi].art[0] }));
    return q(lesson, ctx, {
      skillIds: ['read.sequence'],
      prompt: `${story.title}. What happened first, next and last?`,
      data: { kind: 'arrange', style: 'pictures', tiles: ctx.rng.shuffle(tiles), answer: tiles.map((t) => t.id) },
      optionCount: 3
    });
  }),

  'number-intro': (lesson, ctx) => {
    const k: number = lesson.params.n;
    const nums = ctx.rng.shuffle([k, ...ctx.rng.sample([...Array(11).keys()].filter((x) => x !== k), 2)]);
    const art = ctx.rng.pick(COUNTABLE);
    const counts = ctx.rng.shuffle([k, ...ctx.rng.sample([...Array(11).keys()].filter((x) => x !== k && x > 0), 2)]);
    return [
      q(lesson, ctx, {
        skillIds: [`number.recog.${k}`], prompt: `This is ${numberWord(k)}. Touch the number ${numberWord(k)}.`,
        soundHint: { say: numberWord(k) },
        data: { kind: 'intro', number: k, follow: choice(nums.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(k)) }
      }),
      q(lesson, ctx, {
        skillIds: [`number.recog.${k}`, k <= 5 ? 'count.5' : 'count.10'], prompt: `Which group has ${numberWord(k)}?`,
        soundHint: { say: `Count them. ${numberWord(k)}` },
        data: choice(counts.map((c) => ({ id: String(c), visual: { type: 'dots', value: c, art } })), String(k), [{ type: 'number', value: k }])
      })
    ];
  },

  'number-find': (lesson, ctx, n) => {
    const pool: number[] = lesson.params.pool;
    const gen = (): Question => {
      const k = ctx.rng.pick(pool);
      const opts = ctx.rng.shuffle([k, ...pool.filter((x) => x !== k), ...ctx.rng.sample([1, 2, 3, 4, 5, 7, 8].filter((x) => !pool.includes(x)), 2)]);
      return q(lesson, ctx, {
        skillIds: [`number.recog.${k}`, ...lesson.targetSkills],
        prompt: `Touch the number ${numberWord(k)}.`,
        soundHint: { say: k === 6 ? 'Six has its round part at the bottom' : k === 9 ? 'Nine has its round part at the top' : numberWord(k) },
        data: choice(opts.map((x, i) => ({ id: `${x}${i ? '' : ''}`, visual: { type: 'number', value: x, font: ctx.rng.pick(FONTS) } })), String(k), [{ type: 'dots', value: k, art: 'star' }], 'grid')
      }, gen);
    };
    return repeat(n, gen);
  },

  'number-fishing': (lesson, ctx, n) => {
    const max: number = lesson.params.max ?? 10;
    const focus: number[] | undefined = lesson.params.focus;
    const gen = (): Question => {
      const candidates = [...Array(Math.min(max, 20) + 1).keys()];
      const k = focus ? ctx.rng.pick(focus.filter((x) => x <= max)) : pickWeak(ctx, candidates, (x) => `number.recog.${x}`);
      const tricky = new Set<number>();
      if (k >= 10) { const rev = Number(String(k).split('').reverse().join('')); if (rev !== k && rev <= 99) tricky.add(rev); }
      if (k === 6) tricky.add(9); if (k === 9) tricky.add(6);
      while (tricky.size < 5) { const x = ctx.rng.int(0, max); if (x !== k) tricky.add(x); }
      const items = ctx.rng.shuffle([{ uid: uid('f'), label: String(k), correct: true }, { uid: uid('f'), label: String(k), correct: true }, ...[...tricky].map((x) => ({ uid: uid('f'), label: String(x), correct: false }))]);
      const skills = [`number.recog.${Math.min(k, 20)}`];
      if (lesson.targetSkills[0]) skills.push(lesson.targetSkills[0]);
      return q(lesson, ctx, {
        skillIds: skills,
        prompt: `Catch the fish with the number ${numberWord(k)}. There are two.`,
        cue: String(k),
        soundHint: { say: k >= 10 ? `${numberWord(k)}. ${Math.floor(k / 10)} ten and ${k % 10} ones` : numberWord(k) },
        data: { kind: 'arcade', mode: 'fish', needed: 2, items },
        optionCount: items.length
      }, gen);
    };
    return repeat(n, gen);
  },

  'fruit-counting': (lesson, ctx, n) => {
    const max: number = lesson.params.max ?? 5;
    const gen = (): Question => {
      const scene = sceneById.get(lesson.params.scene ?? 'market')!;
      const fruit = ctx.rng.pick(['mango', 'banana', 'orange', 'egg', 'fish', 'coconut', 'lemon', 'tomato'].filter((f) => scene.objects.some((o) => o.word === f)));
      const k = ctx.rng.int(1, Math.min(max, scene.slots.length - 2));
      const others = sceneDistractors(ctx, scene, (w) => w.id === fruit, Math.min(3, scene.slots.length - k));
      const objs = place(ctx, scene, ctx.rng.shuffle([...Array(k).fill(fruit), ...others]));
      return q(lesson, ctx, {
        skillIds: [lesson.targetSkills[0], `number.recog.${k}`],
        prompt: `Touch each ${fruit} to count it. How many ${plural(fruit, 2)} are there?`,
        soundHint: { say: `Count with me` },
        data: { kind: 'scene', sceneId: scene.id, objects: objs, task: { type: 'tapAll', targets: objs.filter((o) => o.word === fruit).map((o) => o.uid) } },
        optionCount: objs.length
      }, gen);
    };
    // Each counting scene is followed by a number question about it.
    const out: Question[] = [];
    for (const s of repeat(Math.ceil(n / 2), gen)) {
      out.push(s);
      const d = s.data as any;
      const fruit = d.objects.find((o: PlacedObject) => d.task.targets.includes(o.uid)).word;
      const k = d.task.targets.length;
      const opts = ctx.rng.shuffle([k, ...ctx.rng.sample([...Array(max + 2).keys()].filter((x) => x !== k && x > 0), 2)]);
      out.push(q(lesson, ctx, {
        skillIds: [lesson.targetSkills[0], `number.recog.${k}`],
        prompt: `How many ${plural(fruit, 2)} did you count?`,
        soundHint: { say: `Count again` },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(k), [{ type: 'dots', value: k, art: fruit }])
      }));
    }
    return out.slice(0, Math.max(n, 2));
  },

  'object-count-hunt': (lesson, ctx, n) => {
    const max: number = lesson.params.max ?? 5;
    const gen = (): Question => {
      const scene = ctx.rng.pick(['market', 'farm', 'beach', 'kitchen', 'supermarket'].map((s) => sceneById.get(s)!));
      const thing = ctx.rng.pick(scene.objects.map((o) => o.word).filter((w) => COUNTABLE.includes(w) || ['hen', 'goat', 'duck', 'crab'].includes(w)));
      const k = ctx.rng.int(1, Math.min(max, 6));
      const extra = ctx.rng.int(1, 2);
      const others = sceneDistractors(ctx, scene, (w) => w.id === thing, Math.min(4, scene.slots.length - k - extra));
      const objs = place(ctx, scene, ctx.rng.shuffle([...Array(k + extra).fill(thing), ...others]));
      return q(lesson, ctx, {
        skillIds: [k <= 5 ? 'count.5' : 'count.10', `number.recog.${k}`],
        prompt: `Find ${numberWord(k)} ${plural(thing, k)}.`, cue: String(k),
        soundHint: { say: `Count as you touch. ${numberWord(k)}` },
        data: { kind: 'scene', sceneId: scene.id, objects: objs, task: { type: 'tapCount', candidates: objs.filter((o) => o.word === thing).map((o) => o.uid), count: k } },
        optionCount: objs.length
      }, gen);
    };
    return repeat(n, gen);
  },

  'number-train': (lesson, ctx, n) => {
    const steps: number[] = lesson.params.steps ?? [1];
    const max: number = lesson.params.max ?? 20;
    const gen = (): Question => {
      const step = ctx.rng.pick(steps);
      const start = step === 1 ? ctx.rng.int(0, max - 5) : step * ctx.rng.int(0, 4);
      const values = [0, 1, 2, 3, 4].map((i) => start + i * step);
      const gap = step === 1 ? ctx.rng.int(1, 4) : 4;
      const answer = values[gap];
      const opts = ctx.rng.shuffle([answer, answer + step, Math.max(0, answer - (step === 1 ? 2 : step) + (step === 1 ? 0 : 1))].filter((v, i, a) => a.indexOf(v) === i));
      while (opts.length < 3) opts.push(answer + opts.length * 3);
      return q(lesson, ctx, {
        skillIds: [lesson.targetSkills[0], ...(answer <= 20 ? [`number.recog.${answer}`] : [])],
        prompt: step === 1 ? 'Which number is missing from the train?' : `Count in ${numberWord(step)}s. Which number comes next?`,
        soundHint: { say: values.slice(0, gap).map(numberWord).join(', ') },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(answer), [{ type: 'train', values: values.map((v, i) => (i === gap ? null : v)) }])
      }, gen);
    };
    return repeat(n, gen);
  },

  compare: (lesson, ctx, n) => {
    const gen = (): Question => {
      const a = ctx.rng.int(1, 10);
      let b = ctx.rng.int(1, 10);
      if (ctx.rng.next() < 0.15) b = a;
      const art = ctx.rng.pick(COUNTABLE);
      const abstract = acc(ctx, 'number.compare') > 0.6;
      const answer = a > b ? 'left' : b > a ? 'right' : 'same';
      if (abstract && ctx.rng.next() < 0.5) {
        const sym = a > b ? '>' : a < b ? '<' : '=';
        return q(lesson, ctx, {
          skillIds: ['number.compare'], prompt: `Which sign goes between ${numberWord(a)} and ${numberWord(b)}? More than, less than or equal?`,
          soundHint: { say: a === b ? 'They are the same' : `${numberWord(Math.max(a, b))} is bigger. The open mouth eats the bigger number.` },
          data: choice(['>', '<', '='].map((s) => ({ id: s, visual: { type: 'text', value: s, big: true }, speak: s === '>' ? 'more than' : s === '<' ? 'less than' : 'equal to' })), sym, [{ type: 'equation', value: `${a}  ?  ${b}` }])
        }, gen);
      }
      return q(lesson, ctx, {
        skillIds: ['number.compare'], prompt: 'Which side has more? Or are they the same?',
        soundHint: { say: `Count each side. ${numberWord(a)} and ${numberWord(b)}` },
        data: choice([
          { id: 'left', visual: { type: 'dots', value: a, art } },
          { id: 'same', visual: { type: 'text', value: '=' }, speak: 'the same' },
          { id: 'right', visual: { type: 'dots', value: b, art } }
        ], answer, undefined, 'row')
      }, gen);
    };
    return repeat(n, gen);
  },

  'odd-even': (lesson, ctx, n) => {
    const gen = (): Question => {
      const k = ctx.rng.int(2, 12);
      return q(lesson, ctx, {
        skillIds: ['number.odd-even'], prompt: `Here are ${numberWord(k)} eggs in pairs. Is ${numberWord(k)} odd or even?`,
        soundHint: { say: k % 2 === 0 ? 'Every egg has a partner' : 'One egg is left without a partner' },
        data: choice([{ id: 'odd', visual: { type: 'text', value: 'odd' }, speak: 'odd' }, { id: 'even', visual: { type: 'text', value: 'even' }, speak: 'even' }], k % 2 ? 'odd' : 'even', [{ type: 'groups', groups: Math.ceil(k / 2), each: 2, art: 'egg' }, { type: 'number', value: k }])
      }, gen);
    };
    return repeat(n, gen);
  },

  'place-value': (lesson, ctx, n) => {
    const gen = (): Question => {
      const tens = ctx.rng.int(1, 9);
      const ones = ctx.rng.int(0, 9);
      const v = tens * 10 + ones;
      const opts = ctx.rng.shuffle([v, ones * 10 + tens === v ? v + 1 : ones * 10 + tens, v + 10 > 99 ? v - 10 : v + 10]);
      return q(lesson, ctx, {
        skillIds: ['number.place-value'], prompt: `How many? ${numberWord(tens)} tens and ${numberWord(ones)} ones.`,
        soundHint: { say: `${tens} tens is ${tens * 10}. Add ${ones} ones.` },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(v), [{ type: 'tens', tens, ones }])
      }, gen);
    };
    return repeat(n, gen);
  },

  'addition-basket': (lesson, ctx, n) => {
    const max: number = lesson.params.max ?? 5;
    const skill = lesson.targetSkills[0];
    const showEq = lesson.params.equation || acc(ctx, skill) > 0.7;
    const gen = (): Question[] => {
      const scene = sceneById.get(ctx.rng.pick(['market', 'kitchen', 'supermarket']))!;
      const fruit = ctx.rng.pick(['mango', 'orange', 'banana', 'apple', 'egg'].filter((f) => scene.objects.some((o) => o.word === f)));
      const a = ctx.rng.int(1, max - 1);
      const b = ctx.rng.int(1, max - a);
      const inBasket: PlacedObject[] = [...Array(a)].map(() => ({ uid: uid(fruit), art: fruit, word: fruit, slot: -1, inContainer: 'basket' }));
      const outside = place(ctx, scene, Array(b + 2).fill(fruit));
      const drag = q(lesson, ctx, {
        skillIds: [max <= 5 ? 'count.5' : 'count.10'],
        prompt: `There ${a === 1 ? 'is' : 'are'} ${numberWord(a)} ${plural(fruit, a)} in the basket. Put ${numberWord(b)} more ${plural(fruit, b)} in.`,
        cue: `+${b}`,
        soundHint: { say: `Drag ${numberWord(b)}. Count as you go.` },
        data: { kind: 'scene', sceneId: scene.id, objects: [...inBasket, ...outside], task: { type: 'dragInto', container: 'basket', candidates: outside.map((o) => o.uid), count: b }, showContainers: ['basket'], equation: showEq ? `${a} + ${b}` : undefined },
        optionCount: 3
      });
      const opts = ctx.rng.shuffle([a + b, a + b + 1, Math.max(1, a + b - 1)].filter((v, i, arr) => arr.indexOf(v) === i));
      const ask = q(lesson, ctx, {
        skillIds: [skill],
        prompt: `How many ${plural(fruit, 2)} are in the basket now?`,
        soundHint: { say: `Start at ${numberWord(a)} and count on ${numberWord(b)} more.` },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(a + b), showEq ? [{ type: 'dots', value: a + b, art: fruit }, { type: 'equation', value: `${a} + ${b} = ?` }] : [{ type: 'dots', value: a + b, art: fruit }])
      });
      return [drag, ask];
    };
    const out: Question[] = [];
    while (out.length < n) out.push(...gen());
    return out;
  },

  subtraction: (lesson, ctx, n) => {
    const max: number = lesson.params.max ?? 5;
    const skill = lesson.targetSkills[0];
    const showEq = lesson.params.equation || acc(ctx, skill) > 0.7;
    const gen = (): Question[] => {
      const scene = sceneById.get(ctx.rng.pick(['market', 'kitchen', 'farm']))!;
      const fruit = ctx.rng.pick(['mango', 'orange', 'banana', 'apple', 'egg', 'carrot'].filter((f) => scene.objects.some((o) => o.word === f)));
      const a = ctx.rng.int(2, max);
      const b = ctx.rng.int(1, a - 1);
      const inBasket: PlacedObject[] = [...Array(a)].map(() => ({ uid: uid(fruit), art: fruit, word: fruit, slot: -1, inContainer: 'basket' }));
      const drag = q(lesson, ctx, {
        skillIds: [max <= 5 ? 'count.5' : 'count.10'],
        prompt: `There are ${numberWord(a)} ${plural(fruit, a)} in the basket. Take ${numberWord(b)} out.`,
        cue: `−${b}`,
        soundHint: { say: `Drag ${numberWord(b)} out of the basket.` },
        data: { kind: 'scene', sceneId: scene.id, objects: inBasket, task: { type: 'dragOut', container: 'basket', count: b }, showContainers: ['basket'], equation: showEq ? `${a} − ${b}` : undefined },
        optionCount: 3
      });
      const left = a - b;
      const opts = ctx.rng.shuffle([left, left + 1, a + b > 10 ? Math.max(0, left - 1) : a + b].filter((v, i, arr) => arr.indexOf(v) === i));
      const ask = q(lesson, ctx, {
        skillIds: [skill],
        prompt: `How many ${plural(fruit, 2)} are left in the basket?`,
        soundHint: { say: `Count what is still in the basket.` },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(left), showEq ? [{ type: 'dots', value: left, art: fruit }, { type: 'equation', value: `${a} − ${b} = ?` }] : [{ type: 'dots', value: left, art: fruit }])
      });
      return [drag, ask];
    };
    const out: Question[] = [];
    while (out.length < n) out.push(...gen());
    return out;
  },

  sharing: (lesson, ctx, n) => {
    const fractions = !!lesson.params.fractions;
    const gen = (): Question[] => {
      const scene = sceneById.get(ctx.rng.pick(['market', 'village', 'kitchen']))!;
      const fruit = ctx.rng.pick(['mango', 'banana', 'orange'].filter((f) => scene.objects.some((o) => o.word === f)));
      const each = ctx.rng.int(1, fractions ? 5 : 4);
      const total = each * 2;
      const objs = place(ctx, scene, Array(total).fill(fruit));
      const share = q(lesson, ctx, {
        skillIds: [lesson.targetSkills[0]],
        prompt: fractions ? `Give half of the ${plural(fruit, 2)} to Aminata and half to Sorie.` : `Share ${numberWord(total)} ${plural(fruit, total)} equally between Aminata and Sorie.`,
        soundHint: { say: 'Give one to each child, then again, until none are left.' },
        data: { kind: 'scene', sceneId: scene.id, objects: objs, task: { type: 'share', containers: ['left', 'right'], total }, showContainers: ['left', 'right'] },
        optionCount: 2
      });
      const opts = ctx.rng.shuffle([each, total, each + 1].filter((v, i, a) => a.indexOf(v) === i));
      const ask = q(lesson, ctx, {
        skillIds: [lesson.targetSkills[0]],
        prompt: fractions ? `What is half of ${numberWord(total)}?` : `How many ${plural(fruit, 2)} does each child get?`,
        soundHint: { say: 'Count what one child has.' },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(each), [{ type: 'groups', groups: 2, each, art: fruit }, ...(fractions || acc(ctx, 'math.share') > 0.7 ? [{ type: 'equation' as const, value: fractions ? `½ of ${total} = ?` : `${total} ÷ 2 = ?` }] : [])])
      });
      return [share, ask];
    };
    const out: Question[] = [];
    while (out.length < n) out.push(...gen());
    return out;
  },

  'number-bonds': (lesson, ctx, n) => {
    const total: number = lesson.params.total ?? 10;
    const gen = (): Question => {
      const k = ctx.rng.int(1, total - 1);
      const ans = total - k;
      const opts = ctx.rng.shuffle([ans, Math.min(total, ans + 1), Math.max(0, ans - 1) === ans ? ans + 2 : Math.max(0, ans - 1)].filter((v, i, a) => a.indexOf(v) === i));
      return q(lesson, ctx, {
        skillIds: ['math.bonds.10', 'math.add.10'], prompt: `There are ${numberWord(k)} seeds in the box. How many more make ${numberWord(total)}?`,
        soundHint: { say: 'Count the empty spaces.' },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(ans), [{ type: 'frame', filled: k, size: total }, { type: 'equation', value: `${k} + ? = ${total}` }])
      }, gen);
    };
    return repeat(n, gen);
  },

  'multiplication-garden': (lesson, ctx, n) => {
    const gen = (): Question => {
      const groups = ctx.rng.int(2, 4);
      const each = ctx.rng.int(2, 5);
      const ans = groups * each;
      const abstract = acc(ctx, 'math.mult') > 0.6;
      const opts = ctx.rng.shuffle([ans, ans + each, groups + each === ans ? ans - 1 : groups + each].filter((v, i, a) => a.indexOf(v) === i));
      return q(lesson, ctx, {
        skillIds: ['math.mult'], prompt: `There are ${numberWord(groups)} flower beds with ${numberWord(each)} flowers in each. How many flowers in the garden?`,
        soundHint: { say: `Count in ${numberWord(each)}s.` },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(ans), [{ type: 'groups', groups, each, art: 'flower' }, ...(abstract ? [{ type: 'equation' as const, value: `${groups} × ${each} = ?` }] : [{ type: 'equation' as const, value: `${groups} groups of ${each}` }])])
      }, gen);
    };
    return repeat(n, gen);
  },

  pattern: (lesson, ctx, n) => {
    const gen = (): Question => {
      const items = ctx.rng.sample(['circle', 'square', 'triangle', 'star', 'apple', 'banana', 'leaf', 'flower'], 3);
      const unit = ctx.rng.next() < 0.5 ? [items[0], items[1]] : [items[0], items[1], items[2]];
      const seq = [...unit, ...unit, ...unit].slice(0, unit.length * 2 + 1);
      const next = unit[seq.length % unit.length];
      const opts = ctx.rng.shuffle([...new Set([next, ...items])]).slice(0, 3);
      if (!opts.includes(next)) opts[0] = next;
      return q(lesson, ctx, {
        skillIds: ['math.patterns'], prompt: 'Look at the pattern. What comes next?',
        soundHint: { say: seq.join(', ') },
        data: choice(ctx.rng.shuffle(opts).map(artOpt), next, [{ type: 'pattern', value: seq }])
      }, gen);
    };
    return repeat(n, gen);
  },

  shopping: (lesson, ctx, n) => {
    const gen = (): Question => {
      const scene = sceneById.get('market')!;
      const item = ctx.rng.pick(['mango', 'yam', 'fish', 'coconut', 'pineapple', 'tomato']);
      const price = ctx.rng.int(1, 6);
      const coins = place(ctx, scene, Array(Math.min(price + 3, 10)).fill('coin'));
      return q(lesson, ctx, {
        skillIds: ['math.money', price <= 5 ? 'count.5' : 'count.10'],
        prompt: `The ${item} costs ${numberWord(price)} ${price === 1 ? 'coin' : 'coins'}. Put ${numberWord(price)} ${price === 1 ? 'coin' : 'coins'} in the basket to pay.`,
        cue: `${price} 🪙`,
        soundHint: { say: `Count the coins. ${numberWord(price)}` },
        data: { kind: 'scene', sceneId: scene.id, objects: coins, task: { type: 'dragInto', container: 'basket', candidates: coins.map((c) => c.uid), count: price }, showContainers: ['basket'], equation: `${item}: ${price} coins` },
        optionCount: 3
      }, gen);
    };
    return repeat(n, gen);
  },

  clock: (lesson, ctx, n) => {
    const gen = (): Question => {
      const h = ctx.rng.int(1, 12);
      const opts = ctx.rng.shuffle([h, h === 12 ? 1 : h + 1, h === 6 ? 7 : 12 - h || 6].filter((v, i, a) => a.indexOf(v) === i));
      while (opts.length < 3) opts.push(((opts[opts.length - 1] + 3) % 12) + 1);
      return q(lesson, ctx, {
        skillIds: ['math.time', `number.recog.${h}`], prompt: 'What time does the clock show?',
        soundHint: { say: 'The short hand points to the hour. The long hand is at the top.' },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'text', value: `${x} o'clock` }, speak: `${numberWord(x)} o'clock` })), String(h), [{ type: 'clock', value: h }])
      }, gen);
    };
    return repeat(n, gen);
  },

  measure: (lesson, ctx, n) => {
    const gen = (): Question => {
      const lens = ctx.rng.sample([2, 4, 6, 8, 10], 3);
      const longest = ctx.rng.next() < 0.5;
      const target = longest ? Math.max(...lens) : Math.min(...lens);
      const colors = ['#f6c945', '#8fd16a', '#5aa0e6'];
      return q(lesson, ctx, {
        skillIds: ['math.measure'], prompt: `Which stick is the ${longest ? 'longest' : 'shortest'}?`,
        soundHint: { say: 'Look at where each stick ends.' },
        data: choice(lens.map((l, i) => ({ id: String(l), visual: { type: 'bar', value: l, color: colors[i] } })), String(target), undefined, 'row')
      }, gen);
    };
    return repeat(n, gen);
  },

  'word-problem': (lesson, ctx, n) => {
    const names = ['Fatu', 'Musa', 'Aminata', 'Sorie', 'Kadie', 'Ibrahim', 'Mariama'];
    const gen = (): Question => {
      const [p1, p2] = ctx.rng.sample(names, 2);
      const thing = ctx.rng.pick(['mango', 'orange', 'egg', 'shell', 'coconut']);
      const add = ctx.rng.next() < 0.5;
      const a = ctx.rng.int(add ? 1 : 3, add ? 6 : 10);
      const b = ctx.rng.int(1, add ? 4 : a - 1);
      const ans = add ? a + b : a - b;
      const text = add
        ? `${p1} has ${numberWord(a)} ${plural(thing, a)}. ${p2} gives ${p1} ${numberWord(b)} more. How many ${plural(thing, 2)} does ${p1} have now?`
        : `${p1} has ${numberWord(a)} ${plural(thing, a)}. ${p1} gives ${numberWord(b)} to ${p2}. How many ${plural(thing, 2)} does ${p1} have left?`;
      const opts = ctx.rng.shuffle([ans, add ? Math.max(0, a - b) : a + b, ans + 1].filter((v, i, arr) => arr.indexOf(v) === i));
      return q(lesson, ctx, {
        skillIds: ['math.word-problems', add ? 'math.add.10' : 'math.sub.10'], prompt: text,
        soundHint: { say: add ? 'Gives more means the group gets bigger.' : 'Gives away means the group gets smaller.' },
        data: choice(opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(ans), [{ type: 'text', value: text }, { type: 'dots', value: a, art: thing }])
      }, gen);
    };
    return repeat(n, gen);
  }
};

export const GAME_TYPES = Object.keys(G).concat(['mixed']);

export function generate(lesson: Lesson, ctx: GenContext, count?: number): Question[] {
  const n = count ?? lesson.questions;
  if (lesson.gameType === 'mixed') return generateMixed(lesson, ctx, n);
  const gen = G[lesson.gameType];
  if (!gen) throw new Error(`No generator for game type ${lesson.gameType}`);
  return gen(lesson, ctx, n);
}

// Mixed mastery: pulls questions from lessons whose skills the child already
// knows, without hints on the first try, to check genuine understanding.
function generateMixed(lesson: Lesson, ctx: GenContext, n: number): Question[] {
  const known = LESSONS.filter((l) => l.gameType !== 'mixed' && l.gameType !== 'story' && l.gameType !== 'tracing' && l.gameType !== 'letter-intro' && l.gameType !== 'number-intro' && l.targetSkills.length > 0 && l.targetSkills.every((s) => ['practising', 'mastered', 'needs_revision'].includes(status(ctx, s))));
  const pool = known.length >= 2 ? known : LESSONS.filter((l) => ['letter-find', 'fruit-counting', 'object-hunt', 'compare'].includes(l.gameType));
  const out: Question[] = [];
  for (let i = 0; i < n * 2 && out.length < n; i++) {
    const l = ctx.rng.pick(pool);
    const qs = generate(l, { ...ctx, check: true }, 1);
    if (qs[0]) out.push({ ...qs[0], lessonId: lesson.id });
  }
  return out;
}
