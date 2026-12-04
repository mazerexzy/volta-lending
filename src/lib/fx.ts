// Общее состояние, которое читают и 3D-сцена, и DOM.
// Всё мутабельное и без React-стейта — чтобы не дёргать перерисовки каждый кадр.

export const fx = {
  /** performance.now(), когда закончился прелоадер (-1 — ещё не закончился) */
  introStart: -1,
  /** Последняя смена вкуса и её направление */
  swapAt: -1,
  swapDir: 1 as 1 | -1,
  /** Идёт прогрев видеокарты в прелоадере: всё, что обычно скрыто, рисуем один раз */
  warmup: false,
  /** WebGL не завёлся — сайт работает без 3D */
  no3d: false,
  ready: false,
};

export const now = () => performance.now();
export const since = (t: number) => (t < 0 ? Infinity : (performance.now() - t) / 1000);

export function startIntro() {
  if (fx.introStart >= 0) return;
  fx.introStart = now();
  window.dispatchEvent(new Event('volta:intro'));
}

export function markReady() {
  if (fx.ready) return;
  fx.ready = true;
  window.dispatchEvent(new Event('volta:ready'));
}
