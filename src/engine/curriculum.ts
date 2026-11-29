// Curriculum logic: which lessons and worlds are open, what to learn next and
// how to build a balanced daily session. All decisions come from mastery
// records, never from points.
import { LESSONS, SKILLS, WORLDS, lessonById, skillById } from '../content';
import type { Lesson, World } from '../content';
import { isDue, isSecure, recentAccuracy, topConfusions, type SkillRecord, type SkillStatus } from './mastery';
import type { Rng } from './rng';

export type Records = Record<string, SkillRecord>;
export const st = (records: Records, id: string): SkillStatus => records[id]?.status ?? 'not_introduced';

/**
 * A prerequisite is met once the child has shown they can do it at least
 * sometimes on their own. Worlds need more: secure (practising or better).
 */
export function prerequisiteReady(records: Records, id: string): boolean {
  const r = records[id];
  if (!r) return false;
  return isSecure(r.status) || r.history.some((a) => a.independent);
}
export function prerequisitesMet(lesson: Lesson, records: Records): boolean {
  return lesson.prerequisites.every((p) => prerequisiteReady(records, p));
}

export function worldUnlocked(world: World, records: Records): boolean {
  return world.unlock.every((s) => isSecure(st(records, s)));
}

export type LessonState = 'locked' | 'new' | 'learning' | 'mastered';
export function lessonState(lesson: Lesson, records: Records): LessonState {
  const world = WORLDS.find((w) => w.id === lesson.world);
  if ((world && !worldUnlocked(world, records)) || !prerequisitesMet(lesson, records)) return 'locked';
  if (lesson.targetSkills.length === 0) return 'learning';
  const s = lesson.targetSkills.map((id) => st(records, id));
  if (s.every((x) => x === 'mastered')) return 'mastered';
  if (s.every((x) => x === 'not_introduced')) return 'new';
  return 'learning';
}

export function worldProgress(worldId: string, records: Records) {
  const skills = new Set(LESSONS.filter((l) => l.world === worldId).flatMap((l) => l.targetSkills));
  const list = [...skills];
  const mastered = list.filter((s) => st(records, s) === 'mastered').length;
  const started = list.filter((s) => st(records, s) !== 'not_introduced').length;
  return { total: list.length, mastered, started, pct: list.length ? mastered / list.length : 0 };
}

const LITERACY_WORLDS = ['alphabet', 'vowels', 'phonics', 'syllables', 'words', 'spelling', 'reading'];
const MATHS_WORLDS = ['numbers', 'maths'];

/** Next new lesson in curriculum order on a track whose prerequisites are met. */
export function nextNewLesson(records: Records, track: 'literacy' | 'maths', exclude: Set<string> = new Set()): Lesson | undefined {
  const worlds = track === 'literacy' ? LITERACY_WORLDS : MATHS_WORLDS;
  for (const w of worlds) {
    for (const l of LESSONS.filter((x) => x.world === w)) {
      if (exclude.has(l.id)) continue;
      if (lessonState(l, records) === 'new') return l;
    }
  }
  return undefined;
}

/** Lessons that practise a given skill, best first. */
export function lessonsForSkill(skillId: string, records: Records): Lesson[] {
  const direct = LESSONS.filter((l) => l.targetSkills.includes(skillId) && lessonState(l, records) !== 'locked' && l.gameType !== 'letter-intro' && l.gameType !== 'number-intro');
  if (direct.length) return direct;
  // Letter and number recognition are drilled in random order through the
  // finder games, so a child who only knows the alphabet song still has to
  // recognise each letter on its own.
  const m = skillId.match(/^letter\.(upper|lower|sound)\.(\w)$/);
  if (m) return LESSONS.filter((l) => l.id === `alpha-${m[2]}-balloons` || l.id === 'alpha-random' || l.id === `alpha-${m[2]}-hunt`);
  const n = skillId.match(/^number\.recog\.(\d+)$/);
  if (n) return LESSONS.filter((l) => l.id === 'num-fishing' || l.id === `num-${n[1]}-meet`);
  return [];
}

export interface SessionItem {
  segment: 'warmup' | 'revision' | 'new' | 'adventure' | 'practice' | 'check' | 'assigned';
  lessonId: string;
  questions: number;
  params?: Record<string, unknown>;
  check?: boolean;
  reason: string;
}

export interface SessionPlan { minutes: number; items: SessionItem[] }

const ADVENTURE_TYPES = ['treasure-hunt', 'sound-detective', 'object-hunt', 'fruit-counting', 'addition-basket', 'subtraction', 'sharing', 'object-count-hunt', 'shopping', 'shape-discovery'];
const CONFUSION_LESSON: Record<string, string> = { 'b-d': 'alpha-confuse-b-d', 'd-b': 'alpha-confuse-b-d', 'p-q': 'alpha-confuse-p-q', 'q-p': 'alpha-confuse-p-q', 'm-n': 'alpha-confuse-m-n', 'n-m': 'alpha-confuse-m-n', 'i-l': 'alpha-confuse-i-l', 'l-i': 'alpha-confuse-i-l', '6-9': 'num-6-9', '9-6': 'num-6-9' };

/** Skills the child keeps confusing, as targeted practice lessons. */
export function confusionLessons(records: Records): { lessonId: string; pair: string }[] {
  const out: { lessonId: string; pair: string }[] = [];
  for (const r of Object.values(records)) {
    const m = r.id.match(/^(letter\.(?:lower|upper)\.(\w)|number\.recog\.(\d))$/);
    if (!m) continue;
    const own = (m[2] ?? m[3]).toLowerCase();
    for (const other of topConfusions(r)) {
      const key = `${own}-${other.toLowerCase()}`;
      const lessonId = CONFUSION_LESSON[key];
      if (lessonId && !out.some((o) => o.lessonId === lessonId)) out.push({ lessonId, pair: key });
      else if (!lessonId && own.match(/[a-z]/) && other.length === 1 && !out.some((o) => o.pair === key)) {
        out.push({ lessonId: 'alpha-random', pair: key });
      }
    }
  }
  return out;
}

/** Weak skills, most in need first. */
export function weakSkills(records: Records): SkillRecord[] {
  const rank: Record<string, number> = { needs_revision: 0, developing: 1, introduced: 2, practising: 3 };
  return Object.values(records)
    .filter((r) => r.status in rank && !skillById.get(r.id)?.hidden)
    .sort((a, b) => rank[a.status] - rank[b.status] || recentAccuracy(a) - recentAccuracy(b));
}

export interface PlanInput {
  records: Records;
  minutes: 5 | 10 | 15 | 20;
  rng: Rng;
  now?: number;
  assigned?: string[];
  /** accuracy of the last session, to adapt the load */
  lastAccuracy?: number;
  day?: number;
}

/**
 * Builds a balanced session: warm-up, revision, one new concept, an
 * interactive adventure, targeted practice, a short mastery check, and a
 * closing celebration (handled by the UI).
 */
export function buildSession(input: PlanInput): SessionPlan {
  const { records, minutes, rng } = input;
  const now = input.now ?? Date.now();
  // About four questions a minute for young children, adjusted by how the
  // last session went.
  let budget = Math.round(minutes * 3.6);
  if (input.lastAccuracy !== undefined && input.lastAccuracy < 0.5) budget = Math.round(budget * 0.8);
  const items: SessionItem[] = [];
  const used = new Set<string>();
  const add = (segment: SessionItem['segment'], lessonId: string | undefined, questions: number, reason: string, extra: Partial<SessionItem> = {}) => {
    if (!lessonId || used.has(lessonId) || budget <= 0) return false;
    const lesson = lessonById.get(lessonId);
    if (!lesson) return false;
    const n = Math.max(1, Math.min(questions, budget));
    items.push({ segment, lessonId, questions: n, reason, ...extra });
    used.add(lessonId);
    budget -= n;
    return true;
  };

  const touched = Object.values(records).filter((r) => r.total > 0);
  const isNewChild = touched.length === 0;

  // 1. Warm-up: something the child already does well.
  const strong = touched.filter((r) => r.status === 'mastered' || (r.status === 'practising' && recentAccuracy(r) >= 0.7));
  if (strong.length) {
    const s = rng.pick(strong);
    const l = lessonsForSkill(s.id, records)[0];
    add('warmup', l?.id, 2, `Warm up with ${skillById.get(s.id)?.label ?? s.id}`);
  } else if (isNewChild) {
    add('warmup', 'word-tap', 2, 'Explore and tap objects');
  }

  // 0. Lessons a parent assigned go near the start.
  for (const id of input.assigned ?? []) {
    const l = lessonById.get(id);
    if (l && lessonState(l, records) !== 'locked') add('assigned', id, Math.min(l.questions, 6), 'Chosen by your parent');
  }

  // 2. Revision: spaced repetition reviews that are due.
  const due = touched.filter((r) => isDue(r, now) && r.status !== 'not_introduced' && !skillById.get(r.id)?.hidden).sort((a, b) => a.due - b.due);
  let revisions = 0;
  for (const r of due) {
    if (revisions >= (minutes >= 15 ? 2 : 1)) break;
    const l = lessonsForSkill(r.id, records).find((x) => !used.has(x.id));
    if (add('revision', l?.id, 3, `Review ${skillById.get(r.id)?.label ?? r.id}`)) revisions++;
  }

  // 3. One new concept (two for longer sessions), alternating tracks by day.
  const day = input.day ?? Math.floor(now / 86400000);
  const tracks: ('literacy' | 'maths')[] = day % 2 === 0 ? ['literacy', 'maths'] : ['maths', 'literacy'];
  const tooHard = input.lastAccuracy !== undefined && input.lastAccuracy < 0.5;
  const newCount = tooHard ? 1 : minutes >= 15 ? 2 : 1;
  for (let i = 0; i < newCount; i++) {
    const l = nextNewLesson(records, tracks[i % 2], used);
    if (l) add('new', l.id, l.questions, `New: ${l.title}`);
  }

  // 4. An interactive adventure in a scene.
  const adventures = LESSONS.filter((l) => ADVENTURE_TYPES.includes(l.gameType) && lessonState(l, records) !== 'locked' && !used.has(l.id));
  if (adventures.length) {
    // prefer adventures that touch skills the child is still learning
    const learning = adventures.filter((l) => lessonState(l, records) === 'learning');
    const l = rng.pick(learning.length ? learning : adventures);
    add('adventure', l.id, 3, `Adventure: ${l.title}`);
  }

  // 5. Targeted practice: confusions first, then the weakest skill.
  for (const c of confusionLessons(records).slice(0, 1)) add('practice', c.lessonId, 6, `Practise telling ${c.pair.replace('-', ' and ')} apart`, c.lessonId === 'alpha-random' ? { params: { pool: c.pair.split('-'), fonts: true } } : {});
  for (const r of weakSkills(records).slice(0, 3)) {
    const l = lessonsForSkill(r.id, records).find((x) => !used.has(x.id));
    if (add('practice', l?.id, 4, `Practise ${skillById.get(r.id)?.label ?? r.id}`)) break;
  }

  // 6. Mastery check: skills close to mastery, with hints held back.
  const nearly = touched.filter((r) => r.status === 'practising' && recentAccuracy(r) >= 0.6 && !skillById.get(r.id)?.hidden);
  if (nearly.length) {
    const r = rng.pick(nearly);
    const l = lessonsForSkill(r.id, records).find((x) => !used.has(x.id));
    add('check', l?.id, 3, `Show what you know: ${skillById.get(r.id)?.label ?? r.id}`, { check: true });
  }

  // Fill any time left with more practice or new learning.
  let guard = 0;
  while (budget > 2 && guard++ < 6) {
    const l = nextNewLesson(records, tracks[guard % 2], used);
    if (!l || !add('new', l.id, l.questions, `New: ${l.title}`)) break;
  }

  // Never leave a child with nothing to do.
  if (items.length === 0) add('new', 'alpha-s-meet', 3, 'Meet S');
  return { minutes, items };
}

export function skillsInArea(area: string) {
  return SKILLS.filter((s) => s.area === area && !s.hidden);
}
