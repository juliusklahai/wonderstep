import phonemesJson from '../../content/phonemes.json';
import lettersJson from '../../content/letters.json';
import wordsJson from '../../content/words.json';
import scenesJson from '../../content/scenes.json';
import storiesJson from '../../content/stories.json';
import skillsJson from '../../content/skills.json';
import worldsJson from '../../content/worlds.json';
import lessonsJson from '../../content/lessons.json';
import sightJson from '../../content/sight-words.json';
import type { Letter, Lesson, Phoneme, SceneDef, Skill, Story, Word, World } from './types';

export * from './types';
export const PHONEMES = phonemesJson as Phoneme[];
export const LETTERS = lettersJson as Letter[];
export const WORDS = wordsJson as Word[];
export const SCENES = scenesJson as SceneDef[];
export const STORIES = storiesJson as Story[];
export const SKILLS = skillsJson as Skill[];
export const WORLDS = worldsJson as World[];
export const LESSONS = lessonsJson as unknown as Lesson[];
export const SIGHT_WORDS = sightJson as string[];

const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
export const wordById = byId(WORDS);
export const sceneById = byId(SCENES);
export const lessonById = byId(LESSONS);
export const skillById = byId(SKILLS);
export const storyById = byId(STORIES);
export const phonemeById = byId(PHONEMES);
export const letterByLower = new Map(LETTERS.map((l) => [l.lower, l]));

export const word = (id: string) => {
  const w = wordById.get(id);
  if (!w) throw new Error(`Unknown word ${id}`);
  return w;
};
export const beginSound = (w: Word) => w.phonemes[0];
export const endSound = (w: Word) => w.phonemes[w.phonemes.length - 1];
export const plural = (w: string, n: number) => {
  if (n === 1) return w;
  if (/(x|s|sh|ch)$/.test(w)) return w + 'es';
  if (w === 'mango' || w === 'tomato') return w + 'es';
  return w + 's';
};
