// Letter and number tracing. The glyph is rendered into an offscreen mask;
// the child's finger strokes are scored on how much of the shape they cover
// and how much they stay inside it. A start dot and arrow show where to begin.
import { useEffect, useRef, useState } from 'react';
import { say, sfx } from '../../audio/audio';
import type { Result, TraceData } from '../../engine/types';

const SIZE = 360;
const FONT = '700 330px Fredoka, "Trebuchet MS", sans-serif';

function glyphPoints(glyph: string) {
  const c = document.createElement('canvas');
  c.width = SIZE; c.height = SIZE;
  const g = c.getContext('2d')!;
  g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(glyph, SIZE / 2, SIZE / 2 + 16);
  const d = g.getImageData(0, 0, SIZE, SIZE).data;
  const pts: [number, number][] = [];
  for (let y = 0; y < SIZE; y += 8) for (let x = 0; x < SIZE; x += 8) if (d[(y * SIZE + x) * 4 + 3] > 128) pts.push([x, y]);
  // the start point: the top-most, then left-most filled pixel
  const start = pts.reduce((a, b) => (b[1] < a[1] || (b[1] === a[1] && b[0] < a[0]) ? b : a), pts[0] ?? [SIZE / 2, SIZE / 2]);
  return { pts, start };
}

export function scoreTrace(glyphPts: [number, number][], drawn: [number, number][], brush = 26) {
  if (!drawn.length || !glyphPts.length) return { coverage: 0, inside: 0 };
  const near = (a: [number, number], b: [number, number], r: number) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 <= r * r;
  const covered = glyphPts.filter((p) => drawn.some((d) => near(p, d, brush))).length;
  const inside = drawn.filter((d) => glyphPts.some((p) => near(p, d, 18))).length;
  return { coverage: covered / glyphPts.length, inside: inside / drawn.length };
}

export function Trace({ data, hint, reveal, onAnswer }: { data: TraceData; hint: number; reveal: boolean; onAnswer(r: Result): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<[number, number][]>([]);
  const drawing = useRef(false);
  const [info, setInfo] = useState<{ pts: [number, number][]; start: [number, number] } | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    document.fonts?.ready.then(() => setInfo(glyphPoints(data.glyph)));
    strokes.current = [];
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.glyph]);
  useEffect(() => { redraw(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [info, hint, reveal]);

  function redraw() {
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, SIZE, SIZE);
    g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = reveal ? '#8fd16a' : hint >= 3 ? '#ffe9a0' : '#e9f3df';
    g.fillText(data.glyph, SIZE / 2, SIZE / 2 + 16);
    g.setLineDash([10, 12]); g.lineWidth = 4; g.strokeStyle = '#9bbf8a';
    g.strokeText(data.glyph, SIZE / 2, SIZE / 2 + 16);
    g.setLineDash([]);
    if (info) {
      g.fillStyle = '#4caf50';
      g.beginPath(); g.arc(info.start[0], info.start[1] + 6, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = '700 18px sans-serif'; g.fillText('1', info.start[0], info.start[1] + 7);
    }
    g.strokeStyle = '#1f5130'; g.lineWidth = 22; g.lineCap = 'round'; g.lineJoin = 'round';
    let prev: [number, number] | null = null;
    for (const p of strokes.current) {
      if (p[0] < 0) { prev = null; continue; }
      if (prev) { g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(p[0], p[1]); g.stroke(); }
      prev = p;
    }
  }

  const pos = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE];
  };
  const down = (e: React.PointerEvent) => { if (reveal) return; drawing.current = true; canvas.current!.setPointerCapture(e.pointerId); strokes.current.push(pos(e)); redraw(); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; strokes.current.push(pos(e)); redraw(); };
  const up = () => { if (!drawing.current) return; drawing.current = false; strokes.current.push([-1, -1]); };

  const check = () => {
    if (!info) return;
    const drawn = strokes.current.filter((p) => p[0] >= 0);
    const { coverage, inside } = scoreTrace(info.pts, drawn);
    const ok = coverage >= 0.62 && inside >= 0.7;
    setTries((t) => t + 1);
    if (ok) { sfx.correct(); onAnswer({ correct: true, partial: coverage }); }
    else {
      say(coverage < 0.62 ? 'Keep going, cover the whole shape.' : 'Try to stay inside the lines.');
      onAnswer({ correct: false, chose: `coverage ${Math.round(coverage * 100)}%`, partial: coverage });
      strokes.current = []; redraw();
    }
  };

  return (
    <div className="trace">
      <canvas ref={canvas} width={SIZE} height={SIZE} className="trace-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label={`trace ${data.glyph}`} />
      <div className="row">
        <button className="btn" onClick={() => { strokes.current = []; redraw(); }} disabled={reveal}>↺ Clear</button>
        <button className="btn primary big" onClick={check} disabled={reveal}>✓ Done</button>
      </div>
      {tries > 0 && !reveal && <p className="hint-line">Start at the green dot.</p>}
    </div>
  );
}
