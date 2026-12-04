import type Lenis from 'lenis';

let instance: Lenis | null = null;

export function setLenis(l: Lenis | null) {
  instance = l;
}

export function getLenis() {
  return instance;
}

/** Плавно прокрутить к главе по id */
export function scrollToId(id: string, opts: { duration?: number; offset?: number } = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  const duration = opts.duration ?? 1.8;
  if (instance) {
    instance.scrollTo(el, {
      duration,
      offset: opts.offset ?? 0,
      force: true,
      easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    });
  } else el.scrollIntoView({ behavior: 'smooth' });
}
