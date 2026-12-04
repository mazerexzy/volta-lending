'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useApp } from '@/components/AppProvider';
import { asset } from '@/lib/asset';
import { fx, startIntro } from '@/lib/fx';
import { loading, type Stage } from '@/lib/loading';

/** Меньше этого прелоадер не показываем, иначе он мелькает. */
const MIN_TIME = 1500;
/** Если WebGL так и не завёлся — не держим человека на загрузке. */
const FALLBACK = 15000;

/** Фирменная заставка студии (настройки — в layout.tsx). */
const ALIEN_SRC = asset('/alien/preloader.js?v=1');
/** Сколько длится въезд заставки (анимация alien-enter в globals.css). */
const ALIEN_ENTER = 700;

/**
 * Запустить заставку «created by alien» после нашего прелоадера.
 * shown — заставка закрыла экран; leave — начала уходить (тут стартует интро);
 * fail — скрипт не загрузился, уходим без неё. Возвращает отписку.
 */
function runAlien(cb: { shown: () => void; leave: () => void; fail: () => void }) {
  let mo: MutationObserver | null = null;
  let done = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const leave = () => {
    if (done) return;
    done = true;
    mo?.disconnect();
    cb.leave();
  };
  const script = document.createElement('script');
  script.src = ALIEN_SRC;
  script.onload = () => {
    const el = document.getElementById('alien-preloader');
    if (!el) {
      cb.fail();
      return;
    }
    timers.push(setTimeout(cb.shown, ALIEN_ENTER));
    // заставка уходит: на корне появляется класс ap-out (или его удаляют)
    mo = new MutationObserver(() => {
      if (!el.isConnected || el.classList.contains('ap-out')) leave();
    });
    mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    if (el.parentNode) mo.observe(el.parentNode, { childList: true });
    // подстраховка: у заставки свой maxTime 8 с, но интро не должно зависеть от неё
    timers.push(setTimeout(leave, 9000));
  };
  script.onerror = () => cb.fail();
  document.body.appendChild(script);
  return () => {
    mo?.disconnect();
    timers.forEach(clearTimeout);
  };
}

export function Preloader() {
  const { t } = useApp();
  const [pct, setPct] = useState(0);
  const [stage, setStage] = useState<Stage>('boot');
  const [gone, setGone] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);

    const started = performance.now();
    const counter = { v: 0 };
    let shown = -1;
    const update = () => {
      const v = Math.floor(counter.v);
      if (v !== shown) {
        shown = v;
        setPct(v);
      }
    };
    // пока качается код 3D-сцены, реального прогресса ещё нет — ползём потихоньку
    let tween = gsap.to(counter, { v: 5, duration: 2.5, ease: 'power1.out', onUpdate: update });
    let finished = false;
    let exitTl: gsap.core.Timeline | null = null;
    let stopAlien: (() => void) | null = null;

    const onProgress = () => {
      if (finished) return;
      setStage(loading.stage);
      const target = Math.min(99, loading.progress * 100);
      if (target <= counter.v) return;
      tween.kill();
      tween = gsap.to(counter, { v: target, duration: 0.5, ease: 'power2.out', onUpdate: update });
    };

    // Без заставки (скрипт не загрузился): прелоадер просто уезжает вверх
    const plainExit = () => {
      const el = root.current;
      if (!el) return;
      exitTl = gsap
        .timeline({ onComplete: () => setGone(true) })
        .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1, ease: 'expo.inOut' })
        .add(() => startIntro(), '-=0.6');
    };

    // Надписи прелоадера уезжают, поверх въезжает заставка студии, под ней уже сайт.
    // Когда заставка схлопывается в линию — стартует интро.
    const exit = () => {
      const el = root.current;
      if (!el) return;
      exitTl = gsap
        .timeline()
        .to(el.querySelectorAll('[data-pl]'), { y: -30, opacity: 0, duration: 0.55, ease: 'power3.in', stagger: 0.05 })
        .add(() => {
          stopAlien = runAlien({ shown: () => setGone(true), leave: () => startIntro(), fail: plainExit });
        }, '-=0.15');
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      tween.kill();
      setStage('done');
      tween = gsap.to(counter, { v: 100, duration: 0.45, ease: 'power2.inOut', onUpdate: update, onComplete: exit });
    };

    let finishTimer: ReturnType<typeof setTimeout> | undefined;
    const onReady = () => {
      clearTimeout(finishTimer);
      finishTimer = setTimeout(finish, Math.max(0, MIN_TIME - (performance.now() - started)));
    };

    onProgress();
    window.addEventListener('volta:progress', onProgress);
    if (fx.ready) onReady();
    else window.addEventListener('volta:ready', onReady, { once: true });
    const fallback = setTimeout(finish, FALLBACK);

    return () => {
      tween.kill();
      exitTl?.kill();
      stopAlien?.();
      clearTimeout(fallback);
      clearTimeout(finishTimer);
      window.removeEventListener('volta:progress', onProgress);
      window.removeEventListener('volta:ready', onReady);
    };
  }, []);

  if (gone) return null;

  return (
    <div
      ref={root}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black"
      style={{ clipPath: 'inset(0% 0% 0% 0%)' }}
      aria-hidden
    >
      {/* контур логотипа заливается снизу по мере загрузки */}
      <div data-pl className="relative select-none">
        <div className="pl-logo pl-outline text-[27vw] md:text-[17vw]">VOLTA</div>
        <div
          className="pl-logo absolute inset-0 text-[27vw] text-cream md:text-[17vw]"
          style={{ clipPath: `inset(${100 - pct}% 0 0 0)` }}
        >
          VOLTA
        </div>
      </div>
      <div data-pl className="micro absolute bottom-[12vh] left-1/2 -translate-x-1/2 tracking-[0.55em] text-cream/75">
        {String(pct).padStart(3, '0')} %
      </div>
      <div className="absolute bottom-[8vh] left-1/2 -translate-x-1/2 overflow-hidden">
        <span data-pl key={stage} className="swap-in micro block text-cream/35">
          <span className="block">{t.preloader.stages[stage]}</span>
        </span>
      </div>
    </div>
  );
}
