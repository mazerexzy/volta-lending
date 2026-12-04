'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { FLAVORS, FLAVOR_LIST, flavorIndex, type FlavorId } from '@/lib/flavors';
import { fx, now } from '@/lib/fx';
import { DEFAULT_LANG, DICT, type Dict, type Lang } from '@/lib/i18n';

const LANG_KEY = 'volta-lang';

interface AppState {
  flavorId: FlavorId;
  /** Сменить вкус. dir — в какую сторону едет карусель (1 — вправо, -1 — влево). */
  setFlavor: (id: FlavorId, dir?: 1 | -1) => void;
  /** Шаг по вкусам по кругу */
  stepFlavor: (dir: 1 | -1) => void;
  /** Сколько раз меняли вкус — удобно как key для анимаций */
  swaps: number;
  toast: { id: number; text: string } | null;
  showToast: (text: string) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  /** Язык интерфейса (по умолчанию английский) и его тексты */
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Dict;
}

const Ctx = createContext<AppState | null>(null);

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp вне AppProvider');
  return v;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [flavorId, setFlavorId] = useState<FlavorId>('citrus');
  const [swaps, setSwaps] = useState(0);
  const [toast, setToast] = useState<AppState['toast']>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const current = useRef<FlavorId>('citrus');
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);

  // Сервер всегда отдаёт английскую версию. Если раньше выбрали русский — переключаемся сразу
  // после загрузки (под прелоадером, поэтому без мелькания английского текста).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved === 'ru' || saved === 'en') setLangState(saved);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {}
  }, []);

  // акцентный цвет интерфейса — цвет вкуса (меняется редко, без анимации на :root)
  useEffect(() => {
    document.documentElement.style.setProperty('--main', FLAVORS[flavorId].main);
  }, [flavorId]);

  const setFlavor = useCallback((id: FlavorId, dir?: 1 | -1) => {
    if (id === current.current) return;
    const d = dir ?? (flavorIndex(id) > flavorIndex(current.current) ? 1 : -1);
    current.current = id;
    fx.swapAt = now();
    fx.swapDir = d;
    setFlavorId(id);
    setSwaps((n) => n + 1);
  }, []);

  const stepFlavor = useCallback(
    (d: 1 | -1) => {
      const i = flavorIndex(current.current);
      setFlavor(FLAVOR_LIST[(i + d + FLAVOR_LIST.length) % FLAVOR_LIST.length].id, d);
    },
    [setFlavor],
  );

  const showToast = useCallback((text: string) => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const value = useMemo(
    () => ({ flavorId, setFlavor, stepFlavor, swaps, toast, showToast, menuOpen, setMenuOpen, lang, setLang, t: DICT[lang] }),
    [flavorId, setFlavor, stepFlavor, swaps, toast, showToast, menuOpen, lang, setLang],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
