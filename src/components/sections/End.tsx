'use client';

import { useState } from 'react';
import { useApp } from '@/components/AppProvider';

export function Faq() {
  const { t, lang } = useApp();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section id="faq" className="relative z-20 px-6 pb-28 pt-[34vh] md:px-[calc(var(--edge)+88px)]">
      <h2 data-reveal className="display text-[52px] md:text-[clamp(64px,7.2vw,118px)]">
        <span className="block">{t.faq.title[0]}</span>
        <span className="block">{t.faq.title[1]}</span>
      </h2>
      <div className="mx-auto mt-16 max-w-[640px]">
        {t.faq.items.map((it, i) => (
          <div key={`${lang}-${i}`} className={`border-b border-cream/15 ${open === i ? 'faq-open' : ''}`}>
            <button
              onClick={() => {
                setOpen(open === i ? null : i);
              }}
              aria-expanded={open === i}
              className="flex w-full items-center justify-between gap-6 py-[18px] text-left text-[15px] font-medium transition-colors hover:text-main"
            >
              {it.q}
              <svg className="faq-chev h-3 w-3 shrink-0 transition-transform duration-500" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
                <path d="M2 4.5 6 8.5 10 4.5" />
              </svg>
            </button>
            <div className="faq-a">
              <div>
                <p className="pb-5 pr-10 text-[15px] leading-relaxed text-cream/65">{it.a}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Join() {
  const { t, showToast } = useApp();
  return (
    <section id="join" className="relative z-20 flex min-h-svh flex-col items-center px-6 pt-[22vh] text-center">
      <h2 data-reveal className="display text-[48px] md:text-[clamp(60px,6.4vw,104px)]">
        <span className="block">{t.join.title[0]}</span>
        <span className="block">{t.join.title[1]}</span>
      </h2>
      <p data-reveal className="mt-6 max-w-[440px] text-[15px] leading-relaxed text-cream/70">
        {t.join.text}
      </p>
      <div data-reveal className="mt-9 w-full max-w-[420px]">
        <button
          className="btn-white h-12 w-full"
          onClick={() => {
            showToast(t.join.toast);
          }}
        >
          {t.join.button}
        </button>
      </div>
      <footer className="mt-auto flex w-full flex-col items-center gap-5 pb-14 pt-24">
        <p className="micro text-cream/60">{t.footer.copy}</p>
        <nav className="micro flex flex-wrap justify-center gap-1 rounded-lg border border-cream/10 bg-black/40 p-1.5 text-cream/75">
          {t.footer.links.map((l, i) => (
            <a
              key={l}
              href="#"
              onClick={(e) => e.preventDefault()}
              className={`rounded-[5px] px-3 py-2 transition-colors hover:bg-cream/10 ${i === 0 ? 'border border-cream/30' : ''}`}
            >
              {l}
            </a>
          ))}
        </nav>
        <p className="micro text-cream/35">{t.footer.note}</p>
      </footer>
    </section>
  );
}
