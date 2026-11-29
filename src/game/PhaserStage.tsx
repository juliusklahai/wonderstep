import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import type { ArcadeData, SceneData } from '../engine/types';
import { ArcadeScene } from './ArcadeScene';
import { PlayScene, STAGE_H, STAGE_W, type StageCallbacks, type StageOptions } from './PlayScene';
import { loadTextures } from './textures';

export interface StageApi {
  highlight(): void;
  demonstrate(count: (n: number) => void): Promise<void>;
  evaluate(): { correct: boolean; chose: string };
  lock(): void;
}

interface Props {
  data: SceneData | ArcadeData;
  qid: string;
  cb: StageCallbacks;
  opts: StageOptions;
  onApi(api: StageApi | null): void;
  label: string;
}

/** Hosts one Phaser game and restarts its scene for every new question. */
export function PhaserStage({ data, qid, cb, opts, onApi, label }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Phaser.Game | null>(null);
  const cbRef = useRef(cb);
  cbRef.current = cb;

  useEffect(() => {
    let cancelled = false;
    loadTextures().then(() => {
      if (cancelled || !host.current) return;
      game.current = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host.current,
        width: STAGE_W,
        height: STAGE_H,
        transparent: true,
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        input: { activePointers: 3 },
        render: { antialias: true, powerPreference: 'low-power' },
        fps: { target: 45, min: 20 },
        banner: false,
        scene: []
      });
      game.current.scene.add('play', PlayScene, false);
      game.current.scene.add('arcade', ArcadeScene, false);
      start();
    });
    return () => { cancelled = true; onApi(null); game.current?.destroy(true); game.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const proxy: StageCallbacks = {
    onCorrect: () => cbRef.current.onCorrect(),
    onWrong: (c) => cbRef.current.onWrong(c),
    onTap: (w, ok) => cbRef.current.onTap(w, ok),
    onCount: (n) => cbRef.current.onCount(n),
    onState: (s) => cbRef.current.onState(s)
  };

  function start() {
    const g = game.current;
    if (!g) return;
    const key = data.kind === 'arcade' ? 'arcade' : 'play';
    for (const k of ['play', 'arcade']) if (k !== key && g.scene.isActive(k)) g.scene.stop(k);
    if (g.scene.isActive(key)) g.scene.stop(key);
    g.scene.start(key, { data, cb: proxy, opts });
    const scene = () => g.scene.getScene(key) as PlayScene | ArcadeScene;
    onApi({
      highlight: () => scene().highlight(),
      demonstrate: (count) => scene().demonstrate(count),
      evaluate: () => scene().evaluate(),
      lock: () => scene().lock()
    });
  }

  useEffect(() => { if (game.current) start(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [qid]);

  return <div ref={host} className="stage" role="application" aria-label={label} />;
}
