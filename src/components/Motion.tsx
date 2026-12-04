'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useApp } from '@/components/AppProvider';
import { fx } from '@/lib/fx';
import { durationFrom, easeOutCubic, goTo, nav, setNavIndex } from '@/lib/nav';
import { setLenis } from '@/lib/scroll';
import { lockScrollSounds, sfx, unlockSound } from '@/lib/sound';
import { ANCHORS, closestSection, measureChapters, readStory, sectionTop, SECTIONS, story } from '@/lib/story';

gsap.registerPlugin(ScrollTrigger);

/** 3D-сцена грузится только в браузере. */
export const ExperienceLazy = dynamic(() => import('@/components/three/Experience'), { ssr: false });

const useIso = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** Шагами (колесо) листаем до лозунга включительно; дальше — свободная прокрутка */
const LAST_SNAP = ANCHORS.indexOf('statement');
/** Свайпами на телефоне — до линейки включительно */
const LAST_SNAP_TOUCH = ANCHORS.indexOf('lineup');
const FAQ = ANCHORS.indexOf('faq');
const JOIN = SECTIONS.indexOf('join');
const LOOP = SECTIONS.indexOf('loop');

/** Петля: подвал ушёл — дальше только сцена собирает витрину, интерфейса нет */
const LOOP_SCENE = 0.42;
/** Остановились у самого конца петли — доводим до витрины */
const LOOP_FINISH = 0.88;

/** Экран → интерфейс какой главы показывать (FAQ и подвал — без слоёв; сборка витрины в петле — свой индекс) */
const overlayFor = (section: number) => (story.loop >= LOOP_SCENE ? LOOP : section >= JOIN ? FAQ : section);

/** Полоса прогресса сверху — без React, прямо в стиль */
function paint() {
  const s = readStory();
  const head = document.getElementById('progress-head');
  if (head?.parentElement) {
    const span = head.parentElement.clientWidth - head.offsetWidth;
    head.style.transform = `translate3d(${(s.total * span).toFixed(1)}px,0,0)`;
  }
}

export function Motion() {
  const { lang, menuOpen } = useApp();
  const firstLang = useRef(true);
  const menu = useRef(menuOpen);
  menu.current = menuOpen;

  useEffect(() => {
    if (firstLang.current) {
      firstLang.current = false;
      return;
    }
    const id = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      measureChapters();
      paint();
    });
    return () => cancelAnimationFrame(id);
  }, [lang]);

  useIso(() => {
    const cleanups: (() => void)[] = [];
    const isTouch = () => window.innerWidth < 1024 && window.matchMedia('(pointer: coarse)').matches;
    // бесконечная прокрутка: после подвала — снова витрина; на телефоне Lenis тоже ведёт касания
    const lenis = new Lenis({ autoRaf: false, infinite: true, syncTouch: true, lerp: 0.1 });
    setLenis(lenis);
    lenis.stop();
    measureChapters();
    paint();
    const started = () => fx.introStart >= 0;
    const L = lenis as unknown as { targetScroll: number; animatedScroll: number; animate?: { to: number } };

    /* ---------- кадр: запрет «вверх с витрины», шов петли ---------- */
    const wheel = { last: 0, abs: 0, fresh: true };
    const guard = { last: 0, timer: undefined as ReturnType<typeof setTimeout> | undefined };
    const raf = (time: number) => {
      // вверх с самого начала не уходим (иначе бесконечная прокрутка унесла бы в подвал)
      if (L.targetScroll < 0) {
        L.targetScroll = 0;
        L.animatedScroll = 0;
        if (L.animate) L.animate.to = 0;
      }
      // инерция не проносит через шов: прокрутка садится ровно на начало, то есть на витрину
      const lim = lenis.limit;
      if (lim > 0 && !nav.animating) {
        const seam = L.animatedScroll - lenis.scroll + lim;
        if (L.targetScroll > seam) L.targetScroll = seam;
        if (L.animate && L.animate.to > seam) L.animate.to = seam;
      }
      lenis.raf(time * 1000);
      const cur = window.scrollY;
      // перескочили из конца в начало: сцена уже собрала витрину, ждём новый жест
      if (started() && lim > 0 && guard.last - cur > lim * 0.6 && !nav.animating) {
        setNavIndex(0);
        wheel.fresh = false;
        nav.locked = true;
        clearTimeout(guard.timer);
        guard.timer = setTimeout(() => {
          nav.locked = false;
          nav.unlockedAt = performance.now();
        }, 450);
        // запасной путь (сюда попадать не должны): перескочили не ровно в начало — садимся
        if (cur > 2) lenis.scrollTo(0, { duration: 0.8, force: true, easing: easeOutCubic });
      }
      guard.last = cur;
    };
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      gsap.set('header', { y: -20, opacity: 0 });
      gsap.set('.progress-track, .hud-corner', { opacity: 0 });
      const tl = gsap
        .timeline({ paused: true })
        .to('header', { y: 0, opacity: 1, duration: 1.2, ease: 'power3.out' }, 1.9)
        .to('.progress-track, .hud-corner', { opacity: 1, duration: 1.4, ease: 'power2.out' }, 2.1);
      const onIntro = () => {
        tl.play();
        lenis.start();
        guard.last = window.scrollY;
      };
      if (started()) onIntro();
      else window.addEventListener('volta:intro', onIntro, { once: true });
      cleanups.push(() => window.removeEventListener('volta:intro', onIntro));

      // FAQ и подвал листаются свободно — их блоки проявляются по мере прокрутки
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
        gsap.from(el, { y: 36, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 96%' } });
      });
    });

    /* ---------- колесо и тачпад: новый жест = один шаг ---------- */
    const onWheel = (e: WheelEvent) => {
      if (!started() || menu.current) return;
      const t = performance.now();
      const gap = t - wheel.last;
      wheel.last = t;
      const abs = Math.abs(e.deltaY);
      const decaying = abs < wheel.abs * 0.92;
      // новый жест: пауза в колесе или резкий разгон
      if (gap > 160 || abs > wheel.abs * 1.5 + 6) wheel.fresh = true;
      wheel.abs = abs;
      const anchor = closestSection(window.scrollY);
      if (anchor > LAST_SNAP) return; // свободная зона — крутит Lenis
      e.preventDefault();
      e.stopPropagation();
      if (nav.locked) return;
      // хвост инерции тачпада (затухающие толчки) дальше не листает,
      // а уверенное вращение колеса после конца перехода — листает
      if (!wheel.fresh && t - nav.unlockedAt > 300 && !decaying && abs >= 30) wheel.fresh = true;
      if (!wheel.fresh || abs < 4) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const target = Math.max(0, Math.min(SECTIONS.length - 1, anchor + dir));
      if (target === anchor) return;
      wheel.fresh = false;
      goTo(target, { duration: durationFrom(anchor) });
    };

    /* ---------- телефон: вертикальный свайп = шаг ---------- */
    const paging = { x: 0, y: 0, anchor: 0, axis: 0, active: false };
    const onTouchStart = (e: TouchEvent) => {
      if (!isTouch() || !started()) return;
      paging.x = e.touches[0].clientX;
      paging.y = e.touches[0].clientY;
      paging.axis = 0;
      paging.anchor = closestSection(window.scrollY);
      paging.active = paging.anchor <= LAST_SNAP_TOUCH && !menu.current;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!paging.active) return;
      const dx = Math.abs(e.touches[0].clientX - paging.x);
      const dy = Math.abs(e.touches[0].clientY - paging.y);
      if (paging.axis === 0 && (dx > 2 || dy > 2)) paging.axis = dx > dy ? 1 : 2;
      if (paging.axis === 2) {
        if (e.cancelable) e.preventDefault();
        lenis.stop();
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      // горизонтальный свайп в главе вкуса — соседний вкус
      if (paging.active && paging.axis === 1 && nav.index === 1 && !nav.animating) {
        const dx = (e.changedTouches[0]?.clientX ?? paging.x) - paging.x;
        if (Math.abs(dx) > 50) window.dispatchEvent(new CustomEvent('volta:swipe', { detail: dx < 0 ? 1 : -1 }));
      }
      if (!paging.active || paging.axis !== 2) {
        paging.active = false;
        return;
      }
      const endY = e.changedTouches[0]?.clientY ?? paging.y;
      const delta = endY - paging.y;
      let target = paging.anchor;
      if (Math.abs(delta) > 24) target = paging.anchor + (delta < 0 ? 1 : -1);
      target = Math.max(0, Math.min(SECTIONS.length - 1, target));
      lenis.start();
      paging.active = false;
      if (nav.locked && target !== paging.anchor) return;
      goTo(target, { duration: 1.5 });
    };

    /* ---------- клавиатура ---------- */
    const onKey = (e: KeyboardEvent) => {
      if (!started() || menu.current) return;
      if ((e.target as HTMLElement | null)?.closest?.('button, a, input, textarea') && (e.key === ' ' || e.key === 'Enter')) return;
      const down = ['ArrowDown', 'PageDown', ' '].includes(e.key);
      const up = ['ArrowUp', 'PageUp'].includes(e.key);
      if (!down && !up) return;
      const anchor = closestSection(window.scrollY);
      if (anchor > LAST_SNAP) return;
      e.preventDefault();
      if (nav.locked) return;
      const target = Math.max(0, Math.min(SECTIONS.length - 1, anchor + (down ? 1 : -1)));
      if (target !== anchor) goTo(target, { duration: durationFrom(anchor) });
    };

    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKey);

    /* ---------- прокрутка: интерфейс глав, звуки переходов, доводка ---------- */
    let settle: ReturnType<typeof setTimeout> | undefined;
    lenis.on('scroll', () => {
      ScrollTrigger.update();
      paint();
      if (!started()) return;
      const y = window.scrollY;
      const section = closestSection(y);

      // интерфейс глав: во время перехода показан тот, куда едем
      if (!nav.animating) setNavIndex(overlayFor(section));

      // остановились между витриной и вкусом (полоса прокрутки, тачпад) — доводим;
      // у самого конца петли — доводим до витрины
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (nav.locked || nav.animating) return;
        const sy = window.scrollY;
        if (readStory(sy).loop >= LOOP_FINISH) {
          lenis.scrollTo(lenis.limit, { duration: 0.9, force: true, easing: easeOutCubic });
          return;
        }
        const i = closestSection(sy);
        const limit = isTouch() ? 6 : 2;
        if (i < limit && Math.abs(sy - sectionTop(i)) > 2) goTo(i, { duration: 1, silent: true });
      }, 250);
    });

    const onResize = () => {
      measureChapters();
      paint();
      const i = closestSection(window.scrollY);
      if (!nav.locked && i <= LAST_SNAP) lenis.scrollTo(sectionTop(i), { immediate: true, force: true });
    };
    window.addEventListener('resize', onResize);
    ScrollTrigger.addEventListener('refresh', onResize);
    // высота страницы поменялась (раскрыли вопрос FAQ) — главы и петля перемеряются
    const ro = new ResizeObserver(() => {
      measureChapters();
      paint();
    });
    const main = document.querySelector('main');
    if (main) ro.observe(main);
    document.fonts.ready.then(() => ScrollTrigger.refresh());

    // звук браузер разрешает только после жеста пользователя
    const unlock = () => unlockSound();
    for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const) window.addEventListener(ev, unlock, { passive: true });

    return () => {
      cleanups.forEach((f) => f());
      ctx.revert();
      clearTimeout(settle);
      clearTimeout(guard.timer);
      ro.disconnect();
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      ScrollTrigger.removeEventListener('refresh', onResize);
      for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const) window.removeEventListener(ev, unlock);
      gsap.ticker.remove(raf);
      lenis.destroy();
      setLenis(null);
    };
  }, []);

  return null;
}

/** Переход из меню: клик слышен, звуки прокрутки на время перехода молчат */
export function menuJump(go: () => void) {
  sfx('click');
  lockScrollSounds(2200);
  go();
}
