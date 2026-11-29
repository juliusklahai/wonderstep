// The interactive scene engine. It renders a scene definition from
// content/scenes.json as separate, touchable sprites over a backdrop and runs
// one task on it: tap, tap all, tap a number of things, drag into a basket,
// take out of a basket, or share between two children.
import Phaser from 'phaser';
import { sceneById } from '../content';
import type { PlacedObject, SceneData } from '../engine/types';
import { ensureTexture } from './textures';

export interface StageCallbacks {
  onCorrect(): void;
  onWrong(chose: string): void;
  onTap(word: string, correct: boolean | null): void;
  onCount(n: number): void;
  onState(s: StageState): void;
}
export interface StageState { moved: number; outside: number; left: number; right: number; found: number; needed: number }
export interface StageOptions { reducedMotion: boolean; leftHanded: boolean }

type Where = 'free' | 'basket' | 'left' | 'right';
interface Obj { def: PlacedObject; img: Phaser.GameObjects.Image; where: Where; home: { x: number; y: number }; size: number; found: boolean; badge?: Phaser.GameObjects.Container; initial: Where }

export const STAGE_W = 1600;
export const STAGE_H = 1000;

export class PlayScene extends Phaser.Scene {
  private data_!: SceneData;
  private cb!: StageCallbacks;
  private opts!: StageOptions;
  private objs: Obj[] = [];
  private zones: Record<string, Phaser.Geom.Rectangle> = {};
  private zoneArt: Record<string, Phaser.GameObjects.Image> = {};
  private done = false;
  private tappedCount = 0;
  private counters: Record<string, Phaser.GameObjects.Text> = {};
  private hintFx: Phaser.GameObjects.GameObject[] = [];

  constructor() { super('play'); }

  init(d: { data: SceneData; cb: StageCallbacks; opts: StageOptions }) {
    this.data_ = d.data; this.cb = d.cb; this.opts = d.opts;
    this.objs = []; this.zones = {}; this.zoneArt = {}; this.done = false; this.tappedCount = 0; this.counters = {}; this.hintFx = [];
  }

  create() {
    const def = sceneById.get(this.data_.sceneId)!;
    this.add.image(0, 0, ensureTexture(this, `bg:${def.background}`)).setOrigin(0).setDisplaySize(STAGE_W, STAGE_H);
    const task = this.data_.task;
    const containers = this.data_.showContainers ?? [];

    for (const c of def.containers.filter((x) => containers.includes(x.id))) {
      const w = c.w * STAGE_W, h = c.h * STAGE_H;
      let x = c.x * STAGE_W;
      if (this.opts.leftHanded && containers.length === 1) x = STAGE_W - x; // basket on the left for left-handed play
      const y = c.y * STAGE_H;
      const art = this.add.image(x, y, ensureTexture(this, `art:${c.art}`)).setDisplaySize(c.id === 'basket' ? w : h, h);
      this.zoneArt[c.id] = art;
      // the drop zone is a little larger than the art, so small fingers succeed
      this.zones[c.id] = new Phaser.Geom.Rectangle(x - w * 0.7, y - h * 1.2, w * 1.4, h * 1.7);
      if (c.id !== 'basket') {
        this.add.ellipse(x, y + h * 0.35, w * 1.1, h * 0.35, 0xffffff, 0.35).setDepth(-1 + 2);
        this.counters[c.id] = this.add.text(x, y - h * 0.75, '0', { fontFamily: 'Fredoka, "Trebuchet MS", sans-serif', fontSize: '56px', color: '#1f5130', backgroundColor: '#ffffffcc', padding: { x: 18, y: 4 } }).setOrigin(0.5).setDepth(5);
      }
    }

    // Layout: for container tasks the free objects sit on a grid in the top
    // part of the stage; otherwise they use the scene's (shuffled) slots.
    const free = this.data_.objects.filter((o) => !o.inContainer);
    const inBasket = this.data_.objects.filter((o) => o.inContainer);
    const useGrid = containers.length > 0;
    const grid = useGrid ? this.gridPositions(free.length) : [];
    free.forEach((o, i) => {
      const slot = def.slots[o.slot] ?? def.slots[i % def.slots.length];
      const p = useGrid ? grid[i] : { x: slot.x * STAGE_W, y: slot.y * STAGE_H, s: slot.size * STAGE_W };
      this.addObj(o, p.x, p.y, p.s, 'free');
    });
    inBasket.forEach((o) => this.addObj(o, 0, 0, 90, (o.inContainer as Where) ?? 'basket'));
    this.layoutContainers(false);

    if (this.data_.equation) {
      this.add.text(STAGE_W / 2, 70, this.data_.equation, { fontFamily: 'Fredoka, "Trebuchet MS", sans-serif', fontSize: '72px', color: '#1f5130', backgroundColor: '#fffbe6ee', padding: { x: 30, y: 8 } }).setOrigin(0.5).setDepth(10);
    }

    this.input.on('drag', (_p: Phaser.Input.Pointer, img: Phaser.GameObjects.Image, x: number, y: number) => { img.x = x; img.y = y; });
    this.input.on('dragstart', (_p: Phaser.Input.Pointer, img: Phaser.GameObjects.Image) => { this.tweens.killTweensOf(img); img.setDepth(20); });
    this.input.on('dragend', (_p: Phaser.Input.Pointer, img: Phaser.GameObjects.Image) => this.dropped(img));
    this.emitState();
    void task;
    // QA hook for automated play-testing (?qa=1): exposes object positions only.
    if (typeof location !== 'undefined' && location.search.includes('qa=1')) (window as any).__wsObjects = () => this.objs.map((o) => ({ x: o.img.x / STAGE_W, y: o.img.y / STAGE_H, where: o.where }));
  }

  private gridPositions(n: number) {
    const cols = Math.min(n, n > 8 ? 6 : 4);
    const rows = Math.ceil(n / cols);
    const cellW = STAGE_W * 0.86 / cols;
    const cellH = Math.min(220, STAGE_H * 0.58 / rows);
    const s = Math.min(cellW, cellH) * 0.82;
    const out: { x: number; y: number; s: number }[] = [];
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      out.push({ x: STAGE_W * 0.07 + cellW * (c + 0.5) + (r % 2 ? 12 : -12), y: 210 + cellH * (r + 0.5), s });
    }
    return out;
  }

  private addObj(def: PlacedObject, x: number, y: number, size: number, where: Where) {
    const sceneObj = sceneById.get(this.data_.sceneId)?.objects.find((o) => o.word === def.word);
    const img = this.add.image(x, y, ensureTexture(this, `art:${def.art}`)).setDisplaySize(size, size);
    const r = 128 * Math.min(1, (sceneObj?.hit ?? 0.5) * 2) * 1.0;
    img.setInteractive({ hitArea: new Phaser.Geom.Circle(128, 128, r), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true, draggable: this.isDraggable(where) });
    img.setData('uid', def.uid);
    const obj: Obj = { def, img, where, home: { x, y }, size: where === 'free' ? size : 130, found: false, initial: where };
    this.objs.push(obj);
    if (!this.opts.reducedMotion) {
      this.tweens.add({ targets: img, y: y - 8, duration: 1400 + Math.random() * 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: Math.random() * 600 });
    }
    img.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.getDistance() > 18) return; // it was a drag, not a tap
      this.tapped(obj);
    });
  }

  private isDraggable(where: Where) {
    const t = this.data_.task.type;
    if (t === 'dragInto') return true;
    if (t === 'dragOut') return where === 'basket';
    if (t === 'share') return true;
    return false;
  }

  private layoutContainers(animate: boolean) {
    for (const id of Object.keys(this.zones)) {
      const items = this.objs.filter((o) => o.where === id);
      const art = this.zoneArt[id];
      const cols = id === 'basket' ? 5 : 3;
      const size = id === 'basket' ? 78 : 70;
      items.forEach((o, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        const x = art.x + (c - (Math.min(items.length, cols) - 1) / 2) * size * 0.95;
        const y = art.y - art.displayHeight * (id === 'basket' ? 0.28 : 0.9) - r * size * 0.75;
        this.tweens.killTweensOf(o.img);
        if (animate && !this.opts.reducedMotion) this.tweens.add({ targets: o.img, x, y, displayWidth: size, displayHeight: size, duration: 180 });
        else { o.img.setPosition(x, y); o.img.setDisplaySize(size, size); }
        o.img.setDepth(6 + r);
      });
      if (this.counters[id]) this.counters[id].setText(String(items.length));
    }
  }

  private stateNow(): StageState {
    const moved = this.objs.filter((o) => o.initial === 'free' && o.where === 'basket').length;
    const outside = this.objs.filter((o) => o.where === 'free').length;
    return {
      moved: this.data_.task.type === 'dragOut' ? this.objs.filter((o) => o.initial === 'basket' && o.where === 'free').length : moved,
      outside,
      left: this.objs.filter((o) => o.where === 'left').length,
      right: this.objs.filter((o) => o.where === 'right').length,
      found: this.data_.task.type === 'tapCount' ? this.tappedCount : this.objs.filter((o) => o.found).length,
      needed: 'count' in this.data_.task ? this.data_.task.count : 'targets' in this.data_.task ? this.data_.task.targets.length : (this.data_.task as any).total ?? 0
    };
  }
  private emitState() { this.cb.onState(this.stateNow()); }

  private dropped(img: Phaser.GameObjects.Image) {
    const obj = this.objs.find((o) => o.img === img)!;
    const t = this.data_.task;
    const zoneAt = Object.entries(this.zones).find(([, r]) => r.contains(img.x, img.y))?.[0] as Where | undefined;
    if (t.type === 'dragInto') {
      if (zoneAt === 'basket' && obj.where !== 'basket') {
        obj.where = 'basket';
        this.cb.onCount(this.stateNow().moved);
      } else if (!zoneAt && obj.where === 'basket') {
        obj.where = 'free';
        obj.home = { x: img.x, y: img.y };
      }
    } else if (t.type === 'dragOut') {
      if (!zoneAt && obj.where === 'basket') {
        obj.where = 'free';
        obj.home = { x: Phaser.Math.Clamp(img.x, 80, STAGE_W - 80), y: Phaser.Math.Clamp(img.y, 200, 640) };
        this.cb.onCount(this.stateNow().moved);
      } else if (zoneAt === 'basket' && obj.where === 'free') {
        obj.where = 'basket';
      }
    } else if (t.type === 'share') {
      if (zoneAt === 'left' || zoneAt === 'right') obj.where = zoneAt;
      else { obj.where = 'free'; obj.home = { x: img.x, y: img.y }; }
    }
    if (obj.where === 'free') {
      this.tweens.add({ targets: img, x: obj.home.x, y: obj.home.y, displayWidth: obj.size, displayHeight: obj.size, duration: 160 });
      img.setDepth(1);
    }
    this.layoutContainers(true);
    this.emitState();
  }

  private mark(obj: Obj, n?: number) {
    obj.found = true;
    const ring = this.add.circle(obj.img.x, obj.img.y, obj.img.displayWidth * 0.58).setStrokeStyle(10, 0x4caf50).setDepth(obj.img.depth - 0.5);
    const label = this.add.text(obj.img.x + obj.img.displayWidth * 0.35, obj.img.y - obj.img.displayHeight * 0.4, n !== undefined ? String(n) : '✓', { fontFamily: 'Fredoka, "Trebuchet MS", sans-serif', fontSize: '54px', color: '#fff', backgroundColor: '#2e8b45', padding: { x: 14, y: 2 } }).setOrigin(0.5).setDepth(30);
    obj.badge = this.add.container(0, 0, [ring, label]);
    if (!this.opts.reducedMotion) this.tweens.add({ targets: obj.img, scale: obj.img.scale * 1.15, yoyo: true, duration: 160 });
  }

  private wiggle(img: Phaser.GameObjects.Image) {
    if (this.opts.reducedMotion) return;
    this.tweens.add({ targets: img, angle: { from: -10, to: 10 }, duration: 70, yoyo: true, repeat: 3, onComplete: () => img.setAngle(0) });
  }

  private tapped(obj: Obj) {
    if (this.done) return;
    const t = this.data_.task;
    const uid = obj.def.uid;
    if (t.type === 'tap') {
      const ok = t.targets.includes(uid);
      this.cb.onTap(obj.def.word, ok);
      if (ok) { this.mark(obj); this.finish(); }
      else { this.wiggle(obj.img); this.cb.onWrong(obj.def.word); }
    } else if (t.type === 'tapAll') {
      if (obj.found) return;
      const ok = t.targets.includes(uid);
      if (ok) {
        const n = this.objs.filter((o) => o.found).length + 1;
        this.mark(obj, n);
        this.cb.onTap(obj.def.word, true);
        this.cb.onCount(n);
        this.emitState();
        if (t.targets.every((id) => this.objs.find((o) => o.def.uid === id)?.found)) this.finish();
      } else { this.wiggle(obj.img); this.cb.onTap(obj.def.word, false); this.cb.onWrong(obj.def.word); }
    } else if (t.type === 'tapCount') {
      if (obj.found) { // tap again to undo, so a child can fix a miscount
        obj.found = false; obj.badge?.destroy(); this.tappedCount--; this.renumber(); this.emitState(); return;
      }
      if (t.candidates.includes(uid)) {
        this.tappedCount++;
        this.mark(obj, this.tappedCount);
        this.cb.onCount(this.tappedCount);
        this.emitState();
      } else { this.wiggle(obj.img); this.cb.onTap(obj.def.word, false); this.cb.onWrong(obj.def.word); }
    } else {
      this.cb.onTap(obj.def.word, null);
    }
  }

  private renumber() {
    let n = 0;
    for (const o of this.objs) if (o.found) { o.badge?.destroy(); this.markSilently(o, ++n); }
  }
  private markSilently(o: Obj, n: number) {
    const r = this.opts.reducedMotion; this.opts.reducedMotion = true; this.mark(o, n); this.opts.reducedMotion = r;
  }

  private finish() {
    this.done = true;
    this.clearHints();
    this.time.delayedCall(350, () => this.cb.onCorrect());
  }

  /** For tasks the child confirms with the Done button. */
  evaluate(): { correct: boolean; chose: string } {
    const t = this.data_.task;
    const s = this.stateNow();
    if (t.type === 'dragInto' || t.type === 'dragOut') return { correct: s.moved === t.count, chose: String(s.moved) };
    if (t.type === 'tapCount') return { correct: s.found === t.count, chose: String(s.found) };
    if (t.type === 'share') return { correct: s.outside === 0 && s.left === s.right, chose: `${s.left}-${s.right}` };
    return { correct: false, chose: '' };
  }

  lock() { this.done = true; this.input.enabled = false; }

  private clearHints() { this.hintFx.forEach((g) => g.destroy()); this.hintFx = []; }

  private pulse(img: Phaser.GameObjects.Image | Phaser.GameObjects.Image[]) {
    for (const i of Array.isArray(img) ? img : [img]) {
      const glow = this.add.circle(i.x, i.y, i.displayWidth * 0.62, 0xffe36b, 0.45).setDepth(i.depth - 0.5);
      this.hintFx.push(glow);
      this.tweens.add({ targets: glow, scale: 1.15, alpha: 0.2, yoyo: true, repeat: -1, duration: 500 });
    }
  }

  highlight() {
    this.clearHints();
    const t = this.data_.task;
    if (t.type === 'tap' || t.type === 'tapAll') this.pulse(this.objs.filter((o) => t.targets.includes(o.def.uid) && !o.found).map((o) => o.img));
    else if (t.type === 'tapCount') this.pulse(this.objs.filter((o) => t.candidates.includes(o.def.uid) && !o.found).slice(0, Math.max(0, t.count - this.tappedCount)).map((o) => o.img));
    else if (t.type === 'dragInto') { this.pulse(this.zoneArt.basket); this.pulse(this.objs.filter((o) => o.where === 'free').slice(0, Math.max(0, t.count - this.stateNow().moved)).map((o) => o.img)); }
    else if (t.type === 'dragOut') this.pulse(this.zoneArt.basket);
    else if (t.type === 'share') { this.pulse(this.zoneArt.left); this.pulse(this.zoneArt.right); }
  }

  /** Shows the correct answer step by step. Resolves when finished. */
  async demonstrate(count: (n: number) => void): Promise<void> {
    this.clearHints();
    const t = this.data_.task;
    const wait = (ms: number) => new Promise((r) => this.time.delayedCall(ms, r));
    this.done = true;
    if (t.type === 'tap' || t.type === 'tapAll') {
      let n = this.objs.filter((o) => o.found).length;
      for (const o of this.objs.filter((x) => t.targets.includes(x.def.uid) && !x.found)) { this.mark(o, t.type === 'tapAll' ? ++n : undefined); count(n); await wait(650); }
    } else if (t.type === 'tapCount') {
      for (const o of this.objs) if (o.found) { o.found = false; o.badge?.destroy(); }
      this.tappedCount = 0;
      for (const o of this.objs.filter((x) => t.candidates.includes(x.def.uid)).slice(0, t.count)) { this.mark(o, ++this.tappedCount); count(this.tappedCount); await wait(650); }
    } else if (t.type === 'dragInto' || t.type === 'dragOut') {
      // reset, then move exactly the right number, counting aloud
      for (const o of this.objs) o.where = o.initial;
      this.layoutContainers(false);
      for (const o of this.objs.filter((x) => x.where === 'free')) { o.img.setPosition(o.home.x, o.home.y); }
      const movers = t.type === 'dragInto' ? this.objs.filter((o) => o.where === 'free').slice(0, t.count) : this.objs.filter((o) => o.where === 'basket').slice(0, t.count);
      let i = 0;
      for (const o of movers) {
        o.where = t.type === 'dragInto' ? 'basket' : 'free';
        if (t.type === 'dragOut') { o.home = { x: 250 + i * 160, y: 360 }; this.tweens.add({ targets: o.img, x: o.home.x, y: o.home.y, displayWidth: 140, displayHeight: 140, duration: 300 }); }
        this.layoutContainers(true);
        count(++i);
        await wait(700);
      }
    } else if (t.type === 'share') {
      for (const o of this.objs) o.where = 'free';
      let i = 0;
      for (const o of this.objs) { o.where = i % 2 ? 'right' : 'left'; i++; this.layoutContainers(true); count(Math.ceil(i / 2)); await wait(500); }
    }
    this.emitState();
    await wait(400);
  }
}
