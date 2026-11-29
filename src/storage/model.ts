import type { SkillRecord } from '../engine/mastery';
import type { Wallet } from '../engine/rewards';
import { all, del, get, put } from './db';

export interface Profile {
  id: string;
  name: string;
  age: number;
  color: string;
  minutes: 5 | 10 | 15 | 20;
  startLevel: 'new' | 'some' | 'reading';
  createdAt: number;
  assessed: boolean;
  wallet: Wallet;
  owned: string[];
  garden: { item: string; x: number; y: number }[];
  outfit?: string;
  pet?: string;
  badges: string[];
  assigned: string[];
  storiesRead: string[];
  persistence: number;
  improved: number;
  lastAccuracy?: number;
  certificates: string[];
}

export interface SessionLog {
  id: string;
  profileId: string;
  start: number;
  end: number;
  activeMs: number;
  questions: number;
  independent: number;
  assisted: number;
  correct: number;
  skills: string[];
  mastered: string[];
  kind: 'daily' | 'free' | 'assessment';
}

export interface Settings {
  pinHash?: string;
  narrationRate: number;
  voiceOn: boolean;
  musicVolume: number;
  sfxVolume: number;
  reducedMotion: boolean;
  leftHanded: boolean;
  micEnabled: boolean;
  highContrast: boolean;
  activeProfile?: string;
}

export const DEFAULT_SETTINGS: Settings = {
  narrationRate: 0.9, voiceOn: true, musicVolume: 0.25, sfxVolume: 0.7,
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  leftHanded: false, micEnabled: false, highContrast: false
};

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function newProfile(name: string, age: number, minutes: Profile['minutes'], startLevel: Profile['startLevel'], color: string): Profile {
  return {
    id: newId(), name, age, color, minutes, startLevel, createdAt: Date.now(), assessed: false,
    wallet: { xp: 0, stars: 0, gems: 0 }, owned: [], garden: [], badges: [], assigned: [], storiesRead: [],
    persistence: 0, improved: 0, certificates: []
  };
}

export const loadSettings = async () => ({ ...DEFAULT_SETTINGS, ...((await get<Settings>('settings', 'app')) ?? {}) });
export const saveSettings = (s: Settings) => put('settings', 'app', s);
export const loadProfiles = () => all<Profile>('profiles');
export const saveProfile = (p: Profile) => put('profiles', p.id, p);
export const loadRecords = async (profileId: string) => (await get<Record<string, SkillRecord>>('progress', profileId)) ?? {};
export const saveRecords = (profileId: string, r: Record<string, SkillRecord>) => put('progress', profileId, r);
export const saveSession = (s: SessionLog) => put('sessions', s.id, s);
export const loadSessions = async (profileId: string) => (await all<SessionLog>('sessions')).filter((s) => s.profileId === profileId).sort((a, b) => a.start - b.start);

/** Parent-controlled deletion: removes the profile and every record about the child. */
export async function deleteProfile(profileId: string) {
  await del('profiles', profileId);
  await del('progress', profileId);
  for (const s of await all<SessionLog>('sessions')) if (s.profileId === profileId) await del('sessions', s.id);
}

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`wondersteps:${pin}`);
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 0; for (const b of data) h = (h * 31 + b) | 0; return String(h);
}
