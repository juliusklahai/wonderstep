// Rewards reward understanding, improvement and persistence, never speed or
// screen time. Nothing is random: a treasure chest always shows what it holds
// before it opens, and nothing earned is ever taken away.
import type { SkillRecord } from './mastery';

export interface Wallet { xp: number; stars: number; gems: number }
export interface QuestionOutcome { correct: boolean; attempts: number; hints: number; independent: boolean }

export function xpFor(o: QuestionOutcome): number {
  if (o.independent) return 10;
  if (o.correct && o.attempts > 1 && o.hints === 0) return 8; // kept trying and got there alone
  if (o.correct) return 5;
  return 3; // effort still counts
}

/** Stars for an activity: based on how much was done on their own. */
export function starsFor(outcomes: QuestionOutcome[], thresholds = [0.5, 0.75, 0.9]): number {
  if (!outcomes.length) return 0;
  const score = outcomes.reduce((s, o) => s + (o.independent ? 1 : o.correct ? 0.6 : 0.2), 0) / outcomes.length;
  // Everyone who finishes gets at least one star for effort.
  return Math.min(3, 1 + thresholds.filter((t) => score >= t).length);
}

export function gemsForMastery(before: Record<string, SkillRecord>, after: Record<string, SkillRecord>): string[] {
  return Object.keys(after).filter((id) => after[id].status === 'mastered' && before[id]?.status !== 'mastered');
}

export interface ShopItem { id: string; name: string; kind: 'garden' | 'outfit' | 'pet'; cost: number; art: string }
export const SHOP: ShopItem[] = [
  { id: 'flower-bed', name: 'Flower bed', kind: 'garden', cost: 3, art: 'flower' },
  { id: 'mango-tree', name: 'Mango tree', kind: 'garden', cost: 5, art: 'tree' },
  { id: 'drum', name: 'Talking drum', kind: 'garden', cost: 4, art: 'drum' },
  { id: 'kite', name: 'Kite', kind: 'garden', cost: 4, art: 'kite' },
  { id: 'umbrella', name: 'Shade umbrella', kind: 'garden', cost: 6, art: 'umbrella' },
  { id: 'butterfly', name: 'Butterflies', kind: 'garden', cost: 6, art: 'butterfly' },
  { id: 'bucket', name: 'Water bucket', kind: 'garden', cost: 3, art: 'bucket' },
  { id: 'lamp', name: 'Lantern', kind: 'garden', cost: 5, art: 'lamp' },
  { id: 'hat-sun', name: 'Sun hat', kind: 'outfit', cost: 4, art: 'hat' },
  { id: 'cap-blue', name: 'Explorer cap', kind: 'outfit', cost: 4, art: 'cap' },
  { id: 'crown', name: 'Reading crown', kind: 'outfit', cost: 10, art: 'crown' },
  { id: 'scarf', name: 'Kente-style scarf', kind: 'outfit', cost: 8, art: 'scarf' },
  { id: 'pet-chick', name: 'Chick friend', kind: 'pet', cost: 6, art: 'chick' },
  { id: 'pet-goat', name: 'Goat friend', kind: 'pet', cost: 8, art: 'goat' },
  { id: 'pet-cat', name: 'Cat friend', kind: 'pet', cost: 8, art: 'cat' }
];

export interface Badge { id: string; name: string; desc: string; test: (s: BadgeStats) => boolean }
export interface BadgeStats { mastered: string[]; sessions: number; persistence: number; daysThisWeek: number; storiesRead: number; improved: number }
export const BADGES: Badge[] = [
  { id: 'first-steps', name: 'First Steps', desc: 'Finished your first adventure', test: (s) => s.sessions >= 1 },
  { id: 'keep-trying', name: 'Never Give Up', desc: 'Got 10 answers right after trying again', test: (s) => s.persistence >= 10 },
  { id: 'letter-5', name: 'Letter Explorer', desc: 'Mastered 5 letters', test: (s) => s.mastered.filter((m) => m.startsWith('letter.lower.')).length >= 5 },
  { id: 'letter-26', name: 'Alphabet Champion', desc: 'Mastered all 26 small letters', test: (s) => s.mastered.filter((m) => m.startsWith('letter.lower.')).length >= 26 },
  { id: 'sound-5', name: 'Sound Detective', desc: 'Mastered 5 letter sounds', test: (s) => s.mastered.filter((m) => m.startsWith('letter.sound.')).length >= 5 },
  { id: 'blender', name: 'Word Blender', desc: 'Mastered blending sounds', test: (s) => s.mastered.includes('phonics.blend.cvc') },
  { id: 'reader', name: 'Story Reader', desc: 'Read 3 stories', test: (s) => s.storiesRead >= 3 },
  { id: 'counter', name: 'Super Counter', desc: 'Mastered counting to 10', test: (s) => s.mastered.includes('count.10') },
  { id: 'adder', name: 'Basket Master', desc: 'Mastered adding within 10', test: (s) => s.mastered.includes('math.add.10') },
  { id: 'sharer', name: 'Fair Sharer', desc: 'Mastered sharing equally', test: (s) => s.mastered.includes('math.share') },
  { id: 'week-3', name: 'Happy Learner', desc: 'Learned on 3 days this week', test: (s) => s.daysThisWeek >= 3 },
  { id: 'improver', name: 'Growing Strong', desc: 'Improved 5 tricky skills', test: (s) => s.improved >= 5 }
];

/** Chest contents are fixed by effort and always shown: no chance involved. */
export function chestFor(questions: number, independent: number): { gems: number; stars: number } {
  return { gems: 1 + Math.floor(independent / 5), stars: Math.max(1, Math.round(questions / 4)) };
}
