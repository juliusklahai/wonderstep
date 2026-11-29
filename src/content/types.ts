// Types for the shared content library in /content. The same JSON files are
// meant to be read by the Android app, so keep these in step with
// docs/CONTENT_SPEC.md.
export interface Phoneme { id: string; ipa: string; example: string; continuous: boolean; say: string; audio: string }
export interface Letter { upper: string; lower: string; name: string; vowel: boolean; sound: string; keyword: string; confusables: string[] }
export interface Word {
  id: string; word: string; graphemes: string[]; phonemes: string[]; syllables: string[];
  category: string; level: number; decodable: boolean; pattern?: 'cvc'; art: string
}
export interface Slot { x: number; y: number; size: number }
export interface Container { id: string; art: string; x: number; y: number; w: number; h: number; label: string }
export interface SceneObjectDef { id: string; word: string; art: string; hit: number; animation: string; sound: string; a11y: string }
export interface SceneDef {
  id: string; name: string; background: string; stage: { width: number; height: number };
  slots: Slot[]; containers: Container[]; objects: SceneObjectDef[]
}
export interface StoryPage { text: string; art: string[] }
export interface Story {
  id: string; title: string; level: number; scene: string; pages: StoryPage[];
  questions: { q: string; options: string[]; answer: string }[]; sequence: number[]
}
export type SkillArea = 'alphabet' | 'vowels' | 'phonics' | 'syllables' | 'words' | 'spelling' | 'reading' | 'numbers' | 'counting' | 'maths';
export interface Skill { id: string; area: SkillArea; label: string; prereqs: string[]; hidden?: boolean }
export interface World { id: string; name: string; color: string; icon: string; unlock: string[] }
export type HintStep = 'replay' | 'audio-cue' | 'sound' | 'count-aloud' | 'highlight' | 'demonstrate';
export interface Lesson {
  id: string; world: string; subject: 'literacy' | 'maths' | 'mixed'; title: string; objective: string;
  gameType: string; params: Record<string, any>; targetSkills: string[]; prerequisites: string[];
  audio: string; questions: number; difficulty: number; hints: HintStep[];
  scoring: { firstTry: number; secondTry: number; assisted: number; stars: number[] };
  mastery: { threshold: number; minIndependent: number; minSessions: number };
  accessibility: { narration: boolean; largeTargets: boolean; reducedMotionSafe: boolean };
}
