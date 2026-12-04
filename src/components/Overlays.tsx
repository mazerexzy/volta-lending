'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { useApp } from '@/components/AppProvider';
import { DotArrow, FeatureIcon } from '@/components/ui';
import { FLAVORS, FLAVOR_LIST, flavorIndex, type FlavorId } from '@/lib/flavors';
import { fx } from '@/lib/fx';
import { goTo, nav, useNavIndex } from '@/lib/nav';
import { sfx } from '@/lib/sound';

gsap.registerPlugin(SplitText);

/** Интерфейс после интро: пока идёт прелоадер и заставка — прячем */
function useIntroDone(delay = 2300) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = () => (t = setTimeout(() => setDone(true), delay));
    if (fx.introStart >= 0) on();
    else window.addEventListener('volta:intro', on, { once: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('volta:intro', on);
    };
  }, [delay]);
  return done;
}

/* ---------- Сцена текста: уход → смена → появление ---------- */

const pick = (el: HTMLElement, sel: string) => Array.from(el.querySelectorAll<HTMLElement>(sel));

/**
 * Слой текста главы. Содержимое меняется только после того, как старое ушло:
 * строки заголовка уезжают вверх под маску, абзац — построчно, мелочь гаснет.
 * Новое появляется к середине перехода камеры. Быстрые повторные смены не ломают порядок.
 */
function Stage<T>({
  active,
  item,
  itemKey,
  children,
}: {
  active: boolean;
  item: T;
  itemKey: string;
  children: (item: T) => ReactNode;
}) {
  const [shown, setShown] = useState({ item, key: itemKey });
  const ref = useRef<HTMLDivElement>(null);
  const splits = useRef<SplitText[]>([]);
  const visible = useRef(false);
  const leaving = useRef<gsap.core.Timeline | null>(null);

  const revert = () => {
    splits.current.forEach((s) => s.revert());
    splits.current = [];
  };

  /** Увести текущее содержимое; done — когда ушло */
  const leave = (el: HTMLElement, done: () => void) => {
    const tl = gsap.timeline({ onComplete: done });
    const lines = pick(el, '[data-line] > span');
    const splitLines = splits.current.flatMap((s) => s.lines as HTMLElement[]);
    const fades = pick(el, '[data-fade]');
    if (lines.length) tl.to(lines, { yPercent: -115, duration: 0.42, ease: 'power3.in', stagger: 0.04, overwrite: true }, 0);
    if (splitLines.length) tl.to(splitLines, { yPercent: -100, opacity: 0, duration: 0.36, ease: 'power3.in', stagger: 0.025, overwrite: true }, 0.03);
    if (fades.length) tl.to(fades, { opacity: 0, y: -8, duration: 0.3, ease: 'power2.in', overwrite: true }, 0);
    if (!tl.getChildren().length) tl.to({}, { duration: 0.01 });
    return tl;
  };

  // содержимое сменилось: если слой на экране — сначала уводим старое
  useEffect(() => {
    if (itemKey === shown.key) return;
    const el = ref.current;
    leaving.current?.kill();
    if (!el || !active || !visible.current) {
      revert();
      setShown({ item, key: itemKey });
      return;
    }
    leaving.current = leave(el, () => {
      revert();
      setShown({ item, key: itemKey });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, active]);

  // слой включился/выключился или пришло новое содержимое — показываем
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!active) {
      if (!visible.current) {
        gsap.set(el, { autoAlpha: 0 });
        return;
      }
      leaving.current?.kill();
      const tl = leave(el, () => {
        gsap.set(el, { autoAlpha: 0 });
        visible.current = false;
      });
      leaving.current = tl;
      return;
    }
    leaving.current?.kill();
    revert();
    gsap.set(el, { autoAlpha: 1 });
    visible.current = true;
    // новый текст — к середине перехода камеры (с учётом того, сколько уже ждали ухода старого)
    const delay = nav.animating ? Math.max(0.08, nav.duration * 0.42 - (performance.now() - nav.startedAt) / 1000) : 0.06;
    const tl = gsap.timeline({ delay });
    const lines = pick(el, '[data-line] > span');
    const fades = pick(el, '[data-fade]');
    if (lines.length) gsap.set(lines, { yPercent: 118 });
    if (fades.length) gsap.set(fades, { opacity: 0, y: 10 });
    if (lines.length) tl.to(lines, { yPercent: 0, duration: 1.05, ease: 'expo.out', stagger: 0.075 }, 0);
    pick(el, '[data-split]').forEach((p) => {
      const s = SplitText.create(p, { type: 'lines', mask: 'lines' });
      splits.current.push(s);
      if (!s.lines.length) return;
      gsap.set(s.lines, { yPercent: 105, opacity: 1 });
      tl.to(s.lines, { yPercent: 0, duration: 0.95, ease: 'expo.out', stagger: 0.055 }, 0.12);
    });
    if (fades.length) tl.to(fades, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.05 }, 0.05);
    return () => {
      tl.kill();
    };
  }, [active, shown.key]);

  useEffect(
    () => () => {
      leaving.current?.kill();
      revert();
    },
    [],
  );

  return (
    <div ref={ref} className="pointer-events-none fixed inset-0 z-20 invisible opacity-0">
      {children(shown.item)}
    </div>
  );
}

/** Строки заголовка, каждая — под своей маской (запас под наклон курсива) */
function Lines({ lines, className }: { lines: readonly string[]; className: string }) {
  return (
    <h2 className={className}>
      {lines.map((l, i) => (
        <span key={i} data-line className="-mb-[0.08em] -mr-[0.14em] block overflow-hidden pb-[0.08em] pr-[0.14em]">
          <span className="block will-change-transform">{l}</span>
        </span>
      ))}
    </h2>
  );
}

/** Отступ текстового столбца — правее рамки, как у референсной вёрстки */
const COL = 'left-6 right-6 md:left-[calc(var(--edge)+88px)] md:right-auto';

/* ---------- Витрина ---------- */

export function HeroOverlay() {
  const { flavorId, setFlavor, stepFlavor, t, lang } = useApp();
  const index = useNavIndex();
  const ready = useIntroDone();
  const active = ready && index === 0;
  const idx = flavorIndex(flavorId);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const n = FLAVOR_LIST.length;
  const cur = FLAVOR_LIST[idx];

  // стрелки, свайп, клавиши и соседние банки — со щелчком
  const step = (d: 1 | -1) => {
    sfx('click');
    stepFlavor(d);
  };

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <>
      {/* управление — отдельно от текста: оно не уезжает при смене вкуса */}
      <div
        className="fixed inset-0 z-20 transition-opacity duration-700"
        style={{ opacity: active ? 1 : 0, pointerEvents: active ? 'auto' : 'none', touchAction: 'pan-y' }}
        onPointerDown={(e) => (drag.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - d.y)) step(dx < 0 ? 1 : -1);
        }}
      >
        {/* клик по банке в центре — к ней; по соседям — листаем */}
        <button
          aria-label={cur.name}
          tabIndex={-1}
          onClick={() => goTo(1)}
          className="absolute left-1/2 top-[44%] h-[46vh] w-[22vw] min-w-[130px] -translate-x-1/2 -translate-y-1/2 cursor-pointer outline-none"
        />
        {([-1, 1] as const).map((d) => (
          <button
            key={d}
            aria-hidden
            tabIndex={-1}
            onClick={() => step(d)}
            className={`absolute top-[22%] hidden h-[46vh] w-[24vw] cursor-pointer outline-none md:block ${d < 0 ? 'left-[6vw]' : 'right-[6vw]'}`}
          />
        ))}
        <div className="absolute inset-x-0 top-[45%] flex -translate-y-1/2 justify-center gap-[min(300px,52vw)]">
          {([-1, 1] as const).map((d) => (
            <button
              key={d}
              onClick={() => step(d)}
              aria-label={d < 0 ? t.hero.prev : t.hero.next}
              className="p-4 text-cream transition-transform duration-300 hover:scale-125 active:scale-95"
            >
              <DotArrow dir={d} />
            </button>
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-[calc(6svh+40px)] flex justify-center md:bottom-[calc(7svh+40px)]">
          <div className="relative h-5 w-[min(480px,72vw)]">
            <div
              className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2"
              style={{ background: `linear-gradient(90deg, ${FLAVOR_LIST.map((x) => x.main).join(', ')})` }}
            />
            {FLAVOR_LIST.map((x, i) => (
              <button
                key={x.id}
                aria-label={x.name}
                onClick={() => {
                  if (x.id === flavorId) return;
                  sfx('click');
                  setFlavor(x.id);
                }}
                className="absolute top-1/2 h-9 w-14 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${(i / (n - 1)) * 100}%` }}
              />
            ))}
            <span
              className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white transition-[left,box-shadow] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ left: `${(idx / (n - 1)) * 100}%`, boxShadow: `0 0 0 4px ${cur.main}55, 0 0 18px ${cur.main}` }}
            />
          </div>
        </div>
        <button
          onClick={() => goTo(1)}
          className="micro absolute bottom-[6svh] left-1/2 -translate-x-1/2 text-cream/60 transition-colors hover:text-cream md:bottom-[7svh]"
        >
          {t.hero.scroll}
        </button>
      </div>

      {/* название вкуса: при смене старое уезжает вверх, новое выезжает снизу */}
      <Stage active={active} item={flavorId as FlavorId} itemKey={`${flavorId}-${lang}`}>
        {(id) => (
          <div className="absolute inset-x-0 bottom-[calc(6svh+82px)] flex justify-center px-6 text-center md:bottom-[calc(7svh+84px)]">
            <Lines lines={t.flavors[id].title} className="display text-[44px] md:text-[60px]" />
          </div>
        )}
      </Stage>
    </>
  );
}

/* ---------- Глава вкуса ---------- */

function Scatter({ word, className }: { word: string; className: string }) {
  return (
    <div data-fade className={`micro absolute inset-x-[14%] hidden justify-between text-cream/25 md:flex ${className}`}>
      {[...word].map((c, i) => (
        <span key={i}>{c}</span>
      ))}
    </div>
  );
}

export function FocusOverlay() {
  const { flavorId, stepFlavor, t } = useApp();
  const index = useNavIndex();
  const active = index === 1;

  // следующий вкус прямо отсюда: стрелка справа от банки и клавиши ←/→ — со щелчком
  const step = (d: 1 | -1) => {
    sfx('click');
    stepFlavor(d);
  };
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    };
    // свайп вбок на телефоне (его распознаёт Motion)
    const onSwipe = (e: Event) => step((e as CustomEvent<1 | -1>).detail);
    window.addEventListener('keydown', onKey);
    window.addEventListener('volta:swipe', onSwipe);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('volta:swipe', onSwipe);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <>
      <div
        className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-700"
        style={{ opacity: active ? 1 : 0, transitionDelay: active ? '0.55s' : '0s' }}
      >
        <button
          onClick={() => step(1)}
          aria-label={t.hero.next}
          className="absolute left-2 top-[54%] p-4 text-cream transition-transform duration-300 hover:scale-125 active:scale-95 md:left-[80%] md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2"
          style={{ pointerEvents: active ? 'auto' : 'none' }}
        >
          <DotArrow dir={1} />
        </button>
      </div>
      <FocusText active={active} flavorId={flavorId} />
    </>
  );
}

function FocusText({ active, flavorId }: { active: boolean; flavorId: FlavorId }) {
  const { t, lang } = useApp();
  return (
    <Stage active={active} item={flavorId} itemKey={`${flavorId}-${lang}`}>
      {(id) => {
        const flavor = FLAVORS[id];
        const f = t.flavors[id];
        const [w1, w2 = ''] = flavor.name.toUpperCase().split(' ');
        return (
          <>
            <Scatter word={w1} className="top-[19%]" />
            <Scatter word={w2} className="bottom-[15%]" />
            <div className={`absolute top-[118px] max-w-[460px] md:top-1/2 md:-translate-y-1/2 ${COL}`}>
              <div data-fade className="micro mb-5 flex gap-2.5 text-cream/55">
                <span className="text-main">0{flavorIndex(id) + 1}</span>
                <span>/ 03</span>
                <span className="ml-3">{f.notes}</span>
              </div>
              <Lines lines={f.title} className="display text-[50px] md:text-[68px]" />
              <span data-fade aria-hidden className="mt-6 block h-2 w-2 border-l border-t border-cream/50" />
              <p data-split className="mt-2 text-[16px] leading-[1.5] text-cream/90 max-md:[text-shadow:0_1px_14px_rgba(0,0,0,0.7)] md:text-[19px]">
                {f.text}
              </p>
            </div>
          </>
        );
      }}
    </Stage>
  );
}

/* ---------- Факты с оборота банки ---------- */

export function FeatureOverlay() {
  const { t, lang } = useApp();
  const index = useNavIndex();
  const active = index >= 2 && index <= 5;
  // последний шаг держим, пока слой уходит (иначе на выходе мелькнул бы первый)
  const [step, setStep] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active) setStep(index - 2);
  }, [active, index]);
  return (
    <Stage active={active} item={step} itemKey={`${step}-${lang}`}>
      {(s) => {
        const it = t.features[s];
        return (
          <div className={`absolute top-[118px] max-w-[460px] md:top-1/2 md:-translate-y-1/2 ${COL}`}>
            <div data-fade className="strike-tag micro">
              <span>✕</span>
              <span>{it.not}</span>
            </div>
            <Lines lines={it.title} className="display mt-5 text-[44px] md:text-[64px]" />
            <p data-split className="mt-5 text-[16px] leading-[1.5] text-cream/90 max-md:[text-shadow:0_1px_14px_rgba(0,0,0,0.7)] md:text-[19px]">
              {it.text}
            </p>
            <div data-fade className="mt-6 flex gap-1.5 md:hidden">
              {t.features.map((_, i) => (
                <span key={i} className={`h-[3px] w-7 ${i === s ? 'bg-main' : 'bg-cream/20'}`} />
              ))}
            </div>
          </div>
        );
      }}
    </Stage>
  );
}

/** Круглые иконки шагов справа: видны в главе вкуса и в фактах */
export function FeatureNav() {
  const { t } = useApp();
  const index = useNavIndex();
  const visible = index >= 1 && index <= 5;
  const step = index - 2;
  return (
    <nav
      className="fixed right-[calc(var(--edge)+18px)] top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-3 transition-[opacity,transform] duration-700 md:flex"
      style={{ opacity: visible ? 1 : 0, pointerEvents: visible ? 'auto' : 'none', transform: `translate(${visible ? 0 : 16}px, -50%)` }}
    >
      {t.features.map((f, i) => (
        <Fragment key={f.icon}>
          {i > 0 && <span className="h-1 w-px bg-cream/40" />}
          <button onClick={() => goTo(i + 2)} className={`step-dot ${i === step ? 'is-on' : ''}`} aria-label={f.title.join(' ')}>
            <FeatureIcon kind={f.icon} className="h-6 w-6" />
          </button>
        </Fragment>
      ))}
    </nav>
  );
}
