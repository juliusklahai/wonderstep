// Parent dashboard: what the child is learning, where they struggle and how
// they are improving. Recommendations are practical suggestions, never
// diagnoses.
import { useMemo, useState } from 'react';
import { LESSONS, LETTERS, skillById, WORLDS } from '../../content';
import { lessonState, skillsInArea, weakSkills, worldProgress } from '../../engine/curriculum';
import { STATUS_LABEL, assistedAccuracy, recentAccuracy, topConfusions, type SkillRecord, type SkillStatus } from '../../engine/mastery';
import { hashPin, newProfile, type SessionLog } from '../../storage/model';
import { wipe } from '../../storage/db';
import { useStore } from '../store';
import { ParentGate } from './Home';

const AREAS: [string, string][] = [['alphabet', 'Alphabet'], ['vowels', 'Vowels and consonants'], ['phonics', 'Phonics'], ['syllables', 'Syllables'], ['words', 'Words and reading'], ['spelling', 'Spelling'], ['reading', 'Reading'], ['numbers', 'Numbers'], ['counting', 'Counting'], ['maths', 'Mathematics']];
// Ordinal single-hue scale for progress, plus one reserved flag colour for
// "needs revision". Always shown with a text label, never colour alone.
const STATUS_COLOR: Record<SkillStatus, string> = {
  not_introduced: '#e4e8e0', introduced: '#cfe8bf', developing: '#9fd27f', practising: '#5fae4a', mastered: '#1f6b34', needs_revision: '#e0892b'
};
const ORDER: SkillStatus[] = ['mastered', 'practising', 'developing', 'introduced', 'needs_revision', 'not_introduced'];

function StatusBar({ statuses }: { statuses: SkillStatus[] }) {
  const counts = ORDER.map((s) => [s, statuses.filter((x) => x === s).length] as const).filter(([, n]) => n > 0);
  return (
    <div className="status-bar" role="img" aria-label={counts.map(([s, n]) => `${n} ${STATUS_LABEL[s]}`).join(', ')}>
      {counts.map(([s, n]) => <span key={s} style={{ flex: n, background: STATUS_COLOR[s] }} title={`${STATUS_LABEL[s]}: ${n}`} />)}
    </div>
  );
}

function Legend() {
  return <div className="legend">{ORDER.map((s) => <span key={s}><i style={{ background: STATUS_COLOR[s] }} />{STATUS_LABEL[s]}</span>)}</div>;
}

function Bars({ data, unit, max }: { data: { label: string; value: number }[]; unit: string; max?: number }) {
  const m = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars" role="img" aria-label={data.map((d) => `${d.label}: ${d.value}${unit}`).join(', ')}>
      {data.map((d, i) => (
        <div key={i} className="bar-col" title={`${d.label}: ${Math.round(d.value)}${unit}`}>
          <div className="bar-fill" style={{ height: `${(d.value / m) * 100}%` }} />
          <small>{d.label}</small>
        </div>
      ))}
    </div>
  );
}

function describeSkill(r: SkillRecord) {
  const label = skillById.get(r.id)?.label ?? r.id;
  const conf = topConfusions(r);
  const m = r.id.match(/^letter\.(lower|upper)\.(\w)$/);
  if (m && conf.length) return `${label}: often chooses ${conf.join(' or ')} instead`;
  return label;
}

function recommendations(records: Record<string, SkillRecord>): string[] {
  const out: string[] = [];
  const weak = weakSkills(records);
  const letterConf = Object.values(records).filter((r) => /^letter\.lower\./.test(r.id) && topConfusions(r).length);
  for (const r of letterConf.slice(0, 2)) {
    const l = r.id.slice(-1);
    out.push(`Mixing up ${l} and ${topConfusions(r)[0]} is very common. Try writing both big on paper, say each sound, and play "point to the ${l}" with labels around the house.`);
  }
  if (weak.some((r) => r.id.startsWith('letter.sound.'))) out.push('Play "I spy something beginning with…" using letter sounds (say "sss", not "ess") during walks or at the market.');
  if (weak.some((r) => r.id.startsWith('phonics.blend'))) out.push('Practise blending: say a word slowly in sounds, like c-a-t, and let your child say the whole word.');
  if (weak.some((r) => r.id.startsWith('syllable'))) out.push('Clap the beats in family names and food words together, like ba-na-na or Mi-ri-am.');
  if (weak.some((r) => r.id.startsWith('count.') || r.id.startsWith('number.recog'))) out.push('Count real things together: mangoes, steps, spoons. Touch each one as you say the number.');
  if (weak.some((r) => r.id.startsWith('math.add') || r.id.startsWith('math.sub'))) out.push('Use small objects for adding and taking away: "You have 3 groundnuts, I give you 2 more. How many now?"');
  if (weak.some((r) => r.id.startsWith('math.share'))) out.push('Share snacks fairly between two people, one for you and one for me, and count each pile.');
  if (!out.length) out.push('Keep sessions short and regular. Ask your child to teach you what they learned today; explaining helps memory.');
  out.push('If you have ongoing concerns about speech, hearing, vision or learning, a teacher or health worker can advise. This app gives practice suggestions, not a diagnosis.');
  return out;
}

function exportData(name: string, records: Record<string, SkillRecord>, sessions: SessionLog[], kind: 'json' | 'csv') {
  let blob: Blob;
  if (kind === 'json') blob = new Blob([JSON.stringify({ child: name, exported: new Date().toISOString(), skills: Object.values(records).map((r) => ({ id: r.id, label: skillById.get(r.id)?.label, status: r.status, attempts: r.total, independentCorrect: r.independentCorrect, assistedCorrect: r.assistedCorrect, recentAccuracy: recentAccuracy(r), confusions: r.confusions })), sessions }, null, 2)], { type: 'application/json' });
  else {
    const rows = [['skill', 'label', 'status', 'attempts', 'independent_correct', 'assisted_correct', 'recent_independent_accuracy']];
    for (const r of Object.values(records)) rows.push([r.id, skillById.get(r.id)?.label ?? '', STATUS_LABEL[r.status], String(r.total), String(r.independentCorrect), String(r.assistedCorrect), recentAccuracy(r).toFixed(2)]);
    blob = new Blob([rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `wondersteps-${name.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.${kind}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function ParentScreen() {
  const [ok, setOk] = useState(false);
  if (!ok) return <ParentGate onPass={() => setOk(true)} />;
  return <Dashboard />;
}

function Dashboard() {
  const store = useStore();
  const { profile, profiles, records, sessions, selectProfile, go, settings, updateSettings, updateProfile, removeProfile, addProfile } = store;
  const [tab, setTab] = useState('overview');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [newPin, setNewPin] = useState('');

  const stats = useMemo(() => {
    const all = Object.values(records).filter((r) => !skillById.get(r.id)?.hidden);
    const answers = Object.values(records).flatMap((r) => r.history);
    const indep = answers.filter((a) => a.independent).length;
    const assisted = answers.filter((a) => a.correct && !a.independent).length;
    const vocab = Object.values(records).filter((r) => r.id.startsWith('word.') && skillById.get(r.id)?.hidden && r.independentCorrect > 0).length;
    return { all, indep, assisted, total: answers.length, vocab };
  }, [records]);

  const days = useMemo(() => {
    const out: { label: string; value: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toDateString();
      const ms = sessions.filter((s) => new Date(s.start).toDateString() === key).reduce((a, s) => a + s.activeMs, 0);
      out.push({ label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), value: Math.round(ms / 60000) });
    }
    return out;
  }, [sessions]);

  const weeks = useMemo(() => {
    const out: { label: string; value: number }[] = [];
    for (let i = 7; i >= 0; i--) {
      const end = Date.now() - i * 7 * 86400000, start = end - 7 * 86400000;
      const ss = sessions.filter((s) => s.start >= start && s.start < end && s.kind !== 'assessment');
      const q = ss.reduce((a, s) => a + s.questions, 0);
      out.push({ label: i === 0 ? 'now' : `-${i}w`, value: q ? Math.round((ss.reduce((a, s) => a + s.independent, 0) / q) * 100) : 0 });
    }
    return out;
  }, [sessions]);

  if (!profile) {
    return (
      <div className="screen parent card-screen">
        <h2>Parent area</h2>
        {profiles.length === 0 ? <p>No learners yet.</p> : <div className="chips">{profiles.map((p) => <button key={p.id} className="chip" onClick={() => selectProfile(p.id)}>{p.name}</button>)}</div>}
        <div className="row"><button className="btn" onClick={() => go({ name: 'home' })}>Back</button><button className="btn primary" onClick={() => go({ name: 'setup' })}>Add a learner</button></div>
      </div>
    );
  }

  const weak = weakSkills(records).slice(0, 8);
  const monthMs = sessions.filter((s) => s.start > Date.now() - 30 * 86400000).reduce((a, s) => a + s.activeMs, 0);
  const weekMs = sessions.filter((s) => s.start > Date.now() - 7 * 86400000).reduce((a, s) => a + s.activeMs, 0);

  return (
    <div className="screen parent">
      <header className="parent-top">
        <button className="btn" onClick={() => go({ name: 'home' })}>⇦ Exit</button>
        <div className="chips">{profiles.map((p) => <button key={p.id} className={`chip ${p.id === profile.id ? 'on' : ''}`} onClick={() => selectProfile(p.id)}>{p.name}</button>)}</div>
      </header>
      <nav className="tabs">
        {[['overview', 'Overview'], ['letters', 'Letters'], ['skills', 'All skills'], ['time', 'Time and progress'], ['assign', 'Assign lessons'], ['settings', 'Settings'], ['data', 'Profiles and data']].map(([k, l]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </nav>

      {tab === 'overview' && (
        <div className="dash">
          <section className="tiles">
            <div className="stat-tile"><b>{stats.all.filter((r) => r.status === 'mastered').length}</b><span>skills mastered</span></div>
            <div className="stat-tile"><b>{stats.vocab}</b><span>words recognised on their own</span></div>
            <div className="stat-tile"><b>{Math.round(weekMs / 60000)} min</b><span>learning this week ({Math.round(monthMs / 60000)} min this month)</span></div>
            <div className="stat-tile"><b>{stats.total ? Math.round((stats.indep / stats.total) * 100) : 0}%</b><span>answered independently ({stats.assisted} more with help)</span></div>
          </section>
          <section className="card">
            <h3>Progress by area</h3>
            <Legend />
            {AREAS.map(([a, label]) => {
              const sk = skillsInArea(a);
              const st = sk.map((s) => records[s.id]?.status ?? 'not_introduced');
              return <div key={a} className="area-row"><span className="area-label">{label}</span><StatusBar statuses={st} /><span className="area-num">{st.filter((x) => x === 'mastered').length}/{sk.length}</span></div>;
            })}
          </section>
          <section className="card">
            <h3>Finding tricky</h3>
            {weak.length === 0 ? <p className="muted">Nothing stands out yet. Patterns appear after a few sessions.</p> : (
              <ul className="weak">{weak.map((r) => <li key={r.id}><span className="pill" style={{ background: STATUS_COLOR[r.status] }}>{STATUS_LABEL[r.status]}</span> {describeSkill(r)} <small className="muted">({Math.round(recentAccuracy(r) * 100)}% on their own, {Math.round(assistedAccuracy(r) * 100)}% with help)</small></li>)}</ul>
            )}
          </section>
          <section className="card">
            <h3>Ideas for home practice</h3>
            <ul>{recommendations(records).map((r, i) => <li key={i}>{r}</li>)}</ul>
          </section>
          <section className="card">
            <h3>Worlds</h3>
            {WORLDS.map((w) => { const p = worldProgress(w.id, records); return <div key={w.id} className="area-row"><span className="area-label">{w.name}</span><div className="meter"><span style={{ width: `${p.pct * 100}%` }} /></div><span className="area-num">{p.mastered}/{p.total}</span></div>; })}
          </section>
        </div>
      )}

      {tab === 'letters' && (
        <div className="dash">
          <section className="card">
            <h3>Alphabet mastery by letter</h3>
            <p className="muted">Each letter shows uppercase, lowercase, sound and writing.</p>
            <Legend />
            <div className="letter-grid">
              {LETTERS.map((L) => {
                const parts: [string, string][] = [['upper', L.upper], ['lower', L.lower], ['sound', `/${L.sound}/`], ['trace', '✎']];
                return (
                  <div key={L.lower} className="letter-cell">
                    <b>{L.upper}{L.lower}</b>
                    {parts.map(([k, t]) => { const st = records[`letter.${k}.${L.lower}`]?.status ?? 'not_introduced'; return <span key={k} className="lpart" style={{ background: STATUS_COLOR[st], color: st === 'mastered' ? '#fff' : '#1f2a14' }} title={`${k}: ${STATUS_LABEL[st]}`}>{t}</span>; })}
                  </div>
                );
              })}
            </div>
          </section>
          <section className="card">
            <h3>Vowels and consonants</h3>
            {['vowel.identify', 'vowel.short.a', 'vowel.short.e', 'vowel.short.i', 'vowel.short.o', 'vowel.short.u', 'vowel.long', 'vowel.missing'].map((id) => <SkillRow key={id} id={id} r={records[id]} />)}
          </section>
        </div>
      )}

      {tab === 'skills' && (
        <div className="dash">
          {AREAS.map(([a, label]) => (
            <section key={a} className="card"><h3>{label}</h3>{skillsInArea(a).map((s) => <SkillRow key={s.id} id={s.id} r={records[s.id]} />)}</section>
          ))}
        </div>
      )}

      {tab === 'time' && (
        <div className="dash">
          <section className="card"><h3>Minutes of active learning, last 14 days</h3><Bars data={days} unit=" min" /></section>
          <section className="card"><h3>Share of answers done independently, by week</h3><Bars data={weeks} unit="%" max={100} /></section>
          <section className="card">
            <h3>Recent sessions</h3>
            <table className="table"><thead><tr><th>Date</th><th>Type</th><th>Minutes</th><th>Questions</th><th>On their own</th><th>With help</th><th>Newly mastered</th></tr></thead>
              <tbody>{sessions.slice(-15).reverse().map((s) => <tr key={s.id}><td>{new Date(s.start).toLocaleString()}</td><td>{s.kind}</td><td>{Math.round(s.activeMs / 60000)}</td><td>{s.questions}</td><td>{s.independent}</td><td>{s.assisted}</td><td>{s.mastered.filter((m) => !skillById.get(m)?.hidden).map((m) => skillById.get(m)?.label).join(', ')}</td></tr>)}</tbody>
            </table>
          </section>
        </div>
      )}

      {tab === 'assign' && (
        <div className="dash">
          <section className="card">
            <h3>Assign lessons for the next session</h3>
            <p className="muted">Assigned lessons appear near the start of the next daily adventure. Locked lessons need their foundations first.</p>
            {WORLDS.map((w) => (
              <details key={w.id}><summary>{w.name}</summary>
                {LESSONS.filter((l) => l.world === w.id).map((l) => {
                  const s = lessonState(l, records);
                  const on = profile.assigned.includes(l.id);
                  return <div key={l.id} className="assign-row"><span>{l.title} <small className="muted">{l.objective}</small></span><button className={`chip ${on ? 'on' : ''}`} disabled={s === 'locked'} onClick={() => updateProfile((p) => ({ assigned: on ? p.assigned.filter((x) => x !== l.id) : [...p.assigned, l.id] }))}>{s === 'locked' ? 'Locked' : on ? 'Assigned ✓' : 'Assign'}</button></div>;
                })}
              </details>
            ))}
          </section>
        </div>
      )}

      {tab === 'settings' && (
        <div className="dash">
          <section className="card settings">
            <h3>{profile.name}'s learning</h3>
            <div className="field">Daily session length<div className="chips">{([5, 10, 15, 20] as const).map((m) => <button key={m} className={`chip ${profile.minutes === m ? 'on' : ''}`} onClick={() => updateProfile({ minutes: m })}>{m} min</button>)}</div></div>
            <div className="field">Age<div className="chips">{[3, 4, 5, 6, 7, 8, 9].map((a) => <button key={a} className={`chip ${profile.age === a ? 'on' : ''}`} onClick={() => updateProfile({ age: a })}>{a}</button>)}</div></div>
            <button className="btn" onClick={() => { updateProfile({ assessed: false }); go({ name: 'assessment' }); }}>Run Pip's picnic assessment again</button>
          </section>
          <section className="card settings">
            <h3>Sound and display</h3>
            <label className="toggle"><input type="checkbox" checked={settings.voiceOn} onChange={(e) => updateSettings({ voiceOn: e.target.checked })} /> Spoken instructions</label>
            <label className="field">Narration speed <input type="range" min="0.6" max="1.2" step="0.05" value={settings.narrationRate} onChange={(e) => updateSettings({ narrationRate: Number(e.target.value) })} /></label>
            <label className="field">Music volume <input type="range" min="0" max="1" step="0.05" value={settings.musicVolume} onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })} /></label>
            <label className="field">Sound effects <input type="range" min="0" max="1" step="0.05" value={settings.sfxVolume} onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })} /></label>
            <label className="toggle"><input type="checkbox" checked={settings.reducedMotion} onChange={(e) => updateSettings({ reducedMotion: e.target.checked })} /> Reduce motion</label>
            <label className="toggle"><input type="checkbox" checked={settings.leftHanded} onChange={(e) => updateSettings({ leftHanded: e.target.checked })} /> Left-handed layout</label>
            <label className="toggle"><input type="checkbox" checked={settings.highContrast} onChange={(e) => updateSettings({ highContrast: e.target.checked })} /> High contrast</label>
          </section>
          <section className="card settings">
            <h3>Microphone</h3>
            <label className="toggle"><input type="checkbox" checked={settings.micEnabled} onChange={(e) => updateSettings({ micEnabled: e.target.checked })} /> Allow speech practice with the microphone</label>
            <p className="muted">Off by default. When on, the browser's speech recognition listens for a few seconds after your child taps the microphone. Nothing is recorded or saved by WonderSteps. Some browsers send audio to their own service to recognise it. If recognition fails, your child simply gets a touch activity, and it never counts as a wrong answer.</p>
          </section>
          <section className="card settings">
            <h3>Parent PIN</h3>
            <input inputMode="numeric" maxLength={4} value={newPin} type="password" placeholder="New 4-digit PIN" onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} />
            <button className="btn" disabled={newPin.length !== 4} onClick={async () => { updateSettings({ pinHash: await hashPin(newPin) }); setNewPin(''); }}>Change PIN</button>
          </section>
        </div>
      )}

      {tab === 'data' && (
        <div className="dash">
          <section className="card">
            <h3>Learners</h3>
            {profiles.map((p) => (
              <div key={p.id} className="assign-row">
                <span><b>{p.name}</b> <small className="muted">age {p.age} · {p.minutes} min a day</small></span>
                {confirmDel === p.id
                  ? <span className="row"><button className="btn danger" onClick={() => { removeProfile(p.id); setConfirmDel(null); }}>Delete forever</button><button className="btn" onClick={() => setConfirmDel(null)}>Keep</button></span>
                  : <button className="btn" onClick={() => setConfirmDel(p.id)}>Delete</button>}
              </div>
            ))}
            <button className="btn primary" onClick={() => go({ name: 'setup' })}>Add a learner</button>
          </section>
          <section className="card">
            <h3>Export {profile.name}'s progress</h3>
            <div className="row">
              <button className="btn" onClick={() => exportData(profile.name, records, sessions, 'csv')}>Download CSV</button>
              <button className="btn" onClick={() => exportData(profile.name, records, sessions, 'json')}>Download JSON</button>
              <button className="btn" onClick={() => window.print()}>Print report</button>
            </div>
          </section>
          <section className="card">
            <h3>Privacy</h3>
            <p className="muted">WonderSteps stores a first name, age and learning progress on this device only. There are no accounts, ads, trackers, chat or external links in the child area. No voice recordings are kept.</p>
            {confirmDel === '*'
              ? <span className="row"><button className="btn danger" onClick={async () => { await wipe(); location.reload(); }}>Yes, delete everything</button><button className="btn" onClick={() => setConfirmDel(null)}>Cancel</button></span>
              : <button className="btn danger" onClick={() => setConfirmDel('*')}>Delete all WonderSteps data on this device</button>}
          </section>
          {import.meta.env.DEV && <button className="btn" onClick={() => addProfile(newProfile('Demo', 6, 10, 'some', '#8fd16a'))}>Add demo learner</button>}
        </div>
      )}
    </div>
  );
}

function SkillRow({ id, r }: { id: string; r?: SkillRecord }) {
  const st = r?.status ?? 'not_introduced';
  return (
    <div className="skill-row">
      <span>{skillById.get(id)?.label ?? id}</span>
      <span className="pill" style={{ background: STATUS_COLOR[st], color: st === 'mastered' ? '#fff' : '#1f2a14' }}>{STATUS_LABEL[st]}</span>
      <small className="muted">{r ? `${r.total} tries · ${Math.round(recentAccuracy(r) * 100)}% alone · ${r.assistedCorrect} with help` : ''}</small>
    </div>
  );
}

