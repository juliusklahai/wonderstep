// Runs a list of questions with the WonderSteps mistake-correction flow:
// 1 gentle encouragement and another try, 2 replay the instruction,
// 3 a sound or visual hint, 4 highlight the answer, 5 demonstrate it.
// A demonstrated question comes back later as a similar question so the
// child can show they now understand it on their own.
import { useCallback, useEffect, useRef, useState } from 'react';
import { playPhoneme, say, sfx, soundOut, stopSpeaking } from '../../audio/audio';
import { numberWord } from '../../engine/generators';
import type { Question, Result } from '../../engine/types';
import { PhaserStage, type StageApi } from '../../game/PhaserStage';
import type { StageState } from '../../game/PlayScene';
import { Pip, type Mood } from '../Mascot';
import { useStore, type Outcome } from '../store';
import { Arrange, Choice, Clap, Intro, Pairs, SoundButton, Speak } from './Interactions';
import { StoryReader } from './StoryReader';
import { Trace } from './Trace';

const PRAISE = ['Brilliant!', 'Well done!', 'You did it!', 'Super!', 'Great thinking!', "Yes, that's right!", 'Wonderful!'];
const PERSIST = ['You kept trying. Well done!', 'Great job not giving up!', 'You worked it out!'];
const ENCOURAGE = ['Good try! Have another go.', "Almost! Let's look again.", 'You can do it. Try again!', "Hmm, not quite. Let's think."];
const STIMULUS = new Set(['sound-detective', 'word-blocks', 'assessment']);
const DONE_TASKS = new Set(['dragInto', 'dragOut', 'share', 'tapCount']);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

export interface RunnerProps {
  questions: Question[];
  onFinish(outcomes: Outcome[]): void;
  onExit(): void;
  title: string;
  assessment?: boolean;
  /** assessment only: lets the caller skip remaining probes in an area */
  shouldSkip?(q: Question, history: { q: Question; correct: boolean }[]): boolean;
}

export function LessonRunner({ questions, onFinish, onExit, title, assessment, shouldSkip }: RunnerProps) {
  const { record, settings, profile, updateProfile } = useStore();
  const [queue, setQueue] = useState<Question[]>(questions);
  const [idx, setIdx] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [hint, setHint] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [locked, setLocked] = useState(false);
  const [mood, setMood] = useState<Mood>('talk');
  const [bubble, setBubble] = useState('');
  const [stageState, setStageState] = useState<StageState | null>(null);
  const stage = useRef<StageApi | null>(null);
  const t0 = useRef(Date.now());
  const firstMs = useRef<number | null>(null);
  const firstChoice = useRef<string | undefined>(undefined);
  const outcomes = useRef<Outcome[]>([]);
  const history = useRef<{ q: Question; correct: boolean }[]>([]);
  const requeued = useRef(new Set<string>());
  const busy = useRef(false);

  const q = queue[idx];

  const playStimulus = useCallback(async (qq: Question) => {
    if (qq.soundHint?.phonemes && STIMULUS.has(qq.gameType)) {
      await new Promise((r) => setTimeout(r, 200));
      if (qq.gameType === 'word-blocks' || qq.soundHint.phonemes.length > 1) await soundOut(qq.soundHint.phonemes);
      else { await playPhoneme(qq.soundHint.phonemes[0]); await new Promise((r) => setTimeout(r, 300)); await playPhoneme(qq.soundHint.phonemes[0]); }
    }
  }, []);

  const ask = useCallback(async (qq: Question) => {
    setMood('talk');
    setBubble('');
    if (qq.data.kind !== 'intro' && qq.data.kind !== 'story') await say(qq.prompt);
    await playStimulus(qq);
    setMood('idle');
    t0.current = Date.now();
  }, [playStimulus]);

  useEffect(() => {
    if (!q) return;
    setWrong(0); setHint(0); setHintsUsed(0); setReveal(false); setLocked(false); setStageState(null);
    firstMs.current = null; firstChoice.current = undefined; busy.current = false;
    t0.current = Date.now();
    ask(q);
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id]);

  const advance = useCallback(() => {
    setTimeout(() => {
      let next = idx + 1;
      if (assessment && shouldSkip) while (next < queue.length && shouldSkip(queue[next], history.current)) next++;
      if (next >= queue.length) { onFinish(outcomes.current); return; }
      setIdx(next);
    }, 1100);
  }, [idx, queue, onFinish, assessment, shouldSkip]);

  const finishQuestion = useCallback((correct: boolean, attempts: number, hints: number) => {
    const ms = firstMs.current ?? Date.now() - t0.current;
    const o = record(q, { correct, attempts, hints, ms, chose: firstChoice.current });
    outcomes.current.push(o);
    history.current.push({ q, correct: correct && attempts === 1 });
    if (q.data.kind === 'story' && profile && !profile.storiesRead.includes(q.data.storyId)) updateProfile((p) => ({ storiesRead: [...p.storiesRead, (q.data as any).storyId] }));
    return o;
  }, [q, record, profile, updateProfile]);

  const giveHint = useCallback(async (level: number) => {
    if (!q) return;
    setHint(level);
    if (level === 1) { setMood('talk'); await say(q.prompt); await playStimulus(q); }
    if (level === 2) {
      setMood('point');
      const h = q.soundHint;
      if (h?.phonemes) await soundOut(h.phonemes, undefined);
      if (h?.say) await say(h.say, { interrupt: false });
      if (!h) await say(q.prompt, { interrupt: false });
    }
    if (level >= 3) { setMood('point'); stage.current?.highlight(); await say('Look here!'); }
    setMood('idle');
  }, [q, playStimulus]);

  const demonstrate = useCallback(async (attempts: number, hints: number) => {
    busy.current = true;
    setLocked(true);
    setReveal(true);
    setMood('point');
    setBubble("Let's do it together.");
    await say("Watch me. Let's do it together.");
    if (stage.current && (q.data.kind === 'scene' || q.data.kind === 'arcade')) await stage.current.demonstrate((n) => { sfx.count(n); say(numberWord(n), { interrupt: false }); });
    else await new Promise((r) => setTimeout(r, 1200));
    finishQuestion(false, attempts, hints + 1);
    // bring a similar question back later in the lesson
    if (q.similar && !requeued.current.has(q.lessonId + q.skillIds.join())) {
      requeued.current.add(q.lessonId + q.skillIds.join());
      const again = q.similar();
      setQueue((qs) => { const c = qs.slice(); c.splice(Math.min(idx + 3, c.length), 0, again); return c; });
    }
    setMood('encourage');
    await say("Now you know! We'll try one like this again soon.", { interrupt: false });
    advance();
  }, [q, idx, finishQuestion, advance]);

  const onAnswer = useCallback(async (r: Result) => {
    if (!q || locked || busy.current) return;
    if (firstMs.current === null) firstMs.current = Date.now() - t0.current;
    if (r.correct) {
      busy.current = true;
      setLocked(true);
      stage.current?.lock();
      // memory games may report a correct finish with many misses
      const attempts = wrong + 1 + (r.partial !== undefined && r.partial < 1 && q.data.kind === 'pairs' ? 1 : 0);
      finishQuestion(true, attempts, hintsUsed);
      sfx.correct();
      setMood('celebrate');
      const msg = assessment ? pick(['Great!', 'Nice!', 'Super!']) : wrong > 0 ? pick(PERSIST) : pick(PRAISE);
      setBubble(msg);
      await say(msg);
      advance();
      return;
    }
    if (firstChoice.current === undefined) firstChoice.current = r.chose;
    const w = wrong + 1;
    setWrong(w);
    sfx.tryAgain();
    if (assessment) {
      // No retries and no "wrong" in the assessment: just move on kindly.
      busy.current = true;
      setLocked(true);
      stage.current?.lock();
      finishQuestion(false, 1, 0);
      setMood('encourage');
      const msg = pick(["Thanks! Let's try another.", 'Good try! Next one.', 'Ooh, tricky! Here is another.']);
      setBubble(msg);
      await say(msg);
      advance();
      return;
    }
    setMood('encourage');
    const msg = pick(ENCOURAGE);
    setBubble(msg);
    await say(msg);
    // Mastery checks hold hints back a little longer.
    const step = q.check ? w - 1 : w;
    if (step === 1) await giveHint(1);
    else if (step === 2) { setHintsUsed((h) => h + 1); await giveHint(2); }
    else if (step === 3) { setHintsUsed((h) => h + 1); await giveHint(3); }
    else if (step >= 4) await demonstrate(w + 1, hintsUsed + (q.check ? 0 : 0));
  }, [q, locked, wrong, hintsUsed, assessment, finishQuestion, advance, giveHint, demonstrate]);

  const askHelp = async () => {
    if (locked) return;
    const next = Math.min(3, Math.max(hint, 1) + 1);
    setHintsUsed((h) => h + 1);
    await giveHint(next);
  };

  if (!q) return null;
  const kind = q.data.kind;
  const sceneTask = kind === 'scene' ? q.data.task.type : null;
  const doneTask = sceneTask && DONE_TASKS.has(sceneTask);

  const stageCb = {
    onCorrect: () => onAnswer({ correct: true }),
    onWrong: (chose: string) => onAnswer({ correct: false, chose }),
    onTap: (w: string, ok: boolean | null) => { if (ok === false) say(`That is ${/^[aeiou]/.test(w) ? 'an' : 'a'} ${w}.`); else if (ok === null) say(w); },
    onCount: (n: number) => { sfx.count(n); say(numberWord(n)); },
    onState: (s: StageState) => setStageState(s)
  };

  return (
    <div className={`runner kind-${kind}`}>
      <header className="runner-top">
        <button className="icon-btn" onClick={() => { stopSpeaking(); onExit(); }} aria-label="back to map">⌂</button>
        <div className="progress-dots" aria-label={`question ${idx + 1} of ${queue.length}`}>
          {queue.map((x, i) => <i key={x.id} className={i < idx ? 'done' : i === idx ? 'now' : ''} />)}
        </div>
        <button className="icon-btn" onClick={() => giveHint(1)} aria-label="hear the instruction again">🔊</button>
        {!assessment && <button className="icon-btn" onClick={askHelp} disabled={locked || (q.check && wrong === 0)} aria-label="get a hint">💡</button>}
      </header>

      <div className="prompt-line">
        {q.cue && <span className="cue">{q.cue}</span>}
        <span className="prompt-text">{q.data.kind === 'story' ? title : q.display ?? q.prompt}</span>
        {q.soundHint?.phonemes && (STIMULUS.has(q.gameType) || hint >= 2) && <SoundButton phonemes={q.soundHint.phonemes} />}
      </div>

      <main className="play-area">
        {(kind === 'scene' || kind === 'arcade') && (
          <div className="stage-wrap">
            <PhaserStage data={q.data as any} qid={q.id} cb={stageCb} opts={{ reducedMotion: settings.reducedMotion, leftHanded: settings.leftHanded }} onApi={(a) => (stage.current = a)} label={q.prompt} />
            {doneTask && (
              <div className="stage-controls">
                {stageState && sceneTask !== 'share' && <span className="counter">{sceneTask === 'tapCount' ? stageState.found : stageState.moved}</span>}
                {stageState && sceneTask === 'share' && <span className="counter">{stageState.left} | {stageState.right}</span>}
                <button className="btn primary big" disabled={locked} onClick={() => { const r = stage.current?.evaluate(); if (r) onAnswer(r); }}>✓ Done</button>
              </div>
            )}
          </div>
        )}
        {kind === 'choice' && <Choice key={q.id} q={q} data={q.data} hint={hint} reveal={reveal} onAnswer={onAnswer} />}
        {kind === 'intro' && <Intro key={q.id} q={q} data={q.data} hint={hint} reveal={reveal} onAnswer={onAnswer} />}
        {kind === 'arrange' && <Arrange key={q.id} q={q} data={q.data} hint={hint} reveal={reveal} onAnswer={onAnswer} />}
        {kind === 'pairs' && <Pairs key={q.id} q={q} data={q.data} hint={hint} reveal={reveal} onAnswer={onAnswer} />}
        {kind === 'clap' && <Clap key={q.id} q={q} data={q.data} hint={hint} reveal={reveal} onAnswer={onAnswer} />}
        {kind === 'speak' && <Speak key={q.id} q={q} data={q.data} hint={hint} reveal={reveal} onAnswer={onAnswer} micEnabled={settings.micEnabled} />}
        {kind === 'trace' && <Trace key={q.id} data={q.data} hint={hint} reveal={reveal} onAnswer={onAnswer} />}
        {kind === 'story' && <StoryReader key={q.id} storyId={q.data.storyId} onDone={() => onAnswer({ correct: true })} />}
      </main>

      <div className="pip-corner"><Pip mood={mood} size={110} outfit={profile?.outfit} say={bubble || undefined} /></div>
    </div>
  );
}
