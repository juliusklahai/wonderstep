// DOM-based interactions: choice, arrange (drag letters, syllables, words or
// pictures into slots), pairs (matching and memory), clapping, speaking and
// letter or number introductions. Scene and arcade games run in Phaser.
import { useEffect, useMemo, useRef, useState } from 'react';
import { letterByLower, word as wordOf } from '../../content';
import { playPhoneme, say, sfx, soundOut } from '../../audio/audio';
import type { ArrangeData, ChoiceData, ClapData, IntroData, PairsData, Question, Result, SpeakData } from '../../engine/types';
import { Art, VisualView } from '../Visual';

export interface IProps<D> {
  q: Question;
  data: D;
  /** 0 none, 1 replayed, 2 sound/cue, 3 highlight */
  hint: number;
  reveal: boolean;
  onAnswer(r: Result): void;
  micEnabled?: boolean;
}

// ------------------------------------------------------------------ choice
export function Choice({ data, hint, reveal, onAnswer }: IProps<ChoiceData>) {
  const [wrong, setWrong] = useState<string[]>([]);
  const [right, setRight] = useState<string | null>(null);
  useEffect(() => { setWrong([]); setRight(null); }, [data]);
  const pick = (id: string, speak?: string) => {
    if (right || reveal) return;
    sfx.tap();
    if (speak) say(speak, { interrupt: true });
    if (id === data.answer) setRight(id);
    else setWrong((w) => [...w, id]);
    onAnswer({ correct: id === data.answer, chose: id });
  };
  return (
    <div className="choice">
      {data.show && <div className="show">{data.show.map((v, i) => <VisualView key={i} v={v} size="lg" />)}</div>}
      <div className={`options ${data.layout ?? (data.options.length > 3 ? 'grid' : 'row')}`}>
        {data.options.map((o) => {
          const cls = ['opt', wrong.includes(o.id) && 'is-wrong', (right === o.id || (reveal && o.id === data.answer)) && 'is-right', hint >= 3 && o.id === data.answer && !right && 'is-hint', reveal && o.id !== data.answer && 'is-faded'].filter(Boolean).join(' ');
          return (
            <button key={o.id} className={cls} onClick={() => pick(o.id, o.speak)} disabled={wrong.includes(o.id)} aria-label={o.speak ?? (o.visual as any).value?.toString()}>
              <VisualView v={o.visual} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ intro
export function Intro({ q, data, hint, reveal, onAnswer }: IProps<IntroData>) {
  const [stage, setStage] = useState<'show' | 'ask'>('show');
  useEffect(() => {
    setStage('show');
    let alive = true;
    (async () => {
      if (data.letter) {
        const info = letterByLower.get(data.letter)!;
        await say(`This is ${info.upper}. Big ${info.upper}, little ${info.lower}.`);
        await say(`${info.upper} makes the sound`, { interrupt: false });
        await playPhoneme(info.sound);
        await say(`like ${info.keyword}.`, { interrupt: false });
      } else if (data.number !== undefined) {
        await say(`This is the number ${data.number}.`);
        if (data.number > 0) await say(`Let's count to ${data.number}. ${[...Array(data.number)].map((_, i) => i + 1).join(', ')}.`, { interrupt: false });
      }
      if (alive) setStage('ask');
      if (alive) say(q.prompt.replace(/^This is [^.]+\. /, ''), { interrupt: false });
    })();
    return () => { alive = false; };
  }, [data, q.prompt]);

  if (stage === 'show') {
    const info = data.letter ? letterByLower.get(data.letter)! : null;
    return (
      <div className="intro">
        {info ? (
          <>
            <div className="intro-letters"><span className="glyph glyph-xl">{info.upper}</span><span className="glyph glyph-xl">{info.lower}</span></div>
            <button className="pic-btn" onClick={() => playPhoneme(info.sound)} aria-label={`hear the ${info.lower} sound`}><Art k={info.keyword} size={150} /><span>{info.keyword}</span></button>
          </>
        ) : (
          <>
            <div className="glyph glyph-xl num">{data.number}</div>
            <VisualView v={{ type: 'dots', value: data.number ?? 0, art: 'star' }} />
          </>
        )}
        <button className="btn big" onClick={() => { setStage('ask'); say(q.prompt.replace(/^This is [^.]+\. /, '')); }}>Next ▶</button>
      </div>
    );
  }
  return <Choice q={q} data={data.follow} hint={hint} reveal={reveal} onAnswer={onAnswer} />;
}

// ------------------------------------------------------------------ arrange
export function Arrange({ data, hint, reveal, onAnswer }: IProps<ArrangeData>) {
  const n = data.answer.length;
  const labelOf = useMemo(() => new Map(data.tiles.map((t) => [t.id, t])), [data]);
  const [slots, setSlots] = useState<(string | null)[]>(() => Array(n).fill(null));
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [bad, setBad] = useState<number[]>([]);
  useEffect(() => { setSlots(Array(n).fill(null)); setBad([]); }, [data, n]);
  useEffect(() => { if (reveal) setSlots(data.answer.slice()); }, [reveal, data.answer]);
  const used = new Set(slots.filter(Boolean) as string[]);
  const bank = data.tiles.filter((t) => !used.has(t.id));
  const answerLabels = data.answer.map((id) => labelOf.get(id)!.label);

  const speakTile = (id: string) => {
    const t = labelOf.get(id)!;
    if (data.style === 'sounds' || data.style === 'letters') { if (t.speak) playPhoneme(t.speak); }
    else say(t.speak ?? t.label);
  };

  // Check whenever every slot is filled (once per arrangement).
  const lastChecked = useRef('');
  useEffect(() => {
    const key = slots.join('|');
    if (slots.some((x) => x === null)) { lastChecked.current = ''; return; }
    if (reveal || key === lastChecked.current) return;
    lastChecked.current = key;
    check(slots);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots, reveal]);

  const check = (next: (string | null)[]) => {
    if (next.some((x) => x === null)) return;
    const labels = next.map((id) => labelOf.get(id!)!.label);
    const ok = labels.every((l, i) => l === answerLabels[i]);
    if (ok) { onAnswer({ correct: true }); return; }
    const wrongIdx = labels.map((l, i) => (l === answerLabels[i] ? -1 : i)).filter((i) => i >= 0);
    setBad(wrongIdx);
    onAnswer({ correct: false, chose: labels.join(data.style === 'words' ? ' ' : ''), partial: 1 - wrongIdx.length / n });
    // keep the correct ones in place and send the others back to the bank
    setTimeout(() => { setSlots((s) => (s.join('|') === next.join('|') ? s.map((x, i) => (wrongIdx.includes(i) ? null : x)) : s)); setBad([]); }, 900);
  };

  const place = (id: string, at?: number) => {
    if (reveal) return;
    sfx.drop();
    speakTile(id);
    setSlots((s) => {
      const next = s.slice();
      const target = at !== undefined && next[at] === null ? at : next.indexOf(null);
      if (target < 0) return s;
      next[target] = id;
      return next;
    });
  };
  const remove = (i: number) => { if (!reveal) setSlots((s) => s.map((x, j) => (j === i ? null : x))); };

  // Pointer-based dragging that works with fingers and mice.
  const onDown = (e: React.PointerEvent, id: string) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ id, x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent) => { if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY }); };
  const onUp = (e: React.PointerEvent, id: string) => {
    if (!drag) return;
    const el = document.elementsFromPoint(e.clientX, e.clientY).find((x) => (x as HTMLElement).dataset?.slot !== undefined) as HTMLElement | undefined;
    setDrag(null);
    place(id, el ? Number(el.dataset.slot) : undefined);
  };

  const ghost = data.showGhost || hint >= 3;
  return (
    <div className={`arrange style-${data.style}`}>
      {data.picture && <button className="pic-btn" onClick={() => say(wordOf(data.picture!).word)} aria-label="hear the word"><Art k={data.picture} size={140} /></button>}
      <div className="slots">
        {data.style === 'train' && <span className="engine" aria-hidden="true" />}
        {slots.map((id, i) => (
          <button key={i} data-slot={i} className={`slot ${id ? 'filled' : ''} ${bad.includes(i) ? 'is-wrong' : ''}`} onClick={() => id && remove(i)} aria-label={id ? `${labelOf.get(id)!.label}, tap to remove` : `empty space ${i + 1}`}>
            {id ? <TileFace t={labelOf.get(id)!} style={data.style} /> : ghost ? <span className="ghost">{data.style === 'pictures' ? i + 1 : answerLabels[i]}</span> : data.style === 'pictures' ? <span className="ghost">{i + 1}</span> : null}
          </button>
        ))}
      </div>
      <div className="bank">
        {bank.map((t) => (
          <button key={t.id} className={`tile ${drag?.id === t.id ? 'dragging' : ''}`} style={drag?.id === t.id ? { position: 'fixed', left: drag.x - 40, top: drag.y - 40, zIndex: 50, pointerEvents: 'none' } : undefined}
            onPointerDown={(e) => onDown(e, t.id)} onPointerMove={onMove} onPointerUp={(e) => onUp(e, t.id)} onClick={(e) => { if (e.detail === 0) place(t.id); }}
            aria-label={t.label}>
            <TileFace t={t} style={data.style} />
          </button>
        ))}
      </div>
    </div>
  );
}

function TileFace({ t, style }: { t: { label: string; art?: string }; style: ArrangeData['style'] }) {
  if (style === 'pictures') return <span className="tile-pic">{t.art && <Art k={t.art} size={64} />}<small>{t.label}</small></span>;
  return <span>{t.label}</span>;
}

// ------------------------------------------------------------------ pairs
export function Pairs({ data, reveal, onAnswer }: IProps<PairsData>) {
  const cards = useMemo(() => {
    const list = data.pairs.flatMap((p) => [{ id: `${p.key}:a`, key: p.key, v: p.a }, { id: `${p.key}:b`, key: p.key, v: p.b }]);
    if (data.memory) return list.sort(() => Math.random() - 0.5);
    return list;
  }, [data]);
  const [open, setOpen] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const mistakes = useRef(0);
  useEffect(() => { setOpen([]); setDone([]); mistakes.current = 0; }, [data]);
  useEffect(() => { if (reveal) setDone(data.pairs.map((p) => p.key)); }, [reveal, data.pairs]);

  const flip = (c: { id: string; key: string; v: any }) => {
    if (reveal || done.includes(c.key) || open.includes(c.id) || open.length === 2) return;
    sfx.tap();
    if (c.v.type === 'text') say(c.v.value);
    if (c.v.type === 'art') say(c.key);
    if (c.v.type === 'letter') { const l = letterByLower.get(c.key); if (l) say(c.v.value === l.upper ? `big ${l.upper}` : `little ${l.lower}`); }
    const next = [...open, c.id];
    setOpen(next);
    if (next.length === 2) {
      const [a, b] = next.map((id) => cards.find((x) => x.id === id)!);
      if (a.key === b.key) {
        setTimeout(() => {
          sfx.correct();
          const d = [...done, a.key];
          setDone(d); setOpen([]);
          if (d.length === data.pairs.length) {
            // Memory games naturally involve misses; only count them as mistakes
            // when they go well beyond what remembering needs.
            const allowed = data.memory ? data.pairs.length + 1 : 0;
            onAnswer({ correct: true, partial: mistakes.current <= allowed ? 1 : 0.5 });
          }
        }, 400);
      } else {
        mistakes.current++;
        setTimeout(() => setOpen([]), data.memory ? 1100 : 600);
        if (!data.memory) onAnswer({ correct: false, chose: b.key });
      }
    }
  };

  return (
    <div className={`pairs ${data.memory ? 'memory' : 'match'}`}>
      {(data.memory ? [cards] : [cards.filter((c) => c.id.endsWith(':a')), cards.filter((c) => c.id.endsWith(':b')).sort(() => Math.random() - 0.5)]).map((col, ci) => (
        <div key={ci} className="pair-col">
          {col.map((c) => {
            const shown = !data.memory || open.includes(c.id) || done.includes(c.key);
            return (
              <button key={c.id} className={`card ${shown ? 'up' : 'down'} ${done.includes(c.key) ? 'matched' : ''} ${open.includes(c.id) ? 'open' : ''}`} onClick={() => flip(c)} aria-label={shown ? String((c.v as any).value) : 'hidden card'}>
                {shown ? <VisualView v={c.v} size="sm" /> : <span className="card-back">?</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ clap
export function Clap({ data, hint, reveal, onAnswer }: IProps<ClapData>) {
  const [claps, setClaps] = useState(0);
  const [lit, setLit] = useState(-1);
  useEffect(() => { setClaps(0); }, [data]);
  useEffect(() => {
    if (!reveal && hint < 2) return;
    let alive = true;
    (async () => {
      for (let i = 0; i < data.syllables.length && alive; i++) {
        setLit(i);
        if (reveal) setClaps(i + 1);
        sfx.clap();
        await say(data.syllables[i], { rate: 0.8 });
        await new Promise((r) => setTimeout(r, 250));
      }
      if (alive) setLit(-1);
    })();
    return () => { alive = false; };
  }, [hint, reveal, data]);
  const showSplit = hint >= 2 || reveal;
  return (
    <div className="clap">
      <button className="pic-btn" onClick={() => say(wordOf(data.word).word)} aria-label="hear the word"><Art k={data.word} size={150} /></button>
      <div className="word-big">{showSplit ? data.syllables.map((s, i) => <span key={i} className={`syl ${lit === i ? 'lit' : ''}`}>{s}</span>) : wordOf(data.word).word}</div>
      <div className="claps" aria-live="polite">{[...Array(claps)].map((_, i) => <i key={i} className="clap-dot" />)}</div>
      <div className="row">
        <button className="drum" onClick={() => { if (reveal) return; sfx.clap(); setClaps((c) => Math.min(c + 1, 6)); }} aria-label="clap">
          <Art k="drum" size={120} />
        </button>
        <div className="col">
          <button className="btn" onClick={() => setClaps(0)} disabled={reveal}>↺ Again</button>
          <button className="btn primary big" disabled={claps === 0 || reveal} onClick={() => { const ok = claps === data.syllables.length; onAnswer({ correct: ok, chose: String(claps) }); if (!ok) setClaps(0); }}>✓ Done</button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ speak
type SR = { start(): void; stop(): void; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean; maxAlternatives: number };
const SpeechRec: (new () => SR) | undefined = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : undefined;

function similar(heard: string, target: string) {
  const a = heard.toLowerCase().replace(/[^a-z ]/g, '');
  const b = target.toLowerCase();
  if (a.split(' ').includes(b) || a.includes(b)) return true;
  // small edit distance allowance for children's voices and accents
  const d = (x: string, y: string) => {
    const m = [...Array(x.length + 1)].map((_, i) => [i, ...Array(y.length).fill(0)]);
    for (let j = 1; j <= y.length; j++) m[0][j] = j;
    for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    return m[x.length][y.length];
  };
  return a.split(' ').some((w) => d(w, b) <= Math.max(1, Math.floor(b.length / 3)));
}

/**
 * Pronunciation practice. Speech recognition is optional and only used when
 * a parent has switched the microphone on. A failed recognition is never
 * marked wrong: the child simply moves on to a touch activity instead. No
 * audio is recorded or stored.
 */
export function Speak({ q, data, hint, reveal, onAnswer, micEnabled }: IProps<SpeakData>) {
  const [mode, setMode] = useState<'say' | 'listening' | 'touch'>('say');
  const [heard, setHeard] = useState('');
  const w = wordOf(data.word);
  useEffect(() => { setMode('say'); setHeard(''); }, [data]);
  const canListen = !!SpeechRec && !!micEnabled;
  const listen = () => {
    if (!SpeechRec) return setMode('touch');
    const r = new SpeechRec();
    r.lang = 'en-GB';
    r.interimResults = false;
    r.maxAlternatives = 5;
    let got = false;
    r.onresult = (e: any) => {
      const alts: string[] = [...e.results[0]].map((x: any) => x.transcript);
      setHeard(alts[0] ?? '');
      if (alts.some((t) => similar(t, w.word))) { got = true; onAnswer({ correct: true }); }
    };
    r.onerror = () => {};
    r.onend = () => { if (!got) { say("I couldn't quite hear that. Let's touch it instead!"); setMode('touch'); } };
    setMode('listening');
    try { r.start(); setTimeout(() => r.stop(), 4000); } catch { setMode('touch'); }
  };
  if (mode === 'touch') return <><p className="hint-line">Touch the {w.word}.</p><Choice q={q} data={data.fallback} hint={hint} reveal={reveal} onAnswer={onAnswer} /></>;
  return (
    <div className="speak">
      <button className="pic-btn" onClick={() => say(w.syllables.join('... '), { rate: 0.8 })} aria-label="hear it again"><Art k={w.id} size={170} /></button>
      <div className="word-big">{w.syllables.map((s, i) => <span key={i} className="syl">{s}</span>)}</div>
      {canListen ? (
        <button className={`btn big mic ${mode === 'listening' ? 'on' : ''}`} onClick={listen} disabled={mode === 'listening'}>{mode === 'listening' ? '👂 Listening…' : '🎤 Say it'}</button>
      ) : (
        <button className="btn big primary" onClick={() => { say(`Great! Now touch the ${w.word}.`); setMode('touch'); }}>I said it! ▶</button>
      )}
      {canListen && <button className="btn" onClick={() => setMode('touch')}>Touch instead</button>}
      {heard && <p className="hint-line">I heard “{heard}”.</p>}
    </div>
  );
}

export function SoundButton({ phonemes, wordText }: { phonemes: string[]; wordText?: string }) {
  const [lit, setLit] = useState(-1);
  return (
    <span className="sound-blocks">
      {phonemes.map((p, i) => <button key={i} className={`sound-block ${lit === i ? 'lit' : ''}`} onClick={() => playPhoneme(p)} aria-label={`sound ${p}`}>{p}</button>)}
      <button className="btn" onClick={() => soundOut(phonemes, wordText, setLit)} aria-label="blend the sounds">▶ blend</button>
    </span>
  );
}
