'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { useApp } from '@/components/AppProvider';
import { DotChevron } from '@/components/ui';
import { FLAVORS } from '@/lib/flavors';
import { LANGS } from '@/lib/i18n';
import { menuJump } from '@/components/Motion';
import { anchorIndex, goTo, useNavIndex } from '@/lib/nav';
import { getLenis, scrollToId } from '@/lib/scroll';
import { onSound, sfx, toggleSound } from '@/lib/sound';
import { closestSection } from '@/lib/story';

/** Перейти к главе: точки остановки — через навигатор, остальное — обычной прокруткой */
export function goToSection(id: string) {
  const i = anchorIndex(id);
  if (i >= 0) goTo(i, { duration: Math.abs(closestSection(window.scrollY) - i) > 1 ? 2 : undefined });
  else scrollToId(id, { duration: 2 });
}

/* ---------- Шапка: звук, логотип, язык, меню, заказ ---------- */

export function Header() {
  const { t, lang, setLang, setMenuOpen } = useApp();
  const [sound, setSound] = useState(true);
  const index = useNavIndex();
  useEffect(() => onSound(setSound), []);

  return (
    <>
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[35] h-[150px] transition-opacity duration-700"
      style={{ opacity: index === 8 ? 1 : 0, background: 'linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.85) 45%, transparent 100%)' }}
    />
    <header className="fixed inset-x-0 top-0 z-40 flex h-[92px] items-center gap-6 px-[var(--edge)] pt-3 max-md:[&>*:first-child]:ml-auto md:h-[104px] md:justify-between md:gap-0">
      <button onClick={toggleSound} className="micro order-2 flex items-center gap-2.5 text-cream md:order-none" aria-pressed={sound} aria-label={t.header.sound}>
        <span className="hidden w-6 text-left md:inline">{sound ? t.header.on : t.header.off}</span>
        <span className={`eq flex h-[9px] items-end gap-[2px] ${sound ? 'is-on' : ''}`}>
          <i />
          <i />
          <i />
          <i />
        </span>
      </button>

      <button
        onClick={() => menuJump(() => goToSection('hero'))}
        className="display order-1 text-[28px] tracking-[-0.03em] md:absolute md:left-1/2 md:order-none md:-translate-x-1/2 md:text-[38px]"
        aria-label="VOLTA"
      >
        VOLTA
      </button>

      <div className="order-3 flex items-center gap-5 md:order-none md:gap-10">
        <div className="micro hidden items-center gap-3 md:flex" role="radiogroup" aria-label={t.header.langLabel}>
          {LANGS.map((l) => (
            <button
              key={l}
              role="radio"
              aria-checked={lang === l}
              onClick={() => setLang(l)}
              className={`uppercase transition-colors duration-300 ${lang === l ? 'text-cream' : 'text-cream/40 hover:text-cream/80'}`}
            >
              {l}
            </button>
          ))}
        </div>
        <button onClick={() => { sfx('click'); setMenuOpen(true); }} className="micro flex items-center gap-2 text-cream">
          <svg viewBox="0 0 8 8" className="h-2 w-2" aria-hidden>
            {[0, 6].flatMap((x) => [0, 6].map((y) => <rect key={`${x}${y}`} x={x} y={y} width="2" height="2" fill="currentColor" />))}
          </svg>
          {t.header.menu}
        </button>
        <button onClick={() => menuJump(() => goToSection('join'))} className="btn-white hidden md:inline-flex">
          {t.header.order}
        </button>
      </div>
    </header>
    </>
  );
}

/* ---------- Рамка: уголки, полоса прогресса, номер главы, подсказка листать ---------- */

export function Hud() {
  const corner = 'hud-corner';
  const index = useNavIndex();
  return (
    <>
      <div className="progress-track" aria-hidden>
        <div id="progress-head" className="progress-head" />
      </div>
      <div aria-hidden>
        <div className={`${corner} left-[var(--edge)] top-[92px] border-l border-t md:top-[112px]`} />
        <div className={`${corner} right-[var(--edge)] top-[92px] border-r border-t md:top-[112px]`} />
        <div className={`${corner} bottom-6 left-[var(--edge)] border-b border-l md:bottom-8`} />
        <div className={`${corner} bottom-6 right-[var(--edge)] border-b border-r md:bottom-8`} />
      </div>
      {/* номер главы на левом краю */}
      <div aria-hidden className="micro pointer-events-none fixed left-[var(--edge)] top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-3 text-cream/55 md:flex">
        <span className="[writing-mode:vertical-rl]">{String(Math.min(index, 8) + 1).padStart(2, '0')}</span>
        <span className="h-px w-2 bg-cream/40" />
        <span className="text-cream/30 [writing-mode:vertical-rl]">09</span>
      </div>
      {/* насечки на правом краю */}
      <div aria-hidden className="pointer-events-none fixed right-[var(--edge)] top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-24 md:flex">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-px w-2 bg-cream/40" />
        ))}
      </div>
      {/* «листай»: тройные шевроны по бокам внизу, только на первом экране */}
      <div aria-hidden className="pointer-events-none fixed inset-x-[var(--edge)] bottom-[18%] z-30 hidden justify-between text-cream/70 transition-opacity duration-700 md:flex" style={{ opacity: index === 0 ? 1 : 0 }}>
        {[0, 1].map((side) => (
          <div key={side} className="flex flex-col items-center gap-2.5">
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ animation: `chev 1.6s ${i * 0.2}s ease-in-out infinite` }}>
                <DotChevron />
              </span>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------- Запасной фон под 3D (если WebGL не завёлся) ---------- */

export function Backdrop() {
  const { flavorId } = useApp();
  return (
    <div className="bd" style={{ '--c': FLAVORS[flavorId].main } as CSSProperties} aria-hidden>
      <div className="bd-studio" />
    </div>
  );
}

/* ---------- Меню на весь экран ---------- */

export function Menu() {
  const { menuOpen, setMenuOpen, t, lang, setLang } = useApp();

  useEffect(() => {
    const lenis = getLenis();
    if (menuOpen) lenis?.stop();
    else lenis?.start();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, setMenuOpen]);

  if (!menuOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/90 px-[var(--edge)] backdrop-blur-md [animation:toast-in_0.5s_var(--ease-out)]">
      <div className="flex h-[92px] items-center justify-end pt-3 md:h-[104px]">
        <button onClick={() => { sfx('click'); setMenuOpen(false); }} className="micro text-cream">
          {t.header.close} ✕
        </button>
      </div>
      <nav className="swap-in my-auto flex flex-col gap-1 md:pl-[8vw]">
        {t.menu.map((m, i) => (
          <button
            key={m.id}
            onClick={() => {
              setMenuOpen(false);
              requestAnimationFrame(() => menuJump(() => goToSection(m.id)));
            }}
            className="group flex items-baseline gap-4 text-left"
            style={{ animationDelay: `${i * 0.05}s` }}
          >
            <span className="micro w-6 text-cream/40">0{i + 1}</span>
            <span className="display text-[13vw] text-cream/85 transition-colors group-hover:text-main md:text-[6.4vw]">{m.label}</span>
          </button>
        ))}
      </nav>
      <div className="micro flex items-center justify-between pb-8 text-cream/50">
        <div className="flex gap-3">
          {LANGS.map((l) => (
            <button key={l} onClick={() => setLang(l)} className={`uppercase ${lang === l ? 'text-cream' : ''}`}>
              {l}
            </button>
          ))}
        </div>
        <span>{t.footer.copy}</span>
      </div>
    </div>
  );
}

export function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  return (
    <div
      key={toast.id}
      className="toast micro fixed bottom-10 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-5 py-3.5 text-black shadow-[0_0_30px_rgba(255,255,255,0.25)]"
    >
      {toast.text}
    </div>
  );
}
