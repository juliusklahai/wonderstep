// Gentle "arcade" games: letter balloons that float up and fish that swim by.
// Targets move slowly at a steady pace and never run out, so there is no
// time pressure: children win by recognising, not by being fast.
import Phaser from 'phaser';
import type { ArcadeData } from '../engine/types';
import type { StageCallbacks, StageOptions } from './PlayScene';
import { STAGE_H, STAGE_W } from './PlayScene';
import { ensureTexture } from './textures';

const COLORS = [0xef7b7b, 0xf6c945, 0x8fd16a, 0x5aa0e6, 0xb48be0, 0xf39a4a];

interface Mover { c: Phaser.GameObjects.Container; uid: string; label: string; correct: boolean; vx: number; vy: number; caught: boolean; base: number }

export class ArcadeScene extends Phaser.Scene {
  private d!: ArcadeData;
  private cb!: StageCallbacks;
  private opts!: StageOptions;
  private movers: Mover[] = [];
  private caught = 0;
  private done = false;
  private speed = 1;

  constructor() { super('arcade'); }

  init(x: { data: ArcadeData; cb: StageCallbacks; opts: StageOptions }) {
    this.d = x.data; this.cb = x.cb; this.opts = x.opts; this.movers = []; this.caught = 0; this.done = false;
    this.speed = x.opts.reducedMotion ? 0.35 : 1;
  }

  create() {
    const fish = this.d.mode === 'fish';
    this.add.image(0, 0, ensureTexture(this, fish ? 'bg:underwater' : 'bg:playground')).setOrigin(0).setDisplaySize(STAGE_W, STAGE_H);
    this.d.items.forEach((it, i) => {
      const color = COLORS[i % COLORS.length];
      const parts: Phaser.GameObjects.GameObject[] = [];
      if (fish) {
        const body = this.add.image(0, 0, ensureTexture(this, 'art:fish')).setDisplaySize(240, 240).setTint(0xffffff);
        parts.push(body, this.add.circle(-10, 0, 58, 0xffffff, 0.92));
      } else {
        parts.push(
          this.add.line(0, 0, 0, 95, 0, 230, 0x2d3b1f).setLineWidth(3).setOrigin(0),
          this.add.ellipse(0, 0, 170, 200, color).setStrokeStyle(6, 0x2d3b1f),
          this.add.ellipse(-36, -46, 34, 56, 0xffffff, 0.45),
          this.add.triangle(0, 104, -14, 0, 14, 0, 0, -14, color).setStrokeStyle(4, 0x2d3b1f)
        );
      }
      const t = this.add.text(fish ? -10 : 0, 0, it.label, { fontFamily: it.font ?? 'Fredoka, "Trebuchet MS", sans-serif', fontSize: fish ? '72px' : '96px', color: '#1f2a14', fontStyle: 'bold' }).setOrigin(0.5);
      parts.push(t);
      const cols = 4;
      const x = 200 + (i % cols) * ((STAGE_W - 400) / (cols - 1)) + (Math.random() - 0.5) * 80;
      // balloons start spread over the sky so there is something to pop straight away
      const y = fish ? 260 + Math.floor(i / cols) * 300 + (i % 2) * 60 : 380 + Math.floor(i / cols) * 360 + (i % cols) * 70;
      const c = this.add.container(x, y, parts).setSize(fish ? 220 : 180, fish ? 160 : 210);
      c.setInteractive({ useHandCursor: true });
      const m: Mover = { c, uid: it.uid, label: it.label, correct: it.correct, vx: fish ? (i % 2 ? -1 : 1) * (55 + Math.random() * 25) : 0, vy: fish ? 0 : -(60 + Math.random() * 30), caught: false, base: y };
      if (fish && m.vx < 0) (parts[0] as Phaser.GameObjects.Image).setFlipX(true);
      c.on('pointerdown', () => this.hit(m));
      this.movers.push(m);
    });
    if (typeof location !== 'undefined' && location.search.includes('qa=1')) (window as any).__wsObjects = () => this.movers.filter((m) => !m.caught && m.c.active).map((m) => ({ x: m.c.x / STAGE_W, y: m.c.y / STAGE_H, where: 'free' }));
  }

  update(_t: number, dtMs: number) {
    const dt = (dtMs / 1000) * this.speed;
    for (const m of this.movers) {
      if (m.caught) continue;
      m.c.x += m.vx * dt;
      m.c.y += m.vy * dt;
      if (this.d.mode === 'fish') {
        m.c.y = m.base + Math.sin((m.c.x + m.base) / 90) * 20;
        if (m.c.x > STAGE_W + 140) m.c.x = -140;
        if (m.c.x < -140) m.c.x = STAGE_W + 140;
      } else {
        m.c.x += Math.sin(m.c.y / 70) * 0.6;
        if (m.c.y < -260) m.c.y = STAGE_H + 160;
      }
    }
  }

  private hit(m: Mover) {
    if (this.done || m.caught) return;
    if (m.correct) {
      m.caught = true;
      this.caught++;
      this.cb.onTap(m.label, true);
      this.cb.onCount(this.caught);
      if (this.d.mode === 'balloons') {
        for (let i = 0; i < 10; i++) {
          const p = this.add.circle(m.c.x, m.c.y, 10, COLORS[i % COLORS.length]);
          this.tweens.add({ targets: p, x: m.c.x + Math.cos(i) * 160, y: m.c.y + Math.sin(i) * 160, alpha: 0, duration: 500, onComplete: () => p.destroy() });
        }
        m.c.destroy();
      } else {
        this.tweens.add({ targets: m.c, y: 80, x: STAGE_W - 140 - this.caught * 60, scale: 0.4, duration: 600 });
      }
      this.cb.onState({ moved: 0, outside: 0, left: 0, right: 0, found: this.caught, needed: this.d.needed });
      if (this.caught >= this.d.needed) { this.done = true; this.time.delayedCall(450, () => this.cb.onCorrect()); }
    } else {
      this.cb.onTap(m.label, false);
      if (!this.opts.reducedMotion) this.tweens.add({ targets: m.c, angle: { from: -12, to: 12 }, duration: 80, yoyo: true, repeat: 2, onComplete: () => m.c.setAngle(0) });
      this.cb.onWrong(m.label);
    }
  }

  highlight() {
    this.speed = 0.3; // slow everything down so the child can look carefully
    for (const m of this.movers.filter((x) => x.correct && !x.caught)) {
      const g = this.add.circle(0, 0, 120, 0xffe36b, 0.5);
      m.c.addAt(g, 0);
      this.tweens.add({ targets: g, scale: 1.2, alpha: 0.2, yoyo: true, repeat: -1, duration: 450 });
    }
  }

  async demonstrate(count: (n: number) => void) {
    this.speed = 0;
    for (const m of this.movers.filter((x) => x.correct && !x.caught)) {
      if (this.done) break;
      this.hit(m);
      count(this.caught);
      await new Promise((r) => this.time.delayedCall(700, r));
    }
  }

  evaluate() { return { correct: this.caught >= this.d.needed, chose: '' }; }
  lock() { this.done = true; }
}
