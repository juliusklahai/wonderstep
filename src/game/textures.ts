// Rasterises the SVG art once into images Phaser can use as textures.
import { ART_KEYS, artDataUrl } from '../art/objects';
import { BACKGROUND_KEYS, backgroundDataUrl } from '../art/backgrounds';

const images = new Map<string, HTMLImageElement>();
let ready: Promise<void> | null = null;

function load(key: string, url: string, w: number, h: number) {
  return new Promise<void>((resolve) => {
    const img = new Image(w, h);
    img.onload = () => { images.set(key, img); resolve(); };
    img.onerror = () => resolve();
    img.src = url;
  });
}

export function loadTextures(): Promise<void> {
  ready ??= Promise.all([
    ...ART_KEYS.map((k) => load(`art:${k}`, artDataUrl(k, 256), 256, 256)),
    ...BACKGROUND_KEYS.map((k) => load(`bg:${k}`, backgroundDataUrl(k), 1600, 1000))
  ]).then(() => undefined);
  return ready;
}

export function ensureTexture(scene: Phaser.Scene, key: string) {
  if (scene.textures.exists(key)) return key;
  const img = images.get(key);
  if (img) scene.textures.addImage(key, img);
  return scene.textures.exists(key) ? key : '__MISSING';
}
