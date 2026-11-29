// Pip, the WonderSteps companion: a cheerful seed sprout who grows with the
// child. Original character. Each mood is a CSS animation on the same SVG,
// which keeps it light for low-cost phones and easy to switch off for
// reduced motion.
export type Mood = 'idle' | 'talk' | 'think' | 'celebrate' | 'point' | 'encourage' | 'jump' | 'walk' | 'sleep';

export function Pip({ mood = 'idle', size = 140, outfit, say }: { mood?: Mood; size?: number; outfit?: string; say?: string }) {
  return (
    <div className={`pip pip-${mood}`} style={{ width: size }} aria-label={say ? `Pip says: ${say}` : 'Pip'} role="img">
      <svg viewBox="0 0 120 140" width={size} height={size * 140 / 120}>
        <defs>
          <radialGradient id="pipBody" cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#a8e66a" /><stop offset="1" stopColor="#3f9b3f" /></radialGradient>
          <radialGradient id="pipBelly" cx="50%" cy="40%" r="60%"><stop offset="0" stopColor="#fff7c2" /><stop offset="1" stopColor="#f6d24a" /></radialGradient>
        </defs>
        <g className="pip-shadow"><ellipse cx="60" cy="134" rx="34" ry="5" fill="#0002" /></g>
        <g className="pip-body">
          <g className="pip-feet"><ellipse cx="44" cy="126" rx="12" ry="7" fill="#2f7d30" /><ellipse cx="76" cy="126" rx="12" ry="7" fill="#2f7d30" /></g>
          <g className="pip-leaves">
            <path d="M60 30c-4-14-18-22-30-18 2 12 14 20 30 18z" fill="#6cc04a" stroke="#2d5a1f" strokeWidth="3" />
            <path d="M60 30c4-16 18-24 32-20-2 14-16 22-32 20z" fill="#8fd16a" stroke="#2d5a1f" strokeWidth="3" />
            <path d="M60 32v-10" stroke="#2d5a1f" strokeWidth="3" strokeLinecap="round" />
          </g>
          <ellipse cx="60" cy="80" rx="46" ry="50" fill="url(#pipBody)" stroke="#2d5a1f" strokeWidth="3.5" />
          <ellipse cx="60" cy="96" rx="28" ry="26" fill="url(#pipBelly)" />
          <g className="pip-arm-l"><path d="M18 82c-10 4-14 14-10 20" fill="none" stroke="#3f9b3f" strokeWidth="9" strokeLinecap="round" /></g>
          <g className="pip-arm-r"><path d="M102 82c10 4 14 14 10 20" fill="none" stroke="#3f9b3f" strokeWidth="9" strokeLinecap="round" /></g>
          <g className="pip-eyes">
            <ellipse cx="44" cy="66" rx="9" ry="11" fill="#fff" /><ellipse cx="76" cy="66" rx="9" ry="11" fill="#fff" />
            <circle className="pip-pupil" cx="46" cy="68" r="5.5" fill="#1f2a14" /><circle className="pip-pupil" cx="78" cy="68" r="5.5" fill="#1f2a14" />
            <circle cx="48" cy="65" r="2" fill="#fff" /><circle cx="80" cy="65" r="2" fill="#fff" />
          </g>
          <circle cx="32" cy="84" r="6" fill="#ff9aa2" opacity=".6" /><circle cx="88" cy="84" r="6" fill="#ff9aa2" opacity=".6" />
          <g className="pip-mouth">
            <path className="pip-smile" d="M48 86q12 12 24 0" fill="#7a2e1e" stroke="#2d5a1f" strokeWidth="2.5" strokeLinejoin="round" />
          </g>
          {outfit === 'hat-sun' && <g><ellipse cx="60" cy="34" rx="40" ry="8" fill="#e9c46a" stroke="#2d3b1f" strokeWidth="3" /><path d="M38 34c0-18 44-18 44 0z" fill="#f6d77a" stroke="#2d3b1f" strokeWidth="3" /><path d="M40 30h40" stroke="#e8433a" strokeWidth="4" /></g>}
          {outfit === 'cap-blue' && <g><path d="M34 40c0-22 52-22 52 0z" fill="#3f86d8" stroke="#2d3b1f" strokeWidth="3" /><path d="M60 40h36c0 6-8 8-16 8H60z" fill="#2f6ab0" stroke="#2d3b1f" strokeWidth="3" /></g>}
          {outfit === 'crown' && <path d="M38 38l4-20 10 10 8-14 8 14 10-10 4 20z" fill="#f6c945" stroke="#2d3b1f" strokeWidth="3" />}
          {outfit === 'scarf' && <g><path d="M24 104c22 10 50 10 72 0v10c-22 10-50 10-72 0z" fill="#f6c945" stroke="#2d3b1f" strokeWidth="3" /><path d="M78 110l6 22H74l-4-20z" fill="#4caf50" stroke="#2d3b1f" strokeWidth="3" /><path d="M36 108v10M52 111v10M68 111v10" stroke="#e8433a" strokeWidth="4" /></g>}
        </g>
      </svg>
      {say && <div className="pip-bubble">{say}</div>}
    </div>
  );
}
