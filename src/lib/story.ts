// Главы страницы и положение прокрутки по ним.
// story — точный снимок прокрутки; view3d — он же, но с инерцией: 3D догоняет прокрутку,
// а не прибито к ней, — от этого движение получается «весомым».

import { getLenis } from './scroll';

const { exp } = Math;

export const ANCHORS = ['hero', 'focus', 'f0', 'f1', 'f2', 'f3', 'statement', 'lineup', 'faq'] as const;
export type AnchorId = (typeof ANCHORS)[number];
/** Все экраны по порядку — для поиска ближайшего и звуков переходов */
export const SECTIONS = ['hero', 'focus', 'f0', 'f1', 'f2', 'f3', 'statement', 'lineup', 'faq', 'join', 'loop'] as const;
export type SectionId = (typeof SECTIONS)[number];

const tops: Partial<Record<SectionId, number>> = {};
let vh = 800;

/** Перемерить главы (ресайз, смена языка, загрузка шрифтов, раскрытый вопрос FAQ). */
export function measureChapters() {
  vh = window.innerHeight;
  for (const id of SECTIONS) {
    const el = document.getElementById(id);
    if (el) tops[id] = el.getBoundingClientRect().top + window.scrollY;
  }
}

/** Точка, где бесконечная прокрутка перескакивает на начало (= витрина) */
export function scrollLimit() {
  const l = getLenis();
  return l ? l.limit : document.documentElement.scrollHeight - vh;
}

export const chapterTop = (id: SectionId) => tops[id] ?? 0;
export const sectionTop = (i: number) => chapterTop(SECTIONS[Math.max(0, Math.min(SECTIONS.length - 1, i))]);
/** Индекс ближайшего экрана к положению прокрутки */
export function closestSection(y: number) {
  let best = 0;
  let dist = Infinity;
  SECTIONS.forEach((id, i) => {
    if (tops[id] === undefined) return;
    const d = Math.abs(tops[id]! - y);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const enter = (id: SectionId, y: number) => (tops[id] === undefined ? 0 : clamp01((y - (tops[id]! - vh)) / vh));

export interface Story {
  y: number;
  focus: number;
  f0: number;
  /** Шаг фактов, непрерывно 0…3 */
  step: number;
  stat: number;
  line: number;
  faq: number;
  /**
   * Петля 0…1: от момента, когда подвал начинает уходить, до точки перескока.
   * В 1 кадр совпадает с витриной — перескок на начало не виден.
   */
  loop: number;
  /** Вся страница 0…1 — для полоски прогресса */
  total: number;
}
const blank = (): Story => ({ y: 0, focus: 0, f0: 0, step: 0, stat: 0, line: 0, faq: 0, loop: 0, total: 0 });

export const story = blank();
export const view3d = blank();
/** Насколько 3D отстаёт от прокрутки (в экранах, со знаком) — для инерционного наклона банки */
export const motion = { lag: 0 };

function readAt(y: number, s: Story, lim: number) {
  s.y = y;
  s.focus = enter('focus', y);
  s.f0 = enter('f0', y);
  s.step = enter('f1', y) + enter('f2', y) + enter('f3', y);
  s.stat = enter('statement', y);
  s.line = enter('lineup', y);
  s.faq = enter('faq', y);
  const from = (tops.loop ?? 0) - vh;
  s.loop = tops.loop === undefined || lim <= from ? 0 : clamp01((y - from) / (lim - from));
  s.total = lim > 0 ? clamp01(y / lim) : 0;
  return s;
}

export const readStory = (y = window.scrollY) => readAt(y, story, scrollLimit());

/** Сглаженная прокрутка: непрерывная, через шов петли не прыгает */
let vy = 0;
let lastY = 0;
let primed = false;

/**
 * Инерция для 3D: сглаживаем саму прокрутку и уже из неё считаем главы.
 * На перескоке петли (конец → начало) сглаженное значение сдвигается вместе с прокруткой,
 * поэтому сцена доезжает до витрины без рывка. Резкие программные прыжки — без догонялок.
 */
export function smoothStory(dt: number) {
  const y = story.y;
  const lim = scrollLimit();
  if (!primed) {
    vy = lastY = y;
    primed = true;
  }
  const jump = y - lastY;
  lastY = y;
  if (lim > 0 && Math.abs(jump) > lim * 0.6) vy += Math.sign(jump) * lim;
  else if (Math.abs(y - vy) > vh * 2.5) vy = y;
  vy += (y - vy) * (1 - exp(-7.5 * dt));
  if (Math.abs(y - vy) < 0.5) vy = y;
  motion.lag = (y - vy) / vh;
  const yy = lim > 0 ? ((vy % lim) + lim) % lim : vy;
  return readAt(yy, view3d, lim);
}
