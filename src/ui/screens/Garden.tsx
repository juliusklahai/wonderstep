// The child's garden: gems earned through mastery buy decorations, outfits
// for Pip and a pet friend. Prices are fixed and shown up front. Nothing is
// sold for real money and nothing is random.
import { useState } from 'react';
import { say, sfx } from '../../audio/audio';
import { SHOP } from '../../engine/rewards';
import { Pip } from '../Mascot';
import { Art } from '../Visual';
import { useStore } from '../store';

export function GardenScreen() {
  const { profile, updateProfile, go } = useStore();
  const [placing, setPlacing] = useState<string | null>(null);
  if (!profile) return null;
  const buy = (id: string) => {
    const item = SHOP.find((s) => s.id === id)!;
    if (profile.owned.includes(id)) return use(id);
    if (profile.wallet.gems < item.cost) { say(`You need ${item.cost - profile.wallet.gems} more gems. Keep learning to earn them!`); return; }
    sfx.fanfare();
    say(`You got the ${item.name}!`);
    updateProfile((p) => ({ owned: [...p.owned, id], wallet: { ...p.wallet, gems: p.wallet.gems - item.cost } }));
    setTimeout(() => use(id), 50);
  };
  const use = (id: string) => {
    const item = SHOP.find((s) => s.id === id)!;
    if (item.kind === 'outfit') updateProfile((p) => ({ outfit: p.outfit === id ? undefined : id }));
    else if (item.kind === 'pet') updateProfile({ pet: id });
    else { setPlacing(id); say('Touch the garden to put it there.'); }
  };
  const place = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!placing) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    sfx.drop();
    updateProfile((p) => ({ garden: [...p.garden, { item: placing, x, y }].slice(-24) }));
    setPlacing(null);
  };
  const pet = SHOP.find((s) => s.id === profile.pet);
  return (
    <div className="screen garden">
      <header className="map-top">
        <button className="icon-btn" onClick={() => go({ name: 'map' })} aria-label="back to map">⇦</button>
        <span className="who">{profile.name}'s garden</span>
        <span className="wallet">💎 {profile.wallet.gems}</span>
      </header>
      <div className={`garden-plot ${placing ? 'placing' : ''}`} onClick={place} role="button" aria-label="garden, touch to place">
        {profile.garden.map((g, i) => {
          const it = SHOP.find((s) => s.id === g.item);
          return it ? <span key={i} className="g-item" style={{ left: `${g.x}%`, top: `${g.y}%` }}><Art k={it.art} size={70} /></span> : null;
        })}
        <span className="g-pip"><Pip mood="idle" size={120} outfit={profile.outfit} /></span>
        {pet && <span className="g-pet"><Art k={pet.art} size={80} /></span>}
      </div>
      {placing && <p className="hint-line">Touch the garden to place it.</p>}
      <h3>Treasure shop</h3>
      <div className="shop">
        {SHOP.map((s) => {
          const own = profile.owned.includes(s.id);
          const active = profile.outfit === s.id || profile.pet === s.id;
          return (
            <button key={s.id} className={`shop-item ${own ? 'own' : ''} ${active ? 'active' : ''}`} onClick={() => buy(s.id)}>
              <Art k={s.art} size={64} />
              <span>{s.name}</span>
              <small>{own ? (s.kind === 'garden' ? 'Place again' : active ? 'Wearing' : 'Use') : `${s.cost} 💎`}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
