// Навигация по главам: какая глава сейчас на экране (её интерфейс показан) и переходы между ними.

import { useSyncExternalStore } from 'react';
import { getLenis } from './scroll';
import { scrollSoundsLocked, sfx } from './sound';
import { ANCHORS, closestSection, sectionTop } from './story';

export const nav = {
  /** Индекс главы, интерфейс которой показан (ANCHORS) */
  index: 0,
  /** Идёт переход — колесо ждёт */
  locked: false,
  /** Длительность текущего перехода, с — интерфейс новой главы появляется к его середине */
  duration: 0,
  animating: false,
  /** Когда закончился последний переход — от этого считаем, можно ли листать дальше */
  unlockedAt: 0,
  /** Когда начался текущий переход */
  startedAt: 0,
};

const subs = new Set<() => void>();
export function setNavIndex(i: number) {
  if (nav.index === i) return;
  nav.index = i;
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const useNavIndex = () =>
  useSyncExternalStore(
    subscribe,
    () => nav.index,
    () => 0,
  );

/** Быстрый старт и долгое мягкое торможение — переход откликается сразу, а садится плавно */
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
/** Крупные сцены (витрина, вкус, последний факт, лозунг) — 1.5 с, шаги фактов — 1 с */
const SLOW = [0, 1, 5, 6];
export const durationFrom = (from: number) => (SLOW.includes(from) ? 1.5 : 1);

let unlock: ReturnType<typeof setTimeout> | undefined;

/** Перейти к главе i (индекс экрана). from — откуда (для длительности). */
export function goTo(i: number, opts: { duration?: number; silent?: boolean } = {}) {
  const lenis = getLenis();
  if (!lenis) return;
  const to = Math.max(0, Math.min(ANCHORS.length - 1, i));
  // свуш — в момент старта: с витрины вниз — «start», остальные переходы — «main»
  const from = closestSection(window.scrollY);
  if (!opts.silent && from !== to && !scrollSoundsLocked()) sfx(from === 0 && to === 1 ? 'start' : 'main');
  const dur = opts.duration ?? durationFrom(nav.index);
  nav.duration = dur;
  nav.startedAt = performance.now();
  nav.locked = true;
  nav.animating = true;
  setNavIndex(to);
  lenis.scrollTo(sectionTop(to), {
    duration: dur,
    easing: easeOutCubic,
    lock: true,
    force: true,
    onComplete: () => {
      nav.animating = false;
    },
  });
  clearTimeout(unlock);
  unlock = setTimeout(() => {
    nav.locked = false;
    nav.animating = false;
    nav.unlockedAt = performance.now();
  }, dur * 1000);
}

export const anchorIndex = (id: string) => (ANCHORS as readonly string[]).indexOf(id);
