import { useState } from 'react';
import { say, startMusic, unlockAudio } from '../../audio/audio';
import { hashPin, newProfile, type Profile } from '../../storage/model';
import { Pip } from '../Mascot';
import { useStore } from '../store';

const COLORS = ['#f6c945', '#8fd16a', '#5aa0e6', '#ef7b7b', '#b48be0', '#f39a4a'];

export function Home() {
  const { profiles, selectProfile, go, settings } = useStore();
  const start = (p: Profile) => {
    unlockAudio();
    if (settings.musicVolume > 0) startMusic();
    selectProfile(p.id);
    say(`Hello ${p.name}!`);
    go(p.assessed ? { name: 'map' } : { name: 'assessment' });
  };
  return (
    <div className="screen home">
      <div className="hero">
        <h1 className="logo">Wonder<span>Steps</span></h1>
        <Pip mood="jump" size={180} say={profiles.length ? 'Who is playing today?' : "Hello! I'm Pip. Let's learn and play!"} />
      </div>
      {profiles.length > 0 && (
        <div className="profile-pick">
          {profiles.map((p) => (
            <button key={p.id} className="profile-card" style={{ background: p.color }} onClick={() => start(p)}>
              <span className="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
              <span className="pname">{p.name}</span>
              <span className="pstats">⭐ {p.wallet.stars} · 💎 {p.wallet.gems}</span>
            </button>
          ))}
        </div>
      )}
      <div className="home-actions">
        {profiles.length === 0 && <button className="btn big primary" onClick={() => { unlockAudio(); go({ name: 'setup' }); }}>Grown-ups: start here ▶</button>}
        <button className="btn ghost-btn" onClick={() => go({ name: 'parent' })}>🔒 Parents</button>
      </div>
      <p className="tiny">Works offline. No ads. No sign-up. Progress stays on this device.</p>
    </div>
  );
}

/** Parent-only setup: makes a child profile and, the first time, a parent PIN. */
export function Setup({ onDone }: { onDone?: () => void }) {
  const { addProfile, settings, updateSettings, go } = useStore();
  const [name, setName] = useState('');
  const [age, setAge] = useState(5);
  const [level, setLevel] = useState<Profile['startLevel']>('new');
  const [minutes, setMinutes] = useState<Profile['minutes']>(10);
  const [color, setColor] = useState(COLORS[0]);
  const [pin, setPin] = useState('');
  const needPin = !settings.pinHash;
  const valid = name.trim().length > 0 && (!needPin || /^\d{4}$/.test(pin));

  const save = async () => {
    if (!valid) return;
    if (needPin) updateSettings({ pinHash: await hashPin(pin) });
    await addProfile(newProfile(name.trim().slice(0, 20), age, minutes, level, color));
    if (onDone) onDone(); else go({ name: 'assessment' });
  };

  return (
    <div className="screen setup card-screen">
      <h2>Set up a learner</h2>
      <p className="muted">Only a first name or nickname is needed. Everything stays on this device.</p>
      <label className="field">Child's name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="e.g. Fatu" autoComplete="off" /></label>
      <div className="field">Age
        <div className="chips">{[3, 4, 5, 6, 7, 8, 9].map((a) => <button key={a} className={`chip ${age === a ? 'on' : ''}`} onClick={() => setAge(a)}>{a}</button>)}</div>
      </div>
      <div className="field">Where are they now?
        <div className="chips">
          {([['new', 'Just starting'], ['some', 'Knows some letters'], ['reading', 'Starting to read']] as const).map(([k, l]) => <button key={k} className={`chip ${level === k ? 'on' : ''}`} onClick={() => setLevel(k)}>{l}</button>)}
        </div>
        <small className="muted">Pip's picnic game checks this gently, so a rough guess is fine.</small>
      </div>
      <div className="field">Daily learning time
        <div className="chips">{([5, 10, 15, 20] as const).map((m) => <button key={m} className={`chip ${minutes === m ? 'on' : ''}`} onClick={() => setMinutes(m)}>{m} min</button>)}</div>
      </div>
      <div className="field">Colour
        <div className="chips">{COLORS.map((c) => <button key={c} className={`swatch ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`colour ${c}`} />)}</div>
      </div>
      {needPin && <label className="field">Create a 4-digit parent PIN<input inputMode="numeric" pattern="\d*" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} type="password" /><small className="muted">This protects settings and the parent dashboard.</small></label>}
      <div className="row">
        <button className="btn" onClick={() => go({ name: 'home' })}>Cancel</button>
        <button className="btn primary big" disabled={!valid} onClick={save}>Save and start ▶</button>
      </div>
    </div>
  );
}

/** PIN gate for the parent area, with a grown-up maths question as a reset. */
export function ParentGate({ onPass }: { onPass(): void }) {
  const { settings, updateSettings, go } = useStore();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [reset, setReset] = useState(false);
  const [a] = useState(() => 6 + Math.floor(Math.random() * 4));
  const [b] = useState(() => 7 + Math.floor(Math.random() * 3));
  const [ans, setAns] = useState('');
  if (!settings.pinHash) return <Setup onDone={onPass} />;
  const check = async (v: string) => {
    setPin(v);
    if (v.length === 4) {
      if ((await hashPin(v)) === settings.pinHash) onPass();
      else { setErr('That PIN did not match.'); setPin(''); }
    }
  };
  return (
    <div className="screen gate card-screen">
      <h2>Parents only</h2>
      {!reset ? (
        <>
          <p className="muted">Enter your 4-digit PIN.</p>
          <div className="pin-dots">{[0, 1, 2, 3].map((i) => <i key={i} className={pin.length > i ? 'on' : ''} />)}</div>
          <div className="keypad">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k, i) => k === '' ? <span key={i} /> : (
              <button key={i} className="key" onClick={() => (k === '⌫' ? setPin(pin.slice(0, -1)) : check(pin + k))}>{k}</button>
            ))}
          </div>
          {err && <p className="error">{err}</p>}
          <div className="row"><button className="btn" onClick={() => go({ name: 'home' })}>Back</button><button className="btn ghost-btn" onClick={() => setReset(true)}>Forgot PIN?</button></div>
        </>
      ) : (
        <>
          <p className="muted">To reset the PIN, answer this grown-up question: what is {a} × {b}?</p>
          <input inputMode="numeric" value={ans} onChange={(e) => setAns(e.target.value)} />
          <div className="row">
            <button className="btn" onClick={() => setReset(false)}>Back</button>
            <button className="btn primary" onClick={() => { if (Number(ans) === a * b) { updateSettings({ pinHash: undefined }); setReset(false); } else setErr('Not quite.'); }}>Reset PIN</button>
          </div>
          {err && <p className="error">{err}</p>}
        </>
      )}
    </div>
  );
}
