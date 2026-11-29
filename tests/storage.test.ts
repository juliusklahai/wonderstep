import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { _reset } from '../src/storage/db';
import { deleteProfile, hashPin, loadProfiles, loadRecords, newProfile, saveProfile, saveRecords, saveSession, loadSessions } from '../src/storage/model';
import { newRecord, recordAttempt } from '../src/engine/mastery';
import { scoreTrace } from '../src/ui/play/Trace';
import { starsFor, chestFor, xpFor } from '../src/engine/rewards';

describe('offline storage', () => {
  it('saves and reloads profiles and progress', async () => {
    _reset();
    const p = newProfile('Fatu', 6, 10, 'some', '#fff');
    await saveProfile(p);
    const r = recordAttempt(newRecord('count.5'), { t: Date.now(), session: 's', correct: true, attempts: 1, hints: 0, ms: 2000 });
    await saveRecords(p.id, { 'count.5': r });
    _reset(); // simulate an app restart
    expect((await loadProfiles()).map((x) => x.name)).toContain('Fatu');
    expect((await loadRecords(p.id))['count.5'].total).toBe(1);
  });

  it('deletes everything about a child when the parent removes the profile', async () => {
    const p = newProfile('Musa', 5, 5, 'new', '#fff');
    await saveProfile(p);
    await saveRecords(p.id, {});
    await saveSession({ id: 'x1', profileId: p.id, start: 1, end: 2, activeMs: 1, questions: 1, independent: 1, assisted: 0, correct: 1, skills: [], mastered: [], kind: 'daily' });
    await deleteProfile(p.id);
    expect((await loadProfiles()).some((x) => x.id === p.id)).toBe(false);
    expect(await loadSessions(p.id)).toHaveLength(0);
  });

  it('never stores the PIN in plain text', async () => {
    const h = await hashPin('1234');
    expect(h).not.toContain('1234');
    expect(h).toBe(await hashPin('1234'));
  });
});

describe('tracing and rewards', () => {
  const shape: [number, number][] = [];
  for (let y = 40; y < 320; y += 8) for (let x = 160; x < 200; x += 8) shape.push([x, y]);
  it('passes a trace that follows the shape and fails a scribble elsewhere', () => {
    const good: [number, number][] = [];
    for (let y = 40; y < 320; y += 6) good.push([180, y]);
    const g = scoreTrace(shape, good);
    expect(g.coverage).toBeGreaterThan(0.62);
    expect(g.inside).toBeGreaterThan(0.7);
    const bad = scoreTrace(shape, [[20, 20], [40, 40], [340, 340]]);
    expect(bad.coverage).toBeLessThan(0.2);
  });

  it('rewards independence and persistence, never zero for effort', () => {
    expect(xpFor({ correct: true, attempts: 1, hints: 0, independent: true })).toBeGreaterThan(xpFor({ correct: true, attempts: 2, hints: 1, independent: false }));
    expect(xpFor({ correct: false, attempts: 4, hints: 2, independent: false })).toBeGreaterThan(0);
    expect(starsFor([{ correct: false, attempts: 4, hints: 3, independent: false }])).toBe(1);
    expect(starsFor(Array(5).fill({ correct: true, attempts: 1, hints: 0, independent: true }))).toBe(3);
    expect(chestFor(10, 10)).toEqual(chestFor(10, 10)); // no randomness
  });
});
