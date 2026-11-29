// Illustrated read-along stories with word-by-word highlighting. Children can
// tap any word to hear it, have a page read to them, or read it themselves.
import { useEffect, useRef, useState } from 'react';
import { storyById, wordById } from '../../content';
import { say, soundOut, stopSpeaking } from '../../audio/audio';
import { Art } from '../Visual';

export function StoryReader({ storyId, onDone }: { storyId: string; onDone(): void }) {
  const story = storyById.get(storyId)!;
  const [page, setPage] = useState(0);
  const [lit, setLit] = useState(-1);
  const token = useRef(0);
  const p = story.pages[page];
  const words = p.text.split(' ');

  const readAloud = async () => {
    const my = ++token.current;
    for (let i = 0; i < words.length; i++) {
      if (my !== token.current) return;
      setLit(i);
      await say(words[i].replace(/[^A-Za-z']/g, ''), { interrupt: false, rate: 0.85 });
    }
    if (my === token.current) setLit(-1);
  };
  useEffect(() => { token.current++; setLit(-1); if (page === 0) say(story.title); return () => { token.current++; }; }, [page, story.title]);

  const tapWord = (w: string, i: number) => {
    token.current++;
    stopSpeaking();
    setLit(i);
    const clean = w.replace(/[^A-Za-z']/g, '').toLowerCase();
    const entry = wordById.get(clean);
    // decodable words are sounded out, then said; others are just said
    if (entry?.decodable && entry.word.length <= 4) soundOut(entry.phonemes, entry.word).then(() => setLit(-1));
    else say(clean).then(() => setLit(-1));
  };

  return (
    <div className="story">
      <h2 className="story-title">{story.title}</h2>
      <div className="story-page">
        <div className="story-art">{p.art.map((a, i) => <Art key={i} k={a} size={p.art.length > 3 ? 70 : 120} />)}</div>
        <p className="story-text">
          {words.map((w, i) => <button key={i} className={`sword ${lit === i ? 'lit' : ''}`} onClick={() => tapWord(w, i)}>{w}</button>)}
        </p>
      </div>
      <div className="row">
        <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="previous page">◀</button>
        <button className="btn primary" onClick={readAloud}>🔊 Read to me</button>
        <span className="page-dots">{story.pages.map((_, i) => <i key={i} className={i === page ? 'on' : ''} />)}</span>
        {page < story.pages.length - 1
          ? <button className="btn big" onClick={() => setPage(page + 1)} aria-label="next page">▶</button>
          : <button className="btn big primary" onClick={() => { token.current++; onDone(); }}>The end ✓</button>}
      </div>
    </div>
  );
}
