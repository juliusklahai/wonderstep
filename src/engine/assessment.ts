// Playful starting assessment ("Pip's picnic"). It looks like a short game:
// each answer gets a friendly reaction and there is no score on screen.
// Every area stops early after two misses in a row so a child never faces a
// long run of things they cannot do yet. Results seed the mastery records,
// which in turn decide the child's learning path.
import { LETTERS, WORDS, letterByLower } from '../content';
import { FONTS, numberWord } from './generators';
import type { Rng } from './rng';
import type { Option, Question, Visual } from './types';

export type ProbeArea =
  | 'upper' | 'lower' | 'similar' | 'vowel' | 'sound' | 'begin' | 'end' | 'blend' | 'objects' | 'spell'
  | 'numbers' | 'count' | 'compare' | 'operations';

export interface Probe extends Question { area: ProbeArea }

export const AREA_LABEL: Record<ProbeArea, string> = {
  upper: 'Uppercase letters', lower: 'Lowercase letters', similar: 'Similar-looking letters', vowel: 'Vowels and consonants',
  sound: 'Letter sounds', begin: 'Beginning sounds', end: 'Ending sounds', blend: 'Blending sounds', objects: 'Familiar objects',
  spell: 'Simple spelling', numbers: 'Number recognition', count: 'Counting', compare: 'Comparing amounts', operations: 'Adding and taking away'
};

let n = 0;
const L = (v: string, font?: string): Visual => ({ type: 'letter', value: v, font });
const art = (w: string): Option => ({ id: w, visual: { type: 'art', value: w }, speak: w });

function probe(area: ProbeArea, skillIds: string[], prompt: string, options: Option[], answer: string, show?: Visual[], soundHint?: Question['soundHint']): Probe {
  return {
    id: `assess-${++n}`, lessonId: 'assessment', gameType: 'assessment', area, skillIds, prompt, soundHint,
    data: { kind: 'choice', options, answer, show, layout: options.length > 3 ? 'grid' : 'row' }, optionCount: options.length
  };
}

export function buildAssessment(rng: Rng, age: number): Probe[] {
  const out: Probe[] = [];
  const letters = rng.shuffle(LETTERS.map((l) => l.lower));
  const others = (x: string, k: number) => rng.sample(LETTERS.map((l) => l.lower).filter((y) => y !== x), k);

  // Letters in random order, not alphabet order, so a memorised song does not count.
  for (const l of letters.slice(0, 4)) out.push(probe('upper', [`letter.upper.${l}`], `Can you find the letter ${l.toUpperCase()}?`, rng.shuffle([l, ...others(l, 3)]).map((x) => ({ id: x.toUpperCase(), visual: L(x.toUpperCase()) })), l.toUpperCase()));
  for (const l of letters.slice(4, 8)) out.push(probe('lower', [`letter.lower.${l}`], `Find the little letter ${l}.`, rng.shuffle([l, ...others(l, 3)]).map((x) => ({ id: x, visual: L(x, rng.pick(FONTS)) })), l));
  for (const [a, b] of rng.shuffle([['b', 'd'], ['p', 'q'], ['m', 'n']])) out.push(probe('similar', [`letter.lower.${a}`, `letter.confusion.${a}-${b}`], `Touch the letter ${a}.`, rng.shuffle([a, b]).map((x) => ({ id: x, visual: L(x) })), a));
  for (let i = 0; i < 2; i++) {
    const v = rng.pick(['a', 'e', 'i', 'o', 'u']);
    const cons = rng.sample('bcdfgmnprst'.split(''), 2);
    out.push(probe('vowel', ['vowel.identify'], 'Which one is a vowel?', rng.shuffle([v, ...cons]).map((x) => ({ id: x, visual: L(x) })), v));
  }
  for (const l of rng.sample(['s', 'm', 't', 'a', 'p', 'b', 'f', 'd'], 3)) {
    const info = letterByLower.get(l)!;
    out.push(probe('sound', [`letter.sound.${l}`], 'Listen to the sound. Which letter makes it?', rng.shuffle([l, ...others(l, 2)]).map((x) => ({ id: x, visual: L(x) })), l, undefined, { phonemes: [info.sound] }));
  }
  const begin = rng.sample(WORDS.filter((w) => w.pattern === 'cvc'), 3);
  for (const w of begin) {
    const dist = rng.sample(WORDS.filter((x) => x.word[0] !== w.word[0] && x.level <= 2), 2);
    out.push(probe('begin', ['phonics.begin', `letter.sound.${w.word[0]}`], `Which picture begins with this sound?`, rng.shuffle([w, ...dist]).map((x) => art(x.id)), w.id, [L(w.word[0])], { phonemes: [w.phonemes[0]] }));
  }
  for (const w of rng.sample(WORDS.filter((w) => w.pattern === 'cvc'), 2)) {
    const last = w.phonemes[w.phonemes.length - 1];
    const dist = rng.sample(WORDS.filter((x) => x.phonemes[x.phonemes.length - 1] !== last && x.level <= 2), 2);
    out.push(probe('end', ['phonics.end'], `Which picture ends with this sound?`, rng.shuffle([w, ...dist]).map((x) => art(x.id)), w.id, undefined, { phonemes: [last] }));
  }
  for (const w of rng.sample(WORDS.filter((w) => w.pattern === 'cvc'), 3)) {
    const dist = rng.sample(WORDS.filter((x) => x.pattern === 'cvc' && x.id !== w.id), 2);
    out.push(probe('blend', ['phonics.blend.cvc', `word.${w.id}`], 'Listen to the sounds. Which picture is it?', rng.shuffle([w, ...dist]).map((x) => art(x.id)), w.id, undefined, { phonemes: w.phonemes }));
  }
  for (const w of rng.sample(WORDS.filter((x) => x.level <= 2), 3)) {
    const dist = rng.sample(WORDS.filter((x) => x.category !== w.category), 2);
    out.push(probe('objects', ['word.vocab', `word.${w.id}`], `Touch the ${w.word}.`, rng.shuffle([w, ...dist]).map((x) => art(x.id)), w.id));
  }
  for (const w of rng.sample(WORDS.filter((w) => w.pattern === 'cvc'), 2)) {
    const missing = w.word[0];
    out.push(probe('spell', ['spell.missing', `word.${w.id}`], `This is a ${w.word}. Which letter does it start with?`, rng.shuffle([missing, ...others(missing, 2)]).map((x) => ({ id: x, visual: L(x) })), missing, [{ type: 'art', value: w.id }, { type: 'text', value: `_ ${w.word.slice(1).split('').join(' ')}`, big: true }]));
  }
  const nums = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const k of [...nums.slice(0, 3), ...(age >= 6 ? [rng.int(11, 20)] : [])]) {
    const opts = rng.shuffle([k, ...rng.sample([...Array(21).keys()].filter((x) => x !== k && Math.abs(x - k) < 8), 3)]);
    out.push(probe('numbers', [`number.recog.${k}`], `Touch the number ${numberWord(k)}.`, opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(k)));
  }
  for (const k of [rng.int(2, 5), rng.int(5, 9)]) {
    const thing = rng.pick(['mango', 'orange', 'egg', 'shell']);
    const opts = rng.shuffle([k, k + 1, k - 1]);
    out.push(probe('count', [k <= 5 ? 'count.5' : 'count.10'], `How many ${thing}s?`, opts.map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(k), [{ type: 'dots', value: k, art: thing }]));
  }
  for (let i = 0; i < 2; i++) {
    const a = rng.int(1, 9); let b = rng.int(1, 9); if (a === b) b = a === 9 ? 3 : a + 1;
    out.push(probe('compare', ['number.compare'], 'Which side has more?', [{ id: 'left', visual: { type: 'dots', value: a, art: 'banana' } }, { id: 'right', visual: { type: 'dots', value: b, art: 'banana' } }], a > b ? 'left' : 'right'));
  }
  const a = rng.int(1, 4), b = rng.int(1, 3);
  out.push(probe('operations', ['math.add.5'], `${numberWord(a)} mangoes and ${numberWord(b)} more. How many altogether?`, rng.shuffle([a + b, a + b + 1, Math.max(1, a + b - 1) === a + b ? a + b + 2 : Math.max(1, a + b - 1)]).map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(a + b), [{ type: 'dots', value: a, art: 'mango' }, { type: 'dots', value: b, art: 'mango' }]));
  const c = rng.int(3, 6), d = rng.int(1, 2);
  out.push(probe('operations', ['math.sub.5'], `There are ${numberWord(c)} eggs. ${numberWord(d)} roll away. How many are left?`, rng.shuffle([c - d, c + d, c]).map((x) => ({ id: String(x), visual: { type: 'number', value: x } })), String(c - d), [{ type: 'dots', value: c, art: 'egg' }]));

  // Younger children start with fewer probes; the adaptive engine fills gaps later.
  return age <= 4 ? out.filter((p) => !['end', 'spell', 'operations', 'similar'].includes(p.area)) : out;
}

/** Decides whether to skip the rest of an area after repeated misses. */
export function shouldSkip(area: ProbeArea, history: { area: ProbeArea; correct: boolean }[]): boolean {
  const inArea = history.filter((h) => h.area === area);
  return inArea.length >= 2 && !inArea[inArea.length - 1].correct && !inArea[inArea.length - 2].correct;
}

export function summarise(history: { area: ProbeArea; correct: boolean }[]) {
  const areas = new Map<ProbeArea, { right: number; total: number }>();
  for (const h of history) {
    const a = areas.get(h.area) ?? { right: 0, total: 0 };
    a.total++; if (h.correct) a.right++;
    areas.set(h.area, a);
  }
  return [...areas.entries()].map(([area, v]) => ({ area, label: AREA_LABEL[area], ...v, level: v.right / v.total >= 0.75 ? 'strong' : v.right / v.total >= 0.4 ? 'growing' : 'starting' }));
}

