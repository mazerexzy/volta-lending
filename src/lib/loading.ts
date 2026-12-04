// Честный прогресс загрузки для прелоадера.
// Каждый этап занимает свой кусок шкалы; внутри этапа прогресс 0…1.

export type Stage = 'boot' | 'fonts' | 'models' | 'fruits' | 'gpu' | 'done';

const RANGES: Record<Stage, [number, number]> = {
  boot: [0, 0.06], // качается код 3D-сцены
  fonts: [0.06, 0.12],
  models: [0.12, 0.62], // по байтам GLB
  fruits: [0.62, 0.78], // процедурные фрукты, банка, этикетки
  gpu: [0.78, 0.99], // компиляция шейдеров и заливка на видеокарту
  done: [1, 1],
};

export const loading = { stage: 'boot' as Stage, progress: 0 };

export function setStage(stage: Stage, local = 0) {
  const [a, b] = RANGES[stage];
  const p = a + (b - a) * Math.min(1, Math.max(0, local));
  loading.stage = stage;
  loading.progress = Math.max(loading.progress, p);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('volta:progress', { detail: { ...loading } }));
}

/** Отдать кадр браузеру, чтобы прелоадер успевал анимироваться между тяжёлыми шагами. */
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
