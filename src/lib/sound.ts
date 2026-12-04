// Звуки интерфейса: свуши переходов и клик (Kenney, CC0), без фонового гула.
// Звук привязан к началу перехода между главами:
//   start — переход с витрины вниз;
//   main  — все остальные переходы (шаги по составу, лозунг, линейка), вверх и вниз;
//   click — кнопка меню и пункты меню.
// Браузер разрешает звук только после действия пользователя — включаемся на первом жесте.

import { asset } from './asset';

export type Sfx = 'start' | 'main' | 'click';
const NAMES: Sfx[] = ['start', 'main', 'click'];
const LEVEL: Record<Sfx, number> = { start: 0.42, main: 0.3, click: 0.14 };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers: Partial<Record<Sfx, AudioBuffer>> = {};
let want = true;
let lockedUntil = 0;
const subs = new Set<(on: boolean) => void>();

async function load() {
  const c = ctx!;
  await Promise.all(
    NAMES.map(async (k) => {
      try {
        const res = await fetch(asset(`/sfx/${k}.mp3`));
        buffers[k] = await c.decodeAudioData(await res.arrayBuffer());
      } catch {}
    }),
  );
}

/** Первый жест пользователя: создаём аудио и подгружаем звуки */
export function unlockSound() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = want ? 1 : 0;
    master.connect(ctx.destination);
    load();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

/** Пока меню само прокручивает страницу, звуки прокрутки молчат — слышен только клик */
export function lockScrollSounds(ms = 1800) {
  lockedUntil = performance.now() + ms;
}
export const scrollSoundsLocked = () => performance.now() < lockedUntil;

export function sfx(name: Sfx, gain = 1) {
  if (!want || !ctx || !master || ctx.state !== 'running') return;
  const buf = buffers[name];
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = LEVEL[name] * gain;
  src.connect(g).connect(master);
  src.start();
}

export function toggleSound() {
  want = !want;
  if (master && ctx) master.gain.setTargetAtTime(want ? 1 : 0, ctx.currentTime, 0.05);
  subs.forEach((f) => f(want));
}

export function onSound(f: (on: boolean) => void) {
  subs.add(f);
  f(want);
  return () => {
    subs.delete(f);
  };
}
