// Builds the shared content library in /content from compact source tables.
// The JSON files it writes are the single source of truth read by the web app
// and, in a later phase, by the native Android app.
//
// Run: node tools/build-content.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'content');
mkdirSync(root, { recursive: true });
const write = (name, data) => writeFileSync(join(root, name), JSON.stringify(data, null, 2) + '\n');

// ---------------------------------------------------------------- phonemes
// say: a text-to-speech approximation used only when no recorded clip exists.
// Continuous sounds are stretched ("sss"); stop sounds are given with a
// keyword so the narrator never adds an extra "uh" vowel.
const PHONEMES = [
  ['a', 'æ', 'short a', 'ant', true], ['e', 'ɛ', 'short e', 'egg', true], ['i', 'ɪ', 'short i', 'insect', true],
  ['o', 'ɒ', 'short o', 'octopus', true], ['u', 'ʌ', 'short u', 'umbrella', true],
  ['b', 'b', null, 'ball'], ['k', 'k', null, 'cat'], ['d', 'd', null, 'dog'], ['f', 'f', 'fff', 'fish', true],
  ['g', 'ɡ', null, 'goat'], ['h', 'h', 'hhh', 'hat'], ['j', 'dʒ', null, 'jug'], ['l', 'l', 'lll', 'lemon', true],
  ['m', 'm', 'mmm', 'mango', true], ['n', 'n', 'nnn', 'net', true], ['p', 'p', null, 'pig'], ['kw', 'kw', null, 'queen'],
  ['r', 'r', 'rrr', 'ring', true], ['s', 's', 'sss', 'sun', true], ['t', 't', null, 'tree'], ['v', 'v', 'vvv', 'van', true],
  ['w', 'w', null, 'web'], ['ks', 'ks', null, 'box'], ['y', 'j', null, 'yam'], ['z', 'z', 'zzz', 'zebra', true],
  ['sh', 'ʃ', 'shhh', 'ship', true], ['ch', 'tʃ', null, 'chair'], ['th', 'θ', 'thhh', 'thumb', true],
  ['wh', 'w', null, 'whale'], ['ng', 'ŋ', 'nng', 'ring', true],
  ['ai', 'eɪ', 'ay', 'rain', true], ['ee', 'iː', 'ee', 'tree', true], ['igh', 'aɪ', 'eye', 'kite', true],
  ['oa', 'əʊ', 'oh', 'goat', true], ['oo', 'uː', 'oo', 'moon', true], ['ar', 'ɑː', 'ar', 'star', true],
  ['or', 'ɔː', 'or', 'fork', true], ['ow', 'aʊ', 'ow', 'cow', true], ['er', 'ə', 'er', 'ruler', true],
  ['oi', 'ɔɪ', 'oy', 'coin', true], ['air', 'eə', 'air', 'chair', true], ['ue', 'juː', 'you', 'ruler', true]
].map(([id, ipa, say, example, continuous]) => ({
  id, ipa, example, continuous: !!continuous,
  say: say ?? `${id === 'kw' ? 'q' : id === 'ks' ? 'x' : id}, as in ${example}`,
  audio: `audio/phonemes/${id}.mp3`
}));
write('phonemes.json', PHONEMES);

// ---------------------------------------------------------------- letters
const LETTER_KEYWORDS = {
  A: 'apple', B: 'ball', C: 'cat', D: 'dog', E: 'egg', F: 'fish', G: 'goat', H: 'hat', I: 'insect', J: 'jug',
  K: 'kite', L: 'lemon', M: 'mango', N: 'net', O: 'octopus', P: 'pig', Q: 'queen', R: 'ring', S: 'sun', T: 'tree',
  U: 'umbrella', V: 'van', W: 'web', X: 'box', Y: 'yam', Z: 'zebra'
};
const LETTER_SOUND = { C: 'k', Q: 'kw', X: 'ks' };
const CONFUSABLE = { b: ['d', 'p'], d: ['b', 'q'], p: ['q', 'b'], q: ['p', 'g'], m: ['n', 'w'], n: ['m', 'h', 'u'],
  i: ['l', 'j'], l: ['i', 't'], u: ['n', 'v'], w: ['m', 'v'], g: ['q', 'j'], h: ['n'], t: ['f', 'l'], f: ['t'],
  v: ['u', 'w'], j: ['i', 'g'], e: ['c', 'a'], c: ['e', 'o'], o: ['c', 'a'], a: ['o', 'e'], s: ['z'], z: ['s'],
  k: ['x'], x: ['k'], y: ['v'], r: ['n'] };
const LETTERS = Object.keys(LETTER_KEYWORDS).map((L) => {
  const l = L.toLowerCase();
  return {
    upper: L, lower: l, name: L,
    vowel: 'AEIOU'.includes(L),
    sound: LETTER_SOUND[L] ?? l,
    keyword: LETTER_KEYWORDS[L],
    confusables: CONFUSABLE[l] ?? []
  };
});
write('letters.json', LETTERS);

// ---------------------------------------------------------------- words
// word | graphemes (g or g=phoneme, "_" = silent) | syllables | category | level
const W = `
ant|a.n.t|ant|animal|2
apple|a.pp=p.le=l|ap-ple|fruit|2
bag|b.a.g|bag|school|1
ball|b.a=or.ll=l|ball|toy|2
banana|b.a=er.n.a.n.a=er|ba-na-na|fruit|3
bed|b.e.d|bed|home|1
book|b.oo.k|book|school|2
box|b.o.x=ks|box|home|1
broom|b.r.oo.m|broom|home|3
bucket|b.u.ck=k.e.t|buck-et|home|3
bus|b.u.s|bus|transport|1
butterfly|b.u.tt=t.er.f.l.y=igh|but-ter-fly|animal|4
cap|c=k.a.p|cap|clothing|1
car|c=k.ar|car|transport|2
carrot|c=k.a.rr=r.o=er.t|car-rot|vegetable|3
cat|c=k.a.t|cat|animal|1
caterpillar|c=k.a.t.er.p.i.ll=l.ar=er|cat-er-pil-lar|animal|5
chair|ch.air=ai|chair|home|3
chick|ch.i.ck=k|chick|animal|3
circle|c=s.ir=er.c=k.le=l|cir-cle|shape|3
clock|c=k.l.o.ck=k|clock|home|3
coconut|c=k.o=oa.c=k.o=er.n.u.t|co-co-nut|fruit|4
coin|c=k.oi.n|coin|money|3
corn|c=k.or.n|corn|vegetable|2
crab|c=k.r.a.b|crab|animal|2
crayon|c=k.r.ay=ai.o=er.n|cray-on|school|3
cup|c=k.u.p|cup|home|1
desk|d.e.s.k|desk|school|2
dog|d.o.g|dog|animal|1
doll|d.o.ll=l|doll|toy|2
dress|d.r.e.ss=s|dress|clothing|3
drum|d.r.u.m|drum|toy|2
duck|d.u.ck=k|duck|animal|2
egg|e.gg=g|egg|food|1
elephant|e.l.e=er.ph=f.a=er.n.t|el-e-phant|animal|4
fan|f.a.n|fan|home|1
fish|f.i.sh|fish|animal|2
flower|f.l.ow.er|flow-er|nature|3
fork|f.or.k|fork|home|2
fox|f.o.x=ks|fox|animal|1
frog|f.r.o.g|frog|animal|2
goat|g.oa.t|goat|animal|2
grapes|g.r.a=ai.p.e=_.s|grapes|fruit|3
hand|h.a.n.d|hand|body|2
hat|h.a.t|hat|clothing|1
helicopter|h.e.l.i.c=k.o.p.t.er|hel-i-cop-ter|transport|5
hen|h.e.n|hen|animal|1
insect|i.n.s.e.c=k.t|in-sect|animal|3
jam|j.a.m|jam|food|1
jug|j.u.g|jug|home|1
key|k.ey=ee|key|home|2
kite|k.i=igh.t.e=_|kite|toy|3
lamp|l.a.m.p|lamp|home|2
leaf|l.ea=ee.f|leaf|nature|3
leg|l.e.g|leg|body|1
lemon|l.e.m.o=er.n|lem-on|fruit|3
lion|l.i=igh.o=er.n|li-on|animal|3
mango|m.a.n.g.o=oa|man-go|fruit|3
monkey|m.o=u.n.k.ey=ee|mon-key|animal|3
moon|m.oo.n|moon|nature|2
mug|m.u.g|mug|home|1
net|n.e.t|net|home|1
nut|n.u.t|nut|food|1
octopus|o.c=k.t.o=er.p.u=er.s|oc-to-pus|animal|4
orange|o.r.a=i.n.ge=j|or-ange|fruit|3
pen|p.e.n|pen|school|1
pencil|p.e.n.c=s.i.l|pen-cil|school|3
pig|p.i.g|pig|animal|1
pineapple|p.i=igh.n.e=_.a.pp=p.le=l|pine-ap-ple|fruit|4
planet|p.l.a.n.e.t|plan-et|space|3
pot|p.o.t|pot|home|1
queen|qu=kw.ee.n|queen|people|3
rabbit|r.a.bb=b.i.t|rab-bit|animal|3
ring|r.i.ng|ring|toy|2
rocket|r.o.ck=k.e.t|rock-et|transport|3
ruler|r.u=oo.l.er|ru-ler|school|3
shell|sh.e.ll=l|shell|nature|2
ship|sh.i.p|ship|transport|2
shoe|sh.oe=oo|shoe|clothing|3
sock|s.o.ck=k|sock|clothing|2
spoon|s.p.oo.n|spoon|home|3
square|s.qu=kw.are=air|square|shape|4
star|s.t.ar|star|nature|2
sun|s.u.n|sun|nature|1
table|t.a=ai.b.le=l|ta-ble|home|3
thumb|th.u.m.b=_|thumb|body|3
tomato|t.o=er.m.a=ar.t.o=oa|to-ma-to|vegetable|4
tree|t.r.ee|tree|nature|2
triangle|t.r.i=igh.a.n.g.le=l|tri-an-gle|shape|4
umbrella|u.m.b.r.e.ll=l.a=er|um-brel-la|home|4
van|v.a.n|van|transport|1
watermelon|w.a=or.t.er.m.e.l.o=er.n|wa-ter-mel-on|fruit|5
web|w.e.b|web|nature|1
whale|wh.a=ai.l.e=_|whale|animal|3
wheel|wh.ee.l|wheel|transport|3
window|w.i.n.d.ow=oa|win-dow|home|3
yam|y.a.m|yam|vegetable|1
yoyo|y.o=oa.y.o=oa|yo-yo|toy|3
zebra|z.e=ee.b.r.a=er|ze-bra|animal|3
zip|z.i.p|zip|clothing|1
`.trim().split('\n');

const WORDS = W.map((line) => {
  const [word, gr, syl, category, level] = line.split('|');
  const units = gr.split('.').map((u) => {
    const [g, p] = u.split('=');
    return { g, p: p ?? g };
  });
  const joined = units.map((u) => u.g).join('');
  if (joined !== word) throw new Error(`grapheme mismatch for ${word}: ${joined}`);
  if (syl.replace(/-/g, '') !== word) throw new Error(`syllable mismatch for ${word}`);
  const phonemes = units.map((u) => u.p).filter((p) => p !== '_');
  const known = new Set(PHONEMES.map((p) => p.id));
  for (const p of phonemes) if (!known.has(p)) throw new Error(`unknown phoneme ${p} in ${word}`);
  const decodable = units.every((u) => u.g === u.p || ['ck', 'ss', 'll', 'ff', 'zz'].includes(u.g) || (u.g === 'c' && u.p === 'k') || (u.g === 'x' && u.p === 'ks') || (u.g === 'qu' && u.p === 'kw'));
  return {
    id: word, word,
    graphemes: units.map((u) => u.g),
    phonemes,
    syllables: syl.split('-'),
    category,
    level: Number(level),
    decodable,
    pattern: units.length === 3 && phonemes.length === 3 && 'aeiou'.includes(phonemes[1]) && /^[^aeiou][aeiou][^aeiou]$/.test(word) ? 'cvc' : undefined,
    art: word
  };
});
write('words.json', WORDS);

// ---------------------------------------------------------------- sight words
write('sight-words.json', ['a', 'I', 'is', 'it', 'in', 'on', 'up', 'at', 'the', 'and', 'to', 'my', 'we', 'see', 'can',
  'go', 'like', 'look', 'said', 'you', 'he', 'she', 'has', 'big', 'little', 'was', 'her', 'his', 'are', 'all']);

// ---------------------------------------------------------------- scenes
// Each scene lists its object pool with educational attributes coming from
// words.json. Slots are normalised positions (0..1) on a 16:10 stage; the
// engine shuffles objects across slots every round so children cannot learn
// positions by heart. hit = touch radius as a fraction of the object size.
const SCENES = {
  kitchen: { name: 'Kitchen', bg: 'kitchen', objects: ['cup', 'pot', 'mug', 'jug', 'spoon', 'fork', 'egg', 'jam', 'apple', 'banana', 'orange', 'mango', 'key', 'clock', 'table', 'broom'] },
  classroom: { name: 'Classroom', bg: 'classroom', objects: ['book', 'pen', 'pencil', 'ruler', 'crayon', 'bag', 'desk', 'chair', 'clock', 'circle', 'square', 'triangle', 'star', 'cap'] },
  market: { name: 'Market', bg: 'market', objects: ['mango', 'banana', 'orange', 'yam', 'tomato', 'coconut', 'pineapple', 'lemon', 'carrot', 'corn', 'egg', 'fish', 'grapes', 'watermelon', 'coin'] },
  farm: { name: 'Farm', bg: 'farm', objects: ['goat', 'hen', 'chick', 'pig', 'duck', 'dog', 'cat', 'corn', 'carrot', 'bucket', 'egg', 'tree', 'rabbit', 'sun'] },
  bedroom: { name: 'Bedroom', bg: 'bedroom', objects: ['bed', 'lamp', 'book', 'doll', 'ball', 'drum', 'yoyo', 'sock', 'shoe', 'hat', 'dress', 'clock', 'window', 'kite'] },
  playground: { name: 'Playground', bg: 'playground', objects: ['ball', 'kite', 'yoyo', 'drum', 'bag', 'cap', 'shoe', 'tree', 'sun', 'bus', 'butterfly', 'flower', 'wheel'] },
  zoo: { name: 'Zoo', bg: 'zoo', objects: ['lion', 'zebra', 'elephant', 'monkey', 'goat', 'rabbit', 'duck', 'frog', 'fox', 'octopus', 'whale', 'tree', 'insect'] },
  garden: { name: 'Garden', bg: 'garden', objects: ['flower', 'leaf', 'tree', 'butterfly', 'caterpillar', 'insect', 'ant', 'frog', 'tomato', 'carrot', 'web', 'sun', 'bucket', 'umbrella'] },
  underwater: { name: 'Under the Sea', bg: 'underwater', objects: ['fish', 'octopus', 'crab', 'shell', 'whale', 'star', 'ship', 'net', 'ring', 'coin', 'box'] },
  forest: { name: 'Forest', bg: 'forest', objects: ['tree', 'leaf', 'fox', 'rabbit', 'monkey', 'frog', 'insect', 'butterfly', 'web', 'flower', 'nut', 'ant', 'moon'] },
  supermarket: { name: 'Supermarket', bg: 'supermarket', objects: ['apple', 'banana', 'orange', 'grapes', 'jam', 'egg', 'nut', 'tomato', 'carrot', 'lemon', 'cup', 'spoon', 'bag', 'coin', 'watermelon'] },
  village: { name: 'Village', bg: 'village', objects: ['goat', 'hen', 'dog', 'cat', 'tree', 'bucket', 'broom', 'mango', 'yam', 'bus', 'van', 'car', 'drum', 'sun', 'window'] },
  beach: { name: 'Beach', bg: 'beach', objects: ['crab', 'shell', 'fish', 'ship', 'sun', 'umbrella', 'ball', 'bucket', 'hat', 'coconut', 'star', 'whale', 'net'] },
  space: { name: 'Space Station', bg: 'space', objects: ['rocket', 'planet', 'star', 'moon', 'sun', 'helicopter', 'clock', 'key', 'box', 'ring', 'circle', 'square', 'triangle'] }
};
function slots(seed) {
  // 12 slots on a loose grid with a little deterministic jitter per scene.
  const out = [];
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    out.push({ x: +(0.13 + c * 0.247 + (rnd() - 0.5) * 0.06).toFixed(3), y: +(0.36 + r * 0.25 + (rnd() - 0.5) * 0.05).toFixed(3), size: +(0.16 + rnd() * 0.03).toFixed(3) });
  }
  return out;
}
const sceneList = Object.entries(SCENES).map(([id, s], i) => ({
  id, name: s.name, background: s.bg,
  stage: { width: 1600, height: 1000 },
  slots: slots(17 + i * 31),
  containers: [
    { id: 'basket', art: 'basket', x: 0.5, y: 0.88, w: 0.24, h: 0.2, label: 'basket' },
    { id: 'left', art: 'child-a', x: 0.3, y: 0.86, w: 0.2, h: 0.22, label: 'Aminata' },
    { id: 'right', art: 'child-b', x: 0.7, y: 0.86, w: 0.2, h: 0.22, label: 'Sorie' }
  ],
  objects: s.objects.map((w) => ({ id: w, word: w, art: w, hit: 0.5, animation: 'wiggle', sound: 'pop', a11y: w }))
}));
write('scenes.json', sceneList);

// ---------------------------------------------------------------- stories
// Original stories. Every page names the scene objects to show so the reader
// can illustrate pages from the scene library.
write('stories.json', [
  {
    id: 'aminata-market', title: 'Aminata Goes to Market', level: 1, scene: 'market',
    pages: [
      { text: 'Aminata has a big bag.', art: ['bag'] },
      { text: 'She can see a red tomato.', art: ['tomato'] },
      { text: 'She can see six mangoes.', art: ['mango', 'mango', 'mango', 'mango', 'mango', 'mango'] },
      { text: 'Mama gets a yam and a fish.', art: ['yam', 'fish'] },
      { text: 'The bag is full. Aminata is happy!', art: ['bag', 'sun'] }
    ],
    questions: [
      { q: 'What did Aminata have?', options: ['bag', 'kite', 'drum'], answer: 'bag' },
      { q: 'How many mangoes did she see?', options: ['2', '6', '9'], answer: '6' }
    ],
    sequence: [0, 2, 4]
  },
  {
    id: 'sorie-kite', title: 'Sorie and the Kite', level: 1, scene: 'playground',
    pages: [
      { text: 'Sorie has a kite.', art: ['kite'] },
      { text: 'The wind is big. Up, up, up!', art: ['kite', 'sun'] },
      { text: 'The kite is in the tree.', art: ['tree', 'kite'] },
      { text: 'Fatu gets a long stick.', art: ['tree'] },
      { text: 'Fatu and Sorie run with the kite.', art: ['kite', 'shoe'] }
    ],
    questions: [
      { q: 'Where did the kite get stuck?', options: ['tree', 'bus', 'bed'], answer: 'tree' },
      { q: 'Who helped Sorie?', options: ['Fatu', 'the goat', 'the lion'], answer: 'Fatu' }
    ],
    sequence: [0, 2, 4]
  },
  {
    id: 'rain-village', title: 'Rain in Our Village', level: 2, scene: 'village',
    pages: [
      { text: 'Look at the sky. It is dark.', art: ['moon'] },
      { text: 'Musa gets the goat and the hen.', art: ['goat', 'hen'] },
      { text: 'Grandma has a big bucket.', art: ['bucket'] },
      { text: 'The rain fills the bucket.', art: ['bucket', 'umbrella'] },
      { text: 'Now we have water for the garden.', art: ['flower', 'tree'] }
    ],
    questions: [
      { q: 'What did Grandma have?', options: ['bucket', 'rocket', 'ball'], answer: 'bucket' },
      { q: 'What did the rain fill?', options: ['the bucket', 'the bag', 'the cup'], answer: 'the bucket' }
    ],
    sequence: [1, 2, 3]
  },
  {
    id: 'kadie-shells', title: 'Kadie Counts Shells', level: 2, scene: 'beach',
    pages: [
      { text: 'Kadie and Dad go to the beach.', art: ['sun', 'umbrella'] },
      { text: 'Kadie finds one shell.', art: ['shell'] },
      { text: 'Then she finds two more.', art: ['shell', 'shell', 'shell'] },
      { text: 'A little crab runs by.', art: ['crab'] },
      { text: 'Kadie has three shells in her bucket.', art: ['bucket', 'shell', 'shell', 'shell'] }
    ],
    questions: [
      { q: 'How many shells did Kadie have at the end?', options: ['1', '3', '5'], answer: '3' },
      { q: 'What ran by?', options: ['crab', 'cat', 'car'], answer: 'crab' }
    ],
    sequence: [1, 2, 4]
  },
  {
    id: 'musa-school', title: 'Musa Is Ready for School', level: 3, scene: 'classroom',
    pages: [
      { text: 'Musa wakes up when the sun comes up.', art: ['sun', 'bed'] },
      { text: 'He puts his book and pen in his bag.', art: ['book', 'pen', 'bag'] },
      { text: 'He walks to school with his friends.', art: ['shoe', 'tree'] },
      { text: 'In class, Musa draws a big star.', art: ['crayon', 'star'] },
      { text: 'His teacher says, "Well done, Musa!"', art: ['star', 'book'] }
    ],
    questions: [
      { q: 'What did Musa put in his bag?', options: ['a book and a pen', 'a goat', 'a drum'], answer: 'a book and a pen' },
      { q: 'What did Musa draw?', options: ['a star', 'a fish', 'a moon'], answer: 'a star' }
    ],
    sequence: [0, 1, 3]
  }
]);

// ---------------------------------------------------------------- skills
const skills = [];
const skill = (id, area, label, prereqs = [], extra = {}) => skills.push({ id, area, label, prereqs, ...extra });
for (const L of LETTERS) {
  skill(`letter.upper.${L.lower}`, 'alphabet', `Recognise ${L.upper}`, []);
  skill(`letter.lower.${L.lower}`, 'alphabet', `Recognise ${L.lower}`, [`letter.upper.${L.lower}`]);
  skill(`letter.sound.${L.lower}`, 'phonics', `Sound of ${L.lower}`, [`letter.lower.${L.lower}`]);
  skill(`letter.trace.${L.lower}`, 'alphabet', `Write ${L.lower}`, [`letter.lower.${L.lower}`]);
}
skill('alphabet.case-match', 'alphabet', 'Match big and small letters', ['letter.upper.a', 'letter.upper.m', 'letter.upper.s']);
for (const pair of ['b-d', 'p-q', 'm-n', 'i-l']) skill(`letter.confusion.${pair}`, 'alphabet', `Tell ${pair.replace('-', ' and ')} apart`, [`letter.lower.${pair[0]}`]);
skill('vowel.identify', 'vowels', 'Spot vowels', ['letter.lower.a', 'letter.lower.e']);
for (const v of 'aeiou') skill(`vowel.short.${v}`, 'vowels', `Short ${v} sound`, [`letter.sound.${v}`]);
skill('vowel.long', 'vowels', 'Long vowel sounds', ['vowel.short.a', 'vowel.short.i', 'vowel.short.o']);
skill('vowel.missing', 'vowels', 'Fill in the missing vowel', ['vowel.short.a', 'vowel.short.i']);
skill('phonics.begin', 'phonics', 'Beginning sounds', ['letter.sound.s', 'letter.sound.m']);
skill('phonics.end', 'phonics', 'Ending sounds', ['phonics.begin']);
skill('phonics.middle', 'phonics', 'Middle sounds', ['phonics.end', 'vowel.short.a']);
skill('phonics.blend.cvc', 'phonics', 'Blend three sounds', ['phonics.begin', 'vowel.short.a']);
skill('phonics.segment', 'phonics', 'Break words into sounds', ['phonics.blend.cvc']);
skill('phonics.digraph', 'phonics', 'Sounds like sh, ch, th', ['phonics.blend.cvc']);
skill('phonics.blend.cc', 'phonics', 'Consonant blends', ['phonics.blend.cvc']);
skill('phonics.vowel-team', 'phonics', 'Vowel teams like ee and oa', ['phonics.digraph']);
skill('syllable.count', 'syllables', 'Count syllables', ['phonics.begin']);
skill('syllable.build', 'syllables', 'Build words from syllables', ['syllable.count']);
skill('word.vocab', 'words', 'Name everyday objects', []);
skill('word.cvc', 'words', 'Read three-letter words', ['phonics.blend.cvc']);
skill('word.sight', 'words', 'Sight words', ['word.cvc']);
skill('word.longer', 'words', 'Read longer words', ['word.cvc', 'phonics.digraph']);
skill('spell.missing', 'spelling', 'Missing letters', ['phonics.begin']);
skill('spell.cvc', 'spelling', 'Spell three-letter words', ['phonics.segment']);
skill('spell.longer', 'spelling', 'Spell longer words', ['spell.cvc', 'phonics.digraph']);
skill('spell.correct', 'spelling', 'Fix wrong spellings', ['spell.cvc']);
skill('read.sentence', 'reading', 'Read short sentences', ['word.cvc', 'word.sight']);
skill('read.build', 'reading', 'Build sentences', ['read.sentence']);
skill('read.comprehension', 'reading', 'Understand a story', ['read.sentence']);
skill('read.sequence', 'reading', 'Put a story in order', ['read.comprehension']);
for (let n = 0; n <= 20; n++) skill(`number.recog.${n}`, 'numbers', `Recognise ${n}`, n === 0 ? ['number.recog.1'] : n > 10 ? [`number.recog.${n - 10}`] : []);
for (let n = 0; n <= 9; n++) skill(`number.trace.${n}`, 'numbers', `Write ${n}`, [`number.recog.${n}`]);
skill('number.confusion.6-9', 'numbers', 'Tell 6 and 9 apart', ['number.recog.6', 'number.recog.9']);
skill('number.confusion.12-21', 'numbers', 'Tell 12 and 21 apart', ['number.recog.12']);
skill('number.sequence', 'numbers', 'Number order', ['number.recog.5']);
skill('number.compare', 'numbers', 'More, less and equal', ['count.10']);
skill('number.odd-even', 'numbers', 'Odd and even', ['count.20']);
skill('number.place-value', 'numbers', 'Tens and ones', ['number.recog.20']);
skill('number.skip', 'numbers', 'Skip counting', ['number.sequence']);
skill('count.5', 'counting', 'Count to 5', []);
skill('count.10', 'counting', 'Count to 10', ['count.5']);
skill('count.20', 'counting', 'Count to 20', ['count.10']);
skill('math.add.5', 'maths', 'Add within 5', ['count.5']);
skill('math.add.10', 'maths', 'Add within 10', ['math.add.5', 'count.10']);
skill('math.sub.5', 'maths', 'Take away within 5', ['count.5']);
skill('math.sub.10', 'maths', 'Take away within 10', ['math.sub.5']);
skill('math.bonds.10', 'maths', 'Number bonds to 10', ['math.add.10']);
skill('math.mult', 'maths', 'Equal groups', ['math.add.10']);
skill('math.share', 'maths', 'Sharing equally', ['count.10']);
skill('math.fractions', 'maths', 'Halves and quarters', ['math.share']);
skill('math.shapes', 'maths', 'Shapes', []);
skill('math.patterns', 'maths', 'Patterns', ['math.shapes']);
skill('math.money', 'maths', 'Money', ['count.10']);
skill('math.time', 'maths', 'Telling time', ['number.recog.12']);
skill('math.measure', 'maths', 'Longer and shorter', ['number.compare']);
skill('math.word-problems', 'maths', 'Story problems', ['math.add.10', 'math.sub.10']);
for (const w of WORDS) skill(`word.${w.id}`, 'words', w.word, [], { hidden: true });
write('skills.json', skills);

// ---------------------------------------------------------------- worlds
const worlds = [
  { id: 'alphabet', name: 'Alphabet Kingdom', color: '#f6c945', icon: 'crown', unlock: [] },
  { id: 'vowels', name: 'Vowel Valley', color: '#8fd16a', icon: 'flower', unlock: ['letter.upper.a', 'letter.upper.e', 'letter.upper.i'] },
  { id: 'phonics', name: 'Phonics Forest', color: '#4caf6a', icon: 'tree', unlock: ['letter.sound.s', 'letter.sound.a'] },
  { id: 'syllables', name: 'Syllable Island', color: '#57c4c9', icon: 'palm', unlock: ['phonics.begin'] },
  { id: 'words', name: 'Word Village', color: '#f39a4a', icon: 'house', unlock: ['phonics.begin'] },
  { id: 'spelling', name: 'Spelling Castle', color: '#b48be0', icon: 'castle', unlock: ['phonics.blend.cvc'] },
  { id: 'reading', name: 'Reading Adventure', color: '#ef7b7b', icon: 'book', unlock: ['word.cvc'] },
  { id: 'numbers', name: 'Number Kingdom', color: '#5aa0e6', icon: 'seven', unlock: [] },
  { id: 'maths', name: 'Mathematics Mountain', color: '#7d8cf0', icon: 'mountain', unlock: ['count.5'] }
];
write('worlds.json', worlds);

// ---------------------------------------------------------------- lessons
// Each lesson is a pure data record. The game engine looks up its gameType,
// builds questions from params + the content library, and scores them with
// the scoring and mastery rules listed here.
const lessons = [];
const HINTS = {
  default: ['replay', 'audio-cue', 'highlight', 'demonstrate'],
  sound: ['replay', 'sound', 'highlight', 'demonstrate'],
  count: ['replay', 'count-aloud', 'highlight', 'demonstrate']
};
const lesson = (o) => lessons.push({
  difficulty: 1, hints: HINTS.default, questions: 6,
  scoring: { firstTry: 3, secondTry: 2, assisted: 1, stars: [0.5, 0.75, 0.9] },
  mastery: { threshold: 0.8, minIndependent: 4, minSessions: 2 },
  accessibility: { narration: true, largeTargets: true, reducedMotionSafe: true },
  prerequisites: [], ...o
});
const order = 'samtipnckedgohrbfluljwvxyzq'.split('').filter((c, i, a) => a.indexOf(c) === i);
order.forEach((l, i) => {
  const L = l.toUpperCase();
  const pre = i === 0 ? [] : [`letter.upper.${order[i - 1]}`];
  lesson({ id: `alpha-${l}-meet`, world: 'alphabet', subject: 'literacy', title: `Meet ${L} ${l}`, objective: `Know the name, shape and sound of ${L} and ${l}.`, gameType: 'letter-intro', params: { letter: l }, targetSkills: [`letter.upper.${l}`, `letter.lower.${l}`], prerequisites: pre, audio: `This is ${L}. Little ${l}.`, questions: 3, difficulty: 1 });
  lesson({ id: `alpha-${l}-balloons`, world: 'alphabet', subject: 'literacy', title: `${L} balloons`, objective: `Find ${l} among other letters in random places.`, gameType: 'balloon-pop', params: { letter: l, mixCase: i > 3 }, targetSkills: [`letter.lower.${l}`, `letter.upper.${l}`], prerequisites: [`letter.upper.${l}`], audio: `Pop every balloon with ${L}.`, questions: 3 });
  lesson({ id: `alpha-${l}-trace`, world: 'alphabet', subject: 'literacy', title: `Write ${l}`, objective: `Form the letter ${l} with the right strokes.`, gameType: 'tracing', params: { glyph: l }, targetSkills: [`letter.trace.${l}`], prerequisites: [`letter.lower.${l}`], audio: `Trace the letter ${l}.`, questions: 2 });
  lesson({ id: `alpha-${l}-hunt`, world: 'alphabet', subject: 'literacy', title: `${L} treasure hunt`, objective: `Find objects whose names begin with ${l}.`, gameType: 'treasure-hunt', params: { letter: l }, targetSkills: [`letter.sound.${l}`], prerequisites: [`letter.lower.${l}`], audio: `Find something that begins with ${L}.`, questions: 3, hints: HINTS.sound });
});
lesson({ id: 'alpha-case-match', world: 'alphabet', subject: 'literacy', title: 'Big and small', objective: 'Match uppercase letters to lowercase letters.', gameType: 'case-match', params: {}, targetSkills: ['alphabet.case-match'], prerequisites: ['letter.upper.a', 'letter.upper.m', 'letter.upper.s'], audio: 'Match each big letter with its small letter.', questions: 2 });
lesson({ id: 'alpha-random', world: 'alphabet', subject: 'literacy', title: 'Letter detective', objective: 'Identify letters in random order, in different fonts.', gameType: 'letter-find', params: {}, targetSkills: [], prerequisites: ['letter.upper.a', 'letter.upper.t'], audio: 'Touch the letter.', questions: 8, difficulty: 2 });
for (const pair of ['b-d', 'p-q', 'm-n', 'i-l']) {
  const [a, b] = pair.split('-');
  lesson({ id: `alpha-confuse-${pair}`, world: 'alphabet', subject: 'literacy', title: `${a} or ${b}?`, objective: `Tell ${a} and ${b} apart by shape and sound.`, gameType: 'letter-find', params: { pool: [a, b], fonts: true }, targetSkills: [`letter.confusion.${pair}`], prerequisites: [`letter.lower.${a}`, `letter.lower.${b}`], audio: `Touch the letter.`, questions: 8, difficulty: 2 });
}
lesson({ id: 'vowel-identify', world: 'vowels', subject: 'literacy', title: 'Vowel friends', objective: 'Spot the vowels a, e, i, o and u among consonants.', gameType: 'balloon-pop', params: { vowels: true }, targetSkills: ['vowel.identify'], prerequisites: ['letter.lower.a'], audio: 'Pop the vowel balloons.', questions: 3 });
for (const v of 'aeiou') lesson({ id: `vowel-short-${v}`, world: 'vowels', subject: 'literacy', title: `Short ${v}`, objective: `Hear the short ${v} sound in words.`, gameType: 'sound-detective', params: { sound: v, position: 'middle' }, targetSkills: [`vowel.short.${v}`], prerequisites: [`letter.sound.${v}`], audio: `Find words with the ${v} sound.`, hints: HINTS.sound });
lesson({ id: 'vowel-rescue', world: 'vowels', subject: 'literacy', title: 'Vowel rescue', objective: 'Put the missing vowel back into a word.', gameType: 'vowel-rescue', params: {}, targetSkills: ['vowel.missing'], prerequisites: ['vowel.short.a', 'vowel.short.i'], audio: 'Which vowel is missing?', difficulty: 2, hints: HINTS.sound });
lesson({ id: 'vowel-long', world: 'vowels', subject: 'literacy', title: 'Long vowels', objective: 'Hear long vowel sounds like ai, ee, igh and oa.', gameType: 'sound-detective', params: { soundSet: ['ai', 'ee', 'igh', 'oa'], position: 'any' }, targetSkills: ['vowel.long'], prerequisites: ['vowel.short.a', 'vowel.short.i', 'vowel.short.o'], audio: 'Find the long sound.', difficulty: 3, hints: HINTS.sound });
lesson({ id: 'phon-begin', world: 'phonics', subject: 'literacy', title: 'First sounds', objective: 'Find objects by their beginning sound.', gameType: 'sound-detective', params: { position: 'begin' }, targetSkills: ['phonics.begin'], prerequisites: ['letter.sound.s', 'letter.sound.m'], audio: 'Tap everything that begins with this sound.', hints: HINTS.sound });
lesson({ id: 'phon-end', world: 'phonics', subject: 'literacy', title: 'Last sounds', objective: 'Find objects by their ending sound.', gameType: 'sound-detective', params: { position: 'end' }, targetSkills: ['phonics.end'], prerequisites: ['phonics.begin'], audio: 'Tap everything that ends with this sound.', hints: HINTS.sound, difficulty: 2 });
lesson({ id: 'phon-blend', world: 'phonics', subject: 'literacy', title: 'Sound blocks', objective: 'Blend individual sounds to make a word.', gameType: 'word-blocks', params: { pattern: 'cvc' }, targetSkills: ['phonics.blend.cvc'], prerequisites: ['phonics.begin', 'vowel.short.a'], audio: 'Listen to the sounds. What is the word?', hints: HINTS.sound, difficulty: 2 });
lesson({ id: 'phon-segment', world: 'phonics', subject: 'literacy', title: 'Sound splitter', objective: 'Break a word into its sounds.', gameType: 'spelling-puzzle', params: { pattern: 'cvc', mode: 'sounds' }, targetSkills: ['phonics.segment'], prerequisites: ['phonics.blend.cvc'], audio: 'Build the word sound by sound.', hints: HINTS.sound, difficulty: 2 });
lesson({ id: 'phon-digraph', world: 'phonics', subject: 'literacy', title: 'Two letters, one sound', objective: 'Hear and read sh, ch, th and wh.', gameType: 'sound-detective', params: { soundSet: ['sh', 'ch', 'th', 'wh'], position: 'any' }, targetSkills: ['phonics.digraph'], prerequisites: ['phonics.blend.cvc'], audio: 'Find the sound.', hints: HINTS.sound, difficulty: 3 });
lesson({ id: 'phon-say', world: 'phonics', subject: 'literacy', title: 'Say it!', objective: 'Practise saying object names out loud.', gameType: 'pronunciation', params: {}, targetSkills: ['word.vocab'], prerequisites: [], audio: 'Say the name of the picture.', questions: 5 });
lesson({ id: 'syl-clap', world: 'syllables', subject: 'literacy', title: 'Clap the beats', objective: 'Clap and count the syllables in a word.', gameType: 'syllable-clap', params: { max: 4 }, targetSkills: ['syllable.count'], prerequisites: ['phonics.begin'], audio: 'Listen and clap the beats.' });
lesson({ id: 'syl-hunt', world: 'syllables', subject: 'literacy', title: 'Beat hunt', objective: 'Find objects with a given number of syllables.', gameType: 'treasure-hunt', params: { syllables: true }, targetSkills: ['syllable.count'], prerequisites: ['syllable.count'], audio: 'Find the object with this many beats.', questions: 4, difficulty: 2 });
lesson({ id: 'syl-train', world: 'syllables', subject: 'literacy', title: 'Syllable train', objective: 'Put syllables in order to make a word.', gameType: 'syllable-train', params: {}, targetSkills: ['syllable.build'], prerequisites: ['syllable.count'], audio: 'Put the train cars in order.', difficulty: 2 });
lesson({ id: 'word-tap', world: 'words', subject: 'literacy', title: 'Explore the village', objective: 'Tap objects to hear and see their names.', gameType: 'object-hunt', params: { scene: 'village' }, targetSkills: ['word.vocab'], prerequisites: [], audio: 'Touch the object.', questions: 6 });
lesson({ id: 'word-cvc-read', world: 'words', subject: 'literacy', title: 'Read and find', objective: 'Read a three-letter word and find its picture.', gameType: 'word-read', params: { pattern: 'cvc' }, targetSkills: ['word.cvc'], prerequisites: ['phonics.blend.cvc'], audio: 'Read the word. Find the picture.', difficulty: 2 });
lesson({ id: 'word-memory', world: 'words', subject: 'literacy', title: 'Memory cards', objective: 'Match pictures with their words.', gameType: 'memory-cards', params: {}, targetSkills: ['word.cvc'], prerequisites: ['word.cvc'], audio: 'Find the pairs.', questions: 1, difficulty: 2 });
lesson({ id: 'word-sight', world: 'words', subject: 'literacy', title: 'Sight word stars', objective: 'Recognise common sight words.', gameType: 'sight-words', params: {}, targetSkills: ['word.sight'], prerequisites: ['word.cvc'], audio: 'Touch the word.', difficulty: 2 });
lesson({ id: 'word-longer', world: 'words', subject: 'literacy', title: 'Bigger words', objective: 'Read four and five letter words.', gameType: 'word-read', params: { minLen: 4 }, targetSkills: ['word.longer'], prerequisites: ['word.cvc', 'phonics.digraph'], audio: 'Read the word. Find the picture.', difficulty: 3 });
lesson({ id: 'spell-missing', world: 'spelling', subject: 'literacy', title: 'Missing letter', objective: 'Fill in the missing first or last letter.', gameType: 'missing-letter', params: {}, targetSkills: ['spell.missing'], prerequisites: ['phonics.begin'], audio: 'Which letter is missing?', hints: HINTS.sound });
lesson({ id: 'spell-cvc', world: 'spelling', subject: 'literacy', title: 'Spelling puzzle', objective: 'Spell three-letter words by dragging letters.', gameType: 'spelling-puzzle', params: { pattern: 'cvc' }, targetSkills: ['spell.cvc'], prerequisites: ['phonics.segment'], audio: 'Spell the word.', hints: HINTS.sound, difficulty: 2 });
lesson({ id: 'spell-longer', world: 'spelling', subject: 'literacy', title: 'Castle words', objective: 'Spell longer words with fewer hints.', gameType: 'spelling-puzzle', params: { minLen: 4 }, targetSkills: ['spell.longer'], prerequisites: ['spell.cvc'], audio: 'Spell the word.', hints: HINTS.sound, difficulty: 3 });
lesson({ id: 'spell-fix', world: 'spelling', subject: 'literacy', title: 'Fix it!', objective: 'Find the correctly spelled word.', gameType: 'spell-fix', params: {}, targetSkills: ['spell.correct'], prerequisites: ['spell.cvc'], audio: 'Which one is spelled right?', difficulty: 3 });
for (const s of ['aminata-market', 'sorie-kite', 'rain-village', 'kadie-shells', 'musa-school']) {
  lesson({ id: `read-${s}`, world: 'reading', subject: 'literacy', title: 'Story time', objective: 'Read along, then answer questions about the story.', gameType: 'story', params: { story: s }, targetSkills: ['read.sentence', 'read.comprehension'], prerequisites: ['word.cvc'], audio: 'Let us read a story.', questions: 1, difficulty: 2 });
}
lesson({ id: 'read-build', world: 'reading', subject: 'literacy', title: 'Sentence builder', objective: 'Put words in order to make a sentence.', gameType: 'sentence-builder', params: {}, targetSkills: ['read.build'], prerequisites: ['read.sentence'], audio: 'Build the sentence.', difficulty: 3 });
lesson({ id: 'read-sequence', world: 'reading', subject: 'literacy', title: 'What happened first?', objective: 'Put story pictures in order.', gameType: 'story-sequence', params: {}, targetSkills: ['read.sequence'], prerequisites: ['read.comprehension'], audio: 'Put the story in order.', questions: 2, difficulty: 3 });
for (let n = 0; n <= 10; n++) lesson({ id: `num-${n}-meet`, world: 'numbers', subject: 'maths', title: `Number ${n}`, objective: `Recognise ${n}, its name and its quantity.`, gameType: 'number-intro', params: { n }, targetSkills: [`number.recog.${n}`], prerequisites: n > 1 ? [`number.recog.${n - 1}`] : n === 0 ? ['number.recog.1'] : [], audio: `This is ${n}.`, questions: 2 });
lesson({ id: 'num-fishing', world: 'numbers', subject: 'maths', title: 'Number fishing', objective: 'Recognise numbers in random order.', gameType: 'number-fishing', params: { max: 10 }, targetSkills: [], prerequisites: ['number.recog.3'], audio: 'Catch the fish with the number.', questions: 4 });
lesson({ id: 'num-fishing-20', world: 'numbers', subject: 'maths', title: 'Deep sea numbers', objective: 'Recognise numbers to 20, including 12 and 21.', gameType: 'number-fishing', params: { max: 21, focus: [12, 21, 13, 31] }, targetSkills: ['number.confusion.12-21'], prerequisites: ['number.recog.12'], audio: 'Catch the fish with the number.', questions: 4, difficulty: 3 });
lesson({ id: 'num-6-9', world: 'numbers', subject: 'maths', title: '6 or 9?', objective: 'Tell 6 and 9 apart.', gameType: 'number-find', params: { pool: [6, 9] }, targetSkills: ['number.confusion.6-9'], prerequisites: ['number.recog.6', 'number.recog.9'], audio: 'Touch the number.', questions: 8, difficulty: 2 });
for (let n = 0; n <= 9; n++) lesson({ id: `num-${n}-trace`, world: 'numbers', subject: 'maths', title: `Write ${n}`, objective: `Form the number ${n}.`, gameType: 'tracing', params: { glyph: String(n) }, targetSkills: [`number.trace.${n}`], prerequisites: [`number.recog.${n}`], audio: `Trace the number ${n}.`, questions: 2 });
lesson({ id: 'count-fruit-5', world: 'numbers', subject: 'maths', title: 'Fruit counting', objective: 'Count up to 5 objects accurately.', gameType: 'fruit-counting', params: { max: 5, scene: 'market' }, targetSkills: ['count.5'], prerequisites: [], audio: 'How many can you count?', hints: HINTS.count });
lesson({ id: 'count-fruit-10', world: 'numbers', subject: 'maths', title: 'Market counting', objective: 'Count up to 10 objects.', gameType: 'fruit-counting', params: { max: 10, scene: 'market' }, targetSkills: ['count.10'], prerequisites: ['count.5'], audio: 'How many can you count?', hints: HINTS.count, difficulty: 2 });
lesson({ id: 'count-on-20', world: 'numbers', subject: 'maths', title: 'Count to 20', objective: 'Say and continue the counting sequence to 20.', gameType: 'number-train', params: { max: 20 }, targetSkills: ['count.20'], prerequisites: ['count.10'], audio: 'Which number comes next?', difficulty: 2 });
lesson({ id: 'count-find', world: 'numbers', subject: 'maths', title: 'Find them all', objective: 'Find a given number of objects in a scene.', gameType: 'object-count-hunt', params: { max: 5 }, targetSkills: ['count.5'], prerequisites: [], audio: 'Find the objects.', hints: HINTS.count });
lesson({ id: 'num-train', world: 'numbers', subject: 'maths', title: 'Number train', objective: 'Find the missing number in a sequence.', gameType: 'number-train', params: { max: 20 }, targetSkills: ['number.sequence'], prerequisites: ['number.recog.5'], audio: 'Which number is missing from the train?' });
lesson({ id: 'num-skip', world: 'numbers', subject: 'maths', title: 'Skip counting train', objective: 'Count in twos, fives and tens.', gameType: 'number-train', params: { steps: [2, 5, 10] }, targetSkills: ['number.skip'], prerequisites: ['number.sequence'], audio: 'Which number comes next?', difficulty: 3 });
lesson({ id: 'num-compare', world: 'numbers', subject: 'maths', title: 'More or less', objective: 'Compare two groups and two numbers.', gameType: 'compare', params: {}, targetSkills: ['number.compare'], prerequisites: ['count.10'], audio: 'Which has more?', difficulty: 2 });
lesson({ id: 'num-odd-even', world: 'numbers', subject: 'maths', title: 'Odd or even', objective: 'Pair objects to see odd and even numbers.', gameType: 'odd-even', params: {}, targetSkills: ['number.odd-even'], prerequisites: ['count.20'], audio: 'Is this number odd or even?', difficulty: 3 });
lesson({ id: 'num-place', world: 'numbers', subject: 'maths', title: 'Tens and ones', objective: 'Read numbers made of tens and ones.', gameType: 'place-value', params: {}, targetSkills: ['number.place-value'], prerequisites: ['number.recog.20'], audio: 'How many tens and ones?', difficulty: 3 });
lesson({ id: 'math-add-basket', world: 'maths', subject: 'maths', title: 'Addition basket', objective: 'Add by putting more objects into a basket and counting.', gameType: 'addition-basket', params: { max: 5 }, targetSkills: ['math.add.5'], prerequisites: ['count.5'], audio: 'Put more in the basket.', hints: HINTS.count });
lesson({ id: 'math-add-10', world: 'maths', subject: 'maths', title: 'Bigger basket', objective: 'Add within 10 with objects, then with numbers.', gameType: 'addition-basket', params: { max: 10, equation: true }, targetSkills: ['math.add.10'], prerequisites: ['math.add.5'], audio: 'Put more in the basket.', hints: HINTS.count, difficulty: 2 });
lesson({ id: 'math-sub', world: 'maths', subject: 'maths', title: 'Take away', objective: 'Subtract by taking objects out of a basket.', gameType: 'subtraction', params: { max: 5 }, targetSkills: ['math.sub.5'], prerequisites: ['count.5'], audio: 'Take some out of the basket.', hints: HINTS.count });
lesson({ id: 'math-sub-10', world: 'maths', subject: 'maths', title: 'Take away more', objective: 'Subtract within 10.', gameType: 'subtraction', params: { max: 10, equation: true }, targetSkills: ['math.sub.10'], prerequisites: ['math.sub.5'], audio: 'Take some out of the basket.', hints: HINTS.count, difficulty: 2 });
lesson({ id: 'math-bonds', world: 'maths', subject: 'maths', title: 'Make ten', objective: 'Find number pairs that make 10.', gameType: 'number-bonds', params: { total: 10 }, targetSkills: ['math.bonds.10'], prerequisites: ['math.add.10'], audio: 'How many more make ten?', difficulty: 3 });
lesson({ id: 'math-mult', world: 'maths', subject: 'maths', title: 'Multiplication garden', objective: 'Understand multiplication as equal groups.', gameType: 'multiplication-garden', params: {}, targetSkills: ['math.mult'], prerequisites: ['math.add.10'], audio: 'How many flowers in the garden?', difficulty: 3, hints: HINTS.count });
lesson({ id: 'math-share', world: 'maths', subject: 'maths', title: 'Fair sharing', objective: 'Share objects equally between two children.', gameType: 'sharing', params: {}, targetSkills: ['math.share'], prerequisites: ['count.10'], audio: 'Share them fairly.', difficulty: 2, hints: HINTS.count });
lesson({ id: 'math-shapes', world: 'maths', subject: 'maths', title: 'Shape discovery', objective: 'Name circles, squares and triangles.', gameType: 'shape-discovery', params: {}, targetSkills: ['math.shapes'], prerequisites: [], audio: 'Find the shape.' });
lesson({ id: 'math-patterns', world: 'maths', subject: 'maths', title: 'What comes next?', objective: 'Continue a repeating pattern.', gameType: 'pattern', params: {}, targetSkills: ['math.patterns'], prerequisites: ['math.shapes'], audio: 'What comes next?', difficulty: 2 });
lesson({ id: 'math-shop', world: 'maths', subject: 'maths', title: 'Market shopping', objective: 'Pay the right number of coins.', gameType: 'shopping', params: {}, targetSkills: ['math.money'], prerequisites: ['count.10'], audio: 'Pay for the item with coins.', difficulty: 2, hints: HINTS.count });
lesson({ id: 'math-time', world: 'maths', subject: 'maths', title: 'What time is it?', objective: "Read o'clock times.", gameType: 'clock', params: {}, targetSkills: ['math.time'], prerequisites: ['number.recog.12'], audio: 'What time does the clock show?', difficulty: 3 });
lesson({ id: 'math-fractions', world: 'maths', subject: 'maths', title: 'Halves', objective: 'Find half of a group of objects.', gameType: 'sharing', params: { fractions: true }, targetSkills: ['math.fractions'], prerequisites: ['math.share'], audio: 'Give half to each child.', difficulty: 3, hints: HINTS.count });
lesson({ id: 'math-measure', world: 'maths', subject: 'maths', title: 'Long and short', objective: 'Compare lengths.', gameType: 'measure', params: {}, targetSkills: ['math.measure'], prerequisites: ['number.compare'], audio: 'Which one is longer?', difficulty: 2 });
lesson({ id: 'math-story', world: 'maths', subject: 'maths', title: 'Story sums', objective: 'Solve everyday word problems.', gameType: 'word-problem', params: {}, targetSkills: ['math.word-problems'], prerequisites: ['math.add.10', 'math.sub.10'], audio: 'Listen to the story.', difficulty: 3, hints: HINTS.count });
lesson({ id: 'mixed-mastery', world: 'maths', subject: 'mixed', title: 'Mastery challenge', objective: 'Mixed practice across everything learned so far.', gameType: 'mixed', params: {}, targetSkills: [], prerequisites: ['count.5', 'letter.upper.s'], audio: 'A mix of everything!', questions: 8, difficulty: 2 });
write('lessons.json', lessons);

console.log(`content: ${PHONEMES.length} phonemes, ${LETTERS.length} letters, ${WORDS.length} words, ${sceneList.length} scenes, ${skills.length} skills, ${lessons.length} lessons`);
