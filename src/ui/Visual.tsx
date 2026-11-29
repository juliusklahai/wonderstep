import { artDataUrl } from '../art/objects';
import type { Visual } from '../engine/types';

export function Art({ k, size = 96, label }: { k: string; size?: number; label?: string }) {
  return <img className="art" src={artDataUrl(k, 256)} width={size} height={size} alt={label ?? k} draggable={false} />;
}

function Clock({ h }: { h: number }) {
  const a = ((h % 12) / 12) * Math.PI * 2;
  return (
    <svg viewBox="0 0 120 120" width="170" height="170" role="img" aria-label={`clock showing ${h} o'clock`}>
      <circle cx="60" cy="60" r="54" fill="#fff" stroke="#1f5130" strokeWidth="6" />
      {[...Array(12)].map((_, i) => {
        const t = ((i + 1) / 12) * Math.PI * 2;
        return <text key={i} x={60 + Math.sin(t) * 42} y={60 - Math.cos(t) * 42 + 6} fontSize="15" textAnchor="middle" fill="#1f5130" fontWeight="700">{i + 1}</text>;
      })}
      <line x1="60" y1="60" x2={60 + Math.sin(a) * 26} y2={60 - Math.cos(a) * 26} stroke="#1f5130" strokeWidth="7" strokeLinecap="round" />
      <line x1="60" y1="60" x2="60" y2="18" stroke="#e8433a" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="60" r="5" fill="#f6c945" />
    </svg>
  );
}

export function VisualView({ v, size = 'md' }: { v: Visual; size?: 'sm' | 'md' | 'lg' }) {
  const px = size === 'lg' ? 150 : size === 'sm' ? 64 : 104;
  switch (v.type) {
    case 'art':
      return <Art k={v.value} size={px} label={v.label} />;
    case 'letter':
      return <span className={`glyph glyph-${size}`} style={{ fontFamily: v.font }}>{v.value}</span>;
    case 'number':
      return <span className={`glyph glyph-${size} num`} style={{ fontFamily: v.font }}>{v.value}</span>;
    case 'text':
      return <span className={v.big ? 'word-big' : 'word-text'}>{v.value}</span>;
    case 'equation':
      return <span className="equation">{v.value}</span>;
    case 'dots': {
      const n = v.value;
      const s = n > 12 ? 34 : n > 6 ? 44 : 56;
      return <span className="dots" aria-label={`${n} ${v.art ?? 'dots'}`}>{[...Array(n)].map((_, i) => v.art ? <Art key={i} k={v.art} size={s} label="" /> : <i key={i} className="dot" />)}</span>;
    }
    case 'groups':
      return (
        <span className="groups" aria-label={`${v.groups} groups of ${v.each}`}>
          {[...Array(v.groups)].map((_, g) => <span key={g} className="group">{[...Array(v.each)].map((_, i) => <Art key={i} k={v.art} size={40} label="" />)}</span>)}
        </span>
      );
    case 'clock':
      return <Clock h={v.value} />;
    case 'bar':
      return <span className="bar" style={{ width: `${v.value * 9 + 20}%`, background: v.color }} aria-label={`stick of length ${v.value}`} />;
    case 'pattern':
      return <span className="pattern">{v.value.map((k, i) => <Art key={i} k={k} size={60} />)}<span className="qbox">?</span></span>;
    case 'tens':
      return (
        <span className="tens" aria-label={`${v.tens} tens and ${v.ones} ones`}>
          {[...Array(v.tens)].map((_, i) => <span key={i} className="rod">{[...Array(10)].map((_, j) => <i key={j} />)}</span>)}
          <span className="ones">{[...Array(v.ones)].map((_, i) => <i key={i} />)}</span>
        </span>
      );
    case 'frame':
      return <span className="frame" aria-label={`${v.filled} of ${v.size}`}>{[...Array(v.size)].map((_, i) => <i key={i} className={i < v.filled ? 'on' : ''} />)}</span>;
    case 'train':
      return (
        <span className="train" aria-label="number train">
          <span className="engine" aria-hidden="true" />
          {v.values.map((x, i) => <span key={i} className={`car ${x === null ? 'gap' : ''}`}>{x ?? '?'}</span>)}
        </span>
      );
  }
}
