// The question model shared by every mini-game. A generator turns a lesson
// definition into Questions; an interaction component renders one and reports
// what the child chose; the lesson runner grades, gives hints and records.

export type Visual =
  | { type: 'art'; value: string; label?: string; count?: number }
  | { type: 'letter'; value: string; font?: string }
  | { type: 'number'; value: number | string; font?: string }
  | { type: 'text'; value: string; big?: boolean }
  | { type: 'dots'; value: number; art?: string }
  | { type: 'clock'; value: number }
  | { type: 'bar'; value: number; color?: string }
  | { type: 'groups'; groups: number; each: number; art: string }
  | { type: 'equation'; value: string }
  | { type: 'pattern'; value: string[] }
  | { type: 'tens'; tens: number; ones: number }
  | { type: 'frame'; filled: number; size: number }
  | { type: 'train'; values: (number | null)[] };

export interface Option { id: string; visual: Visual; speak?: string }

export interface ChoiceData { kind: 'choice'; show?: Visual[]; options: Option[]; answer: string; layout?: 'row' | 'grid' }

export interface PlacedObject { uid: string; art: string; word: string; slot: number; inContainer?: string; label?: string }
export type SceneTask =
  | { type: 'tap'; targets: string[] }
  | { type: 'tapAll'; targets: string[] }
  | { type: 'tapCount'; candidates: string[]; count: number }
  | { type: 'dragInto'; container: string; candidates: string[]; count: number }
  | { type: 'dragOut'; container: string; count: number }
  | { type: 'share'; containers: [string, string]; total: number };
export interface SceneData { kind: 'scene'; sceneId: string; objects: PlacedObject[]; task: SceneTask; equation?: string; showContainers?: string[] }

export interface ArcadeData { kind: 'arcade'; mode: 'balloons' | 'fish'; items: { uid: string; label: string; correct: boolean; font?: string }[]; needed: number }

export interface Tile { id: string; label: string; speak?: string; art?: string }
export interface ArrangeData {
  kind: 'arrange'; tiles: Tile[]; answer: string[]; picture?: string; fixed?: (string | null)[];
  style: 'letters' | 'sounds' | 'words' | 'train' | 'pictures'; showGhost?: boolean
}

export interface PairsData { kind: 'pairs'; pairs: { key: string; a: Visual; b: Visual }[]; memory: boolean }
export interface TraceData { kind: 'trace'; glyph: string }
export interface ClapData { kind: 'clap'; word: string; syllables: string[] }
export interface SpeakData { kind: 'speak'; word: string; fallback: ChoiceData }
export interface StoryData { kind: 'story'; storyId: string }
export interface IntroData { kind: 'intro'; letter?: string; number?: number; follow: ChoiceData }

export type QuestionData = ChoiceData | SceneData | ArcadeData | ArrangeData | PairsData | TraceData | ClapData | SpeakData | StoryData | IntroData;

export interface Question {
  id: string;
  lessonId: string;
  gameType: string;
  skillIds: string[];
  /** spoken instruction */
  prompt: string;
  /** visible instruction when the spoken one would give the answer away */
  display?: string;
  /** a very short visual cue, never needed to understand the task */
  cue?: string;
  /** phoneme ids to play as a sound hint, or a word to say */
  soundHint?: { phonemes?: string[]; say?: string };
  data: QuestionData;
  /** options count, used for guess detection */
  optionCount: number;
  /** regenerate a similar question to revisit later in the session */
  similar?: () => Question;
  /** when set the runner hides hints until the child has had a free try */
  check?: boolean;
}

export interface Result {
  correct: boolean;
  chose?: string;
  /** for multi-part answers like spelling, how close the child got (0..1) */
  partial?: number;
}
