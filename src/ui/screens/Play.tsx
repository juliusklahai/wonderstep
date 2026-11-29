import { useEffect, useMemo, useState } from 'react';
import { lessonById } from '../../content';
import { say, sfx } from '../../audio/audio';
import { buildAssessment, shouldSkip, type Probe } from '../../engine/assessment';
import { buildSession, type SessionItem } from '../../engine/curriculum';
import { generate } from '../../engine/generators';
import { BADGES, chestFor, starsFor } from '../../engine/rewards';
import { makeRng } from '../../engine/rng';
import type { Question } from '../../engine/types';
import { Pip } from '../Mascot';
import { useStore, type Outcome } from '../store';
import { LessonRunner } from '../play/LessonRunner';

function Celebration({ outcomes, title, onDone, chest }: { outcomes: Outcome[]; title: string; onDone(): void; chest?: { gems: number; stars: number } }) {
  const { newBadges, clearBadges, profile } = useStore();
  const stars = starsFor(outcomes);
  const [opened, setOpened] = useState(!chest);
  useEffect(() => { sfx.fanfare(); say(stars === 3 ? 'Amazing work!' : stars === 2 ? 'Great work!' : 'Well done for trying so hard!'); }, [stars]);
  return (
    <div className="screen celebrate">
      <Pip mood="celebrate" size={180} outfit={profile?.outfit} />
      <h2>{title}</h2>
      <div className="big-stars" aria-label={`${stars} stars`}>{[1, 2, 3].map((i) => <span key={i} className={i <= stars ? 'on' : ''}>★</span>)}</div>
      <p className="muted">{outcomes.filter((o) => o.independent).length} on your own · {outcomes.filter((o) => o.correct && !o.independent).length} with a little help</p>
      {chest && (
        <button className={`chest ${opened ? 'open' : ''}`} onClick={() => { setOpened(true); sfx.fanfare(); }} aria-label="treasure chest">
          <span className="chest-lid" /><span className="chest-box" />
          <span className="chest-label">{opened ? `+${chest.gems} 💎  +${chest.stars} ⭐` : `Inside: ${chest.gems} 💎 and ${chest.stars} ⭐. Tap to open!`}</span>
        </button>
      )}
      {newBadges.length > 0 && (
        <div className="new-badges">{newBadges.map((b) => { const x = BADGES.find((y) => y.id === b)!; return <div key={b} className="badge-card">🏅 <b>{x.name}</b><small>{x.desc}</small></div>; })}</div>
      )}
      <button className="btn big primary" disabled={!opened} onClick={() => { clearBadges(); onDone(); }}>Back to the map ▶</button>
    </div>
  );
}

export function AssessmentScreen() {
  const { profile, updateProfile, go, beginSession, endSession } = useStore();
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState<Outcome[] | null>(null);
  const probes = useMemo(() => buildAssessment(makeRng(), profile?.age ?? 5), [profile?.age]);
  if (!profile) return null;
  if (!started) {
    return (
      <div className="screen intro-screen">
        <Pip mood="jump" size={200} outfit={profile.outfit} say={`Hi ${profile.name}! Let's play my picnic game so I can get to know you.`} />
        <button className="btn big primary" onClick={() => { beginSession('assessment'); say(`Hi ${profile.name}! Let's play my picnic game. Just do your best. It's fine if something is tricky!`); setStarted(true); }}>Let's play! ▶</button>
        <button className="btn ghost-btn" onClick={() => { updateProfile({ assessed: true }); go({ name: 'map' }); }}>Skip for now</button>
      </div>
    );
  }
  if (done) return <Celebration outcomes={done} title="Thanks for playing with me!" onDone={() => go({ name: 'map' })} />;
  return (
    <LessonRunner
      title="Pip's picnic"
      questions={probes}
      assessment
      shouldSkip={(q, h) => shouldSkip((q as Probe).area, h.map((x) => ({ area: (x.q as Probe).area, correct: x.correct })))}
      onExit={() => go({ name: 'map' })}
      onFinish={async (o) => { await endSession(); updateProfile((p) => ({ assessed: true, wallet: { ...p.wallet, stars: p.wallet.stars + 3 } })); setDone(o); }}
    />
  );
}

export function LessonScreen({ lessonId }: { lessonId: string }) {
  const { records, go, beginSession, endSession, updateProfile } = useStore();
  const lesson = lessonById.get(lessonId)!;
  const [done, setDone] = useState<Outcome[] | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const questions = useMemo(() => generate(lesson, { rng: makeRng(), records }), [lessonId]);
  useEffect(() => { beginSession('free'); }, [beginSession]);
  if (done) return <Celebration outcomes={done} title={lesson.title} onDone={() => go({ name: 'world', world: lesson.world })} />;
  return (
    <LessonRunner title={lesson.title} questions={questions} onExit={() => { endSession(); go({ name: 'world', world: lesson.world }); }}
      onFinish={async (o) => { await endSession(); const s = starsFor(o, lesson.scoring.stars); updateProfile((p) => ({ wallet: { ...p.wallet, stars: p.wallet.stars + s } })); setDone(o); }} />
  );
}

const SEGMENT_INTRO: Record<SessionItem['segment'], string> = {
  warmup: "Let's warm up!", revision: "Let's remember something we learned.", new: 'Time for something new!', adventure: 'Adventure time!',
  practice: "Let's practise a tricky one.", check: 'Show me what you know! Try it on your own first.', assigned: 'Your grown-up picked this one for you.'
};

export function SessionScreen() {
  const { profile, records, go, beginSession, endSession, updateProfile } = useStore();
  const plan = useMemo(() => buildSession({ records, minutes: profile?.minutes ?? 10, rng: makeRng(), assigned: profile?.assigned, lastAccuracy: profile?.lastAccuracy }),
    // the plan is fixed when the session starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []);
  const [step, setStep] = useState(-1);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [all, setAll] = useState<Outcome[]>([]);
  const [finished, setFinished] = useState<{ chest: { gems: number; stars: number } } | null>(null);
  const [startedAt] = useState(Date.now());

  useEffect(() => { beginSession('daily'); }, [beginSession]);
  useEffect(() => {
    if (step < 0 || step >= plan.items.length) return;
    const item = plan.items[step];
    const lesson = lessonById.get(item.lessonId)!;
    const l = item.params ? { ...lesson, params: { ...lesson.params, ...item.params } } : lesson;
    setQuestions(generate(l, { rng: makeRng(), records, check: item.check }, item.questions));
    say(SEGMENT_INTRO[item.segment]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const finish = async (outs: Outcome[]) => {
    await endSession();
    const chest = chestFor(outs.length, outs.filter((o) => o.independent).length);
    updateProfile((p) => ({ wallet: { ...p.wallet, gems: p.wallet.gems + chest.gems, stars: p.wallet.stars + chest.stars + starsFor(outs) }, assigned: p.assigned.filter((a) => !plan.items.some((i) => i.lessonId === a)) }));
    setFinished({ chest });
  };

  if (!profile) return null;
  if (finished) {
    const long = Date.now() - startedAt > profile.minutes * 60000 * 1.2;
    return <Celebration outcomes={all} title={long ? "Great learning! Time for a break: stretch, drink some water and play outside." : "Today's adventure is complete!"} chest={finished.chest} onDone={() => go({ name: 'map' })} />;
  }
  if (step < 0) {
    return (
      <div className="screen intro-screen">
        <Pip mood="talk" size={170} outfit={profile.outfit} say={`Here's our adventure for today, ${profile.name}!`} />
        <ol className="plan">
          {plan.items.map((it, i) => <li key={i} className={`seg seg-${it.segment}`}><b>{SEGMENT_INTRO[it.segment].replace(/[!.].*$/, '')}</b><span>{lessonById.get(it.lessonId)?.title}</span></li>)}
          <li className="seg seg-celebrate"><b>Celebrate!</b><span>Treasure chest</span></li>
        </ol>
        <button className="btn big primary" onClick={() => setStep(0)}>Start ▶</button>
        <button className="btn ghost-btn" onClick={() => go({ name: 'map' })}>Back</button>
      </div>
    );
  }
  const item = plan.items[step];
  if (!questions.length) return <div className="loading">…</div>;
  return (
    <LessonRunner
      key={step}
      title={lessonById.get(item.lessonId)!.title}
      questions={questions}
      onExit={() => { finish(all); }}
      onFinish={(o) => {
        const next = [...all, ...o];
        setAll(next);
        setQuestions([]);
        if (step + 1 >= plan.items.length) finish(next);
        else setStep(step + 1);
      }}
    />
  );
}
