import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setAudioPrefs } from '../audio/audio';
import { BADGES, xpFor, type BadgeStats } from '../engine/rewards';
import { newRecord, recordAttempt, type SkillRecord } from '../engine/mastery';
import type { Question } from '../engine/types';
import {
  deleteProfile, loadProfiles, loadRecords, loadSessions, loadSettings, newId, saveProfile, saveRecords, saveSession, saveSettings,
  type Profile, type SessionLog, type Settings
} from '../storage/model';

export type Screen =
  | { name: 'home' }
  | { name: 'setup' }
  | { name: 'assessment' }
  | { name: 'map' }
  | { name: 'world'; world: string }
  | { name: 'session' }
  | { name: 'lesson'; lessonId: string }
  | { name: 'garden' }
  | { name: 'parent'; tab?: string }
  | { name: 'certificate'; world: string };

export interface Outcome { correct: boolean; attempts: number; hints: number; ms: number; chose?: string; independent: boolean }

interface Store {
  ready: boolean;
  screen: Screen;
  go(s: Screen): void;
  settings: Settings;
  updateSettings(p: Partial<Settings>): void;
  profiles: Profile[];
  profile: Profile | null;
  selectProfile(id: string | null): void;
  addProfile(p: Profile): Promise<void>;
  updateProfile(p: Partial<Profile> | ((p: Profile) => Partial<Profile>)): void;
  removeProfile(id: string): Promise<void>;
  records: Record<string, SkillRecord>;
  record(q: Question, o: Omit<Outcome, 'independent'>): Outcome;
  sessionId: string;
  beginSession(kind: SessionLog['kind']): void;
  endSession(): Promise<SessionLog | null>;
  newBadges: string[];
  clearBadges(): void;
  sessions: SessionLog[];
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('store missing');
  return s;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [records, setRecords] = useState<Record<string, SkillRecord>>({});
  const [sessions, setSessions] = useState<SessionLog[]>([]);
  const [newBadges, setNewBadges] = useState<string[]>([]);
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const session = useRef<SessionLog | null>(null);
  const [sessionId, setSessionId] = useState(newId());
  const lastActive = useRef(Date.now());

  useEffect(() => {
    (async () => {
      const s = await loadSettings();
      const ps = await loadProfiles();
      setSettings(s);
      setProfiles(ps);
      if (s.activeProfile && ps.some((p) => p.id === s.activeProfile)) setProfileId(s.activeProfile);
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!settings) return;
    setAudioPrefs({ rate: settings.narrationRate, voiceOn: settings.voiceOn, sfx: settings.sfxVolume, music: settings.musicVolume });
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
    document.documentElement.classList.toggle('left-handed', settings.leftHanded);
    document.documentElement.classList.toggle('high-contrast', settings.highContrast);
  }, [settings]);

  useEffect(() => {
    if (!profileId) { setRecords({}); setSessions([]); return; }
    loadRecords(profileId).then(setRecords);
    loadSessions(profileId).then(setSessions);
  }, [profileId]);

  const profile = profiles.find((p) => p.id === profileId) ?? null;

  const updateSettings = useCallback((p: Partial<Settings>) => {
    setSettings((s) => { const n = { ...(s as Settings), ...p }; saveSettings(n); return n; });
  }, []);

  const updateProfile = useCallback((p: Partial<Profile> | ((p: Profile) => Partial<Profile>)) => {
    setProfiles((ps) => ps.map((x) => {
      if (x.id !== profileId) return x;
      const n = { ...x, ...(typeof p === 'function' ? p(x) : p) };
      saveProfile(n);
      return n;
    }));
  }, [profileId]);

  const selectProfile = useCallback((id: string | null) => {
    setProfileId(id);
    updateSettings({ activeProfile: id ?? undefined });
  }, [updateSettings]);

  const addProfile = useCallback(async (p: Profile) => {
    await saveProfile(p);
    setProfiles((ps) => [...ps, p]);
    setProfileId(p.id);
    updateSettings({ activeProfile: p.id });
  }, [updateSettings]);

  const removeProfile = useCallback(async (id: string) => {
    await deleteProfile(id);
    setProfiles((ps) => ps.filter((p) => p.id !== id));
    if (profileId === id) { setProfileId(null); updateSettings({ activeProfile: undefined }); }
  }, [profileId, updateSettings]);

  const record = useCallback((q: Question, o: Omit<Outcome, 'independent'>): Outcome => {
    const now = Date.now();
    let independent = false;
    const next = { ...recordsRef.current };
    for (const id of new Set(q.skillIds)) {
      const prev = next[id] ?? newRecord(id, now);
      const r = recordAttempt(prev, { t: now, session: sessionId, correct: o.correct, attempts: o.attempts, hints: o.hints, ms: o.ms, chose: o.chose }, { options: q.optionCount });
      independent = !!r.history[r.history.length - 1].independent;
      if (prev.status === 'needs_revision' || prev.status === 'developing') if (r.status === 'practising' || r.status === 'mastered') session.current && (session.current as any).improved++;
      next[id] = r;
    }
    if (!q.skillIds.length) independent = o.correct && o.attempts === 1 && o.hints === 0;
    recordsRef.current = next;
    setRecords(next);
    if (profileId) saveRecords(profileId, next);
    const out = { ...o, independent };
    // active learning time: count gaps under two minutes only
    const gap = now - lastActive.current;
    lastActive.current = now;
    if (session.current) {
      const s = session.current;
      if (gap < 120000) s.activeMs += gap;
      s.questions++;
      if (o.correct) s.correct++;
      if (independent) s.independent++; else if (o.correct) s.assisted++;
      q.skillIds.forEach((id) => { if (!s.skills.includes(id)) s.skills.push(id); });
    }
    updateProfile((p) => ({ wallet: { ...p.wallet, xp: p.wallet.xp + xpFor(out) }, persistence: p.persistence + (o.correct && o.attempts > 1 && o.hints === 0 ? 1 : 0) }));
    return out;
  }, [sessionId, profileId, updateProfile]);

  const beginSession = useCallback((kind: SessionLog['kind']) => {
    const id = newId();
    setSessionId(id);
    lastActive.current = Date.now();
    session.current = { id, profileId: profileId ?? '', start: Date.now(), end: 0, activeMs: 0, questions: 0, independent: 0, assisted: 0, correct: 0, skills: [], mastered: [], kind };
    (session.current as any).improved = 0;
    (session.current as any).startRecords = recordsRef.current;
  }, [profileId]);

  const endSession = useCallback(async () => {
    const s = session.current;
    session.current = null;
    if (!s || !profile) return null;
    s.end = Date.now();
    const before: Record<string, SkillRecord> = (s as any).startRecords ?? {};
    const improved: number = (s as any).improved ?? 0;
    delete (s as any).startRecords; delete (s as any).improved;
    s.mastered = Object.keys(recordsRef.current).filter((id) => recordsRef.current[id].status === 'mastered' && before[id]?.status !== 'mastered');
    if (s.questions === 0) return s;
    await saveSession(s);
    const all = [...sessions, s];
    setSessions(all);
    const weekAgo = Date.now() - 7 * 86400000;
    const days = new Set(all.filter((x) => x.start > weekAgo).map((x) => new Date(x.start).toDateString()));
    const stats: BadgeStats = {
      mastered: Object.values(recordsRef.current).filter((r) => r.status === 'mastered').map((r) => r.id),
      sessions: all.filter((x) => x.kind !== 'assessment').length,
      persistence: profile.persistence,
      daysThisWeek: days.size,
      storiesRead: profile.storiesRead.length,
      improved: profile.improved + improved
    };
    const earned = BADGES.filter((b) => !profile.badges.includes(b.id) && b.test(stats)).map((b) => b.id);
    setNewBadges(earned);
    updateProfile((p) => ({
      badges: [...p.badges, ...earned.filter((e) => !p.badges.includes(e))],
      improved: p.improved + improved,
      lastAccuracy: s.questions ? s.independent / s.questions : p.lastAccuracy,
      wallet: { ...p.wallet, gems: p.wallet.gems + s.mastered.filter((m) => !m.startsWith('word.')).length * 3 }
    }));
    return s;
  }, [profile, sessions, updateProfile]);

  const value = useMemo<Store | null>(() => settings && {
    ready, screen, go: (s: Screen) => { setScreen(s); window.scrollTo(0, 0); }, settings, updateSettings, profiles, profile, selectProfile, addProfile, updateProfile,
    removeProfile, records, record, sessionId, beginSession, endSession, newBadges, clearBadges: () => setNewBadges([]), sessions
  }, [ready, screen, settings, updateSettings, profiles, profile, selectProfile, addProfile, updateProfile, removeProfile, records, record, sessionId, beginSession, endSession, newBadges, sessions]);

  if (!value) return <div className="loading">WonderSteps</div>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
