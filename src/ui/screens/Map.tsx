import { useEffect } from 'react';
import { LESSONS, WORLDS, skillById } from '../../content';
import { say } from '../../audio/audio';
import { lessonState, worldProgress, worldUnlocked } from '../../engine/curriculum';
import { BADGES } from '../../engine/rewards';
import { Pip } from '../Mascot';
import { Art } from '../Visual';
import { useStore } from '../store';

const ICON: Record<string, string> = { alphabet: 'crown', vowels: 'flower', phonics: 'tree', syllables: 'drum', words: 'book', spelling: 'star', reading: 'book', numbers: 'coin', maths: 'triangle' };
// Island positions along a winding path on a 1000 x 1400 map.
const POS = [[200, 1260], [520, 1180], [820, 1040], [560, 900], [220, 780], [480, 620], [800, 500], [520, 330], [240, 160]];

export function MapScreen() {
  const { profile, records, go } = useStore();
  if (!profile) return null;
  const path = 'M' + POS.map(([x, y]) => `${x} ${y}`).join(' L');
  return (
    <div className="screen map">
      <header className="map-top">
        <button className="icon-btn" onClick={() => go({ name: 'home' })} aria-label="switch learner">⇦</button>
        <span className="who">{profile.name}</span>
        <span className="wallet" aria-label="rewards">⭐ {profile.wallet.stars} <span>💎 {profile.wallet.gems}</span> <span>✨ {profile.wallet.xp}</span></span>
      </header>
      <button className="today-btn" onClick={() => go({ name: 'session' })}>
        <Pip mood="point" size={70} outfit={profile.outfit} />
        <span><b>Today's adventure</b><small>{profile.minutes} minutes with Pip</small></span>
        <span className="go">▶</span>
      </button>
      <div className="map-board">
        <svg viewBox="0 0 1000 1400" className="map-svg" aria-hidden="true">
          <defs>
            <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfeaff" /><stop offset="1" stopColor="#9fe0c8" /></linearGradient>
          </defs>
          <rect width="1000" height="1400" rx="40" fill="url(#sea)" />
          <path d={path} fill="none" stroke="#fff" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" opacity=".8" />
          <path d={path} fill="none" stroke="#f6c945" strokeWidth="10" strokeDasharray="2 28" strokeLinecap="round" />
        </svg>
        {WORLDS.map((w, i) => {
          const open = worldUnlocked(w, records);
          const pr = worldProgress(w.id, records);
          const [x, y] = POS[i];
          return (
            <button key={w.id} className={`island ${open ? '' : 'locked'}`} style={{ left: `${x / 10}%`, top: `${y / 14}%`, ['--c' as any]: w.color }}
              onClick={() => {
                if (open) { say(w.name); go({ name: 'world', world: w.id }); }
                else say(`${w.name} opens when you can do ${w.unlock.map((s) => skillById.get(s)?.label.toLowerCase()).join(' and ')}. Keep playing!`);
              }}
              aria-label={`${w.name}${open ? '' : ', locked'}`}>
              <span className="island-ring" style={{ ['--p' as any]: pr.pct }}><Art k={ICON[w.id]} size={64} /></span>
              <span className="island-name">{w.name}</span>
              {!open && <span className="lock">🔒</span>}
              {pr.mastered > 0 && <span className="island-pct">{Math.round(pr.pct * 100)}%</span>}
            </button>
          );
        })}
      </div>
      <nav className="map-nav">
        <button className="btn big" onClick={() => go({ name: 'garden' })}>🌻 My garden</button>
        <div className="badges" aria-label="badges">
          {BADGES.map((b) => <span key={b.id} className={`badge ${profile.badges.includes(b.id) ? 'on' : ''}`} title={`${b.name}: ${b.desc}`}>🏅</span>)}
        </div>
      </nav>
    </div>
  );
}

const STATE_ICON = { locked: '🔒', new: '✨', learning: '🌱', mastered: '⭐' };

export function WorldScreen({ worldId }: { worldId: string }) {
  const { records, go, profile } = useStore();
  const world = WORLDS.find((w) => w.id === worldId)!;
  const lessons = LESSONS.filter((l) => l.world === worldId);
  const pr = worldProgress(worldId, records);
  return (
    <div className="screen world" style={{ ['--c' as any]: world.color }}>
      <header className="map-top">
        <button className="icon-btn" onClick={() => go({ name: 'map' })} aria-label="back to map">⇦</button>
        <span className="who">{world.name}</span>
        <span className="wallet">{pr.mastered}/{pr.total} ⭐</span>
      </header>
      {pr.pct === 1 && <button className="btn big primary" onClick={() => go({ name: 'certificate', world: worldId })}>🎓 Your certificate</button>}
      <div className="stones">
        {lessons.map((l, i) => {
          const s = lessonState(l, records);
          return (
            <button key={l.id} className={`stone st-${s}`} style={{ marginLeft: `${10 + Math.sin(i / 1.4) * 30 + 30}%` }} disabled={s === 'locked'}
              onClick={() => { say(l.title); go({ name: 'lesson', lessonId: l.id }); }} aria-label={`${l.title}, ${s}`}>
              <span className="stone-icon">{STATE_ICON[s]}</span>
              <span className="stone-title">{l.title}</span>
            </button>
          );
        })}
      </div>
      <div className="pip-corner"><Pip mood="idle" size={100} outfit={profile?.outfit} /></div>
    </div>
  );
}

export function Certificate({ worldId }: { worldId: string }) {
  const { profile, go, updateProfile } = useStore();
  const world = WORLDS.find((w) => w.id === worldId)!;
  useEffect(() => { updateProfile((p) => (p.certificates.includes(worldId) ? {} : { certificates: [...p.certificates, worldId] })); }, [worldId, updateProfile]);
  return (
    <div className="screen certificate">
      <div className="cert">
        <div className="cert-inner">
          <Pip mood="celebrate" size={120} />
          <h1>Certificate of Mastery</h1>
          <p>This is to celebrate that</p>
          <h2>{profile?.name}</h2>
          <p>has mastered every skill in</p>
          <h3>{world.name}</h3>
          <p className="muted">{new Date().toLocaleDateString()}</p>
        </div>
      </div>
      <div className="row no-print">
        <button className="btn" onClick={() => go({ name: 'world', world: worldId })}>Back</button>
        <button className="btn primary" onClick={() => window.print()}>🖨 Print</button>
      </div>
    </div>
  );
}
