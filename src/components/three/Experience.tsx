'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as THREE from 'three';
import { useApp } from '@/components/AppProvider';
import { FLAVORS, flavorAt, flavorIndex, type FlavorId } from '@/lib/flavors';
import { display, sans } from '@/lib/fonts';
import { fx, markReady, since } from '@/lib/fx';
import { nextFrame, setStage } from '@/lib/loading';
import { getLenis } from '@/lib/scroll';
import { sfx } from '@/lib/sound';
import { measureChapters, motion, readStory, smoothStory, view3d } from '@/lib/story';
import { getModel, loadModels, modelTextures } from './assets';
import { BACK_RY, CAN, Can, canTextures, dropUniforms, prebuildCan, type Highlight } from './Can';
import { BACK_HALF, BACK_V } from './canTextures';
import { ALL_KINDS, FRUIT_SIZE, FruitMesh } from './Fruit';
import { Podium, type PodiumState } from './Podium';
import { prebuildFruit } from './procedural';

const { clamp, lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
/** С лёгким перелётом в конце — для «выскакивающих» деталей */
const easeOutBack = (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
const c01 = (t: number) => clamp(t, 0, 1);

/** Сколько секунд прошло с начала интро (до него — 0; при прогреве — «всё уже показано») */
const introT = () => (fx.warmup ? 99 : fx.introStart < 0 ? 0 : since(fx.introStart));

/**
 * idle — в кадре только фон (FAQ и подвал): рисуем реже.
 * hold — идёт фоновая компиляция шейдеров, рисовать рано.
 */
const view = { idle: false, hold: false };
const pointer = { x: 0, y: 0 };
/** Мышь, сглаженная, — банка в главах чуть поворачивается за ней */
const ptr = { x: 0, y: 0 };
/** Инерционный наклон: пружина на отставании 3D от прокрутки — банка «догоняет» и покачивается */
const sway = { x: 0, v: 0 };

/**
 * Бесконечная карусель: целый индекс выбранной банки и её плавная позиция.
 * fpos — та же позиция на мягкой пружине: крупным планом (глава вкуса) банка едет через весь экран,
 * и быстрая пружина витрины там выглядела бы рывком.
 */
const carousel = { sel: 0, pos: 0, vel: 0, fpos: 0, fvel: 0 };
/** Главная банка — её группа нужна свету (прожектор на активный блок фактов) */
const mainCan = { outer: null as THREE.Group | null };

/**
 * Пул банок: в витрине видны 9 ближних, в «Линейке» — ряд во всю ширину.
 * 21 — с запасом за края кадра (там банки незаметно переходят с конца ряда в начало)
 * и кратно трём вкусам: при переходе по кругу банка не меняет вкус.
 */
const POOL = 21;
const HALF = Math.floor(POOL / 2);
const mod = (a: number, n: number) => ((a % n) + n) % n;
const relOf = (j: number, sel: number) => mod(j - mod(sel, POOL) + HALF, POOL) - HALF;

/**
 * «Линейка» листается мышью и пальцем: зажал и тянешь — ряд едет за рукой, бесконечно по кругу.
 * pos — какая банка (её номер в бесконечной карусели) сейчас в середине ряда, дробно;
 * target — куда ряд едет. Отпустили — та банка, что встала в середину, становится выбранным вкусом.
 * on — ряд в кадре и собран: его можно тянуть (в том числе пока снизу наезжает FAQ).
 */
const lineup = {
  pos: 0,
  target: 0,
  vel: 0,
  drag: false,
  axis: 0,
  sx: 0,
  sy: 0,
  lastX: 0,
  lastT: 0,
  wheelAt: 0,
  pxPerSlot: 150,
  on: false,
  cursor: '',
};
/** Место банки j на ряду (0 — середина), концы ряда — за краями кадра */
const lineU = (j: number) => mod(j - lineup.pos + POOL / 2, POOL) - POOL / 2;

interface Pose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  s: number;
}
const newPose = (): Pose => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 });
const KEYS: (keyof Pose)[] = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's'];
function mixInto(out: Pose, b: Pose, t: number) {
  if (t <= 0) return out;
  for (const k of KEYS) out[k] += (b[k] - out[k]) * t;
  return out;
}
const copyPose = (out: Pose, a: Pose) => {
  for (const k of KEYS) out[k] = a[k];
  return out;
};

/** Раскладка под экран: на телефоне всё мельче и смещено под текст */
function layout(w: number, h: number) {
  const mobile = w / h < 0.9;
  const hw = w / 2;
  const hh = h / 2;
  return mobile
    ? {
        mobile,
        hw,
        hh,
        heroY: 0.18,
        heroS: 0.6,
        spacing: 1.08,
        gap: 0.22,
        focus: { x: 0.36 * hw, y: -1.45, s: 1.25 },
        feat: { x: 0.5 * hw, s: 1.25, screenY: -0.46 * hh },
        stat: { s: 0.62 },
        line: { spacing: 0.37, s: 0.34, rise: 0.5, y: -0.05 },
      }
    : {
        mobile,
        hw,
        hh,
        heroY: -0.04,
        heroS: 0.8,
        spacing: 1.42,
        gap: 0.3,
        focus: { x: 0.2 * hw, y: -1.0, s: 1.72 },
        feat: { x: 0.08 * hw, s: 1.95, screenY: 0.12 * hh },
        stat: { s: 0.82 },
        line: { spacing: 0.62, s: 0.64, rise: 0.24, y: -0.1 },
      };
}
type Layout = ReturnType<typeof layout>;

/** Банка в витрине: d — смещение от центра в слотах (дробное, пока карусель едет) */
function carouselPose(out: Pose, d: number, i: number, t: number, L: Layout) {
  const ad = Math.abs(d);
  const c = 1 - Math.min(1, ad); // насколько банка «в центре»
  out.x = d * L.spacing + Math.sign(d) * Math.min(ad, 1) * L.gap;
  // соседи чуть глубже и «вразнобой», как банки, подвешенные в студии
  out.z = -(1 - c) * (1.1 + 0.5 * (mod(i, 2) === 1 ? 1 : 0)) - Math.max(0, ad - 1) * 0.45;
  out.y = L.heroY + (1 - c) * 0.14 * Math.sin(i * 2.3) + c * Math.sin(t * 1.1) * 0.045;
  // донышками к камере — висят над зрителем
  out.rx = lerp(-0.4 + 0.1 * Math.sin(i * 1.3), -0.15, c);
  out.rz = lerp(0.2 * Math.sin(i * 1.7), -0.2, c);
  out.ry = c * (Math.sin(t * 0.35) * 0.38 + ptr.x * 0.3) + (1 - c) * (i * 1.1 + t * 0.06);
  // ряд едет — банки прокручиваются по ходу и кренятся в сторону движения
  out.ry += carousel.vel * 0.3;
  out.rz -= carousel.vel * 0.045;
  out.s = L.heroS;
  return out;
}

/** Глава вкуса: банка крупно справа, сверху видна крышка */
function focusPose(out: Pose, t: number, L: Layout) {
  out.x = L.focus.x;
  out.y = L.focus.y;
  out.z = 0;
  out.rx = 0.18;
  out.ry = 0.25 + Math.sin(t * 0.3) * 0.08;
  out.rz = -0.3;
  out.s = L.focus.s;
  return out;
}

/**
 * Смена вкуса прямо в главе вкуса: d — смещение банки от центра карусели (−1…1, пока едет).
 * Новая банка въезжает справа с оборотом, старая уходит влево, по дуге и чуть в глубину.
 */
function focusSlide(P: Pose, d: number, w: number, L: Layout) {
  if (w <= 0.001 || Math.abs(d) < 1e-4) return;
  const arc = Math.sin(Math.PI * Math.min(1, Math.abs(d)));
  // за край кадра целиком, и на узком экране тоже
  P.x += d * Math.max(L.hw * 1.6, L.hw + 2.4) * w;
  P.y += arc * 0.3 * w;
  P.z -= arc * 1.1 * w;
  P.ry += d * 2.4 * w;
  P.rz -= d * 0.3 * w;
}

/**
 * Банка в «Линейке»: u — место в ряду (0 — середина).
 * Плотный ряд, закрученный спиралью, как цепочка ДНК: каждая следующая банка повёрнута вокруг оси
 * ряда на ~12° больше предыдущей — слева донышки смотрят прямо на зрителя, в середине банки стоят
 * почти ровно, справа видны крышки. Центры банок чуть обегают ось ряда — лента «закручивается».
 * Ряд уходит вправо вверх и вглубь; когда его тянут, спираль прокручивается.
 */
function linePose(out: Pose, u: number, t: number, L: Layout) {
  const sp = L.line.spacing;
  // ряд медленно плывёт вдоль себя — не стоит мёртвым
  u += Math.sin(t * 0.18) * 0.22;
  const twist = clamp(u * 0.21 - 0.12, -1.48, 1.42);
  out.x = u * sp;
  out.y = L.line.y + u * sp * L.line.rise - Math.cos(twist) * 0.09 + 0.09;
  out.z = -0.3 - u * sp * 0.2 + Math.sin(twist) * 0.12;
  out.rx = twist;
  out.rz = -0.3;
  out.ry = 0.2 + u * 0.08 + Math.sin(t * 0.3 + u * 0.7) * 0.06;
  out.s = L.line.s;
  // банка в середине (её и выберут) чуть выдвинута вперёд
  const c = Math.max(0, 1 - Math.abs(u));
  out.z += c * 0.22;
  out.s *= 1 + 0.05 * c;
  return out;
}

/* ---------- Одна банка из пула ---------- */

function PoolCan({ j, sel, highlight }: { j: number; sel: number; highlight: Highlight }) {
  const outer = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);
  const rel = relOf(j, sel);
  const main = rel === 0;
  const flavor = flavorAt(sel + rel);
  const viewport = useThree((s) => s.viewport);
  const P = useMemo(newPose, []);
  const A = useMemo(newPose, []);
  const B = useMemo(newPose, []);
  const opener = useMemo(() => ({ a: 0 }), []);

  useEffect(() => {
    if (main) mainCan.outer = outer.current;
  }, [main]);

  useFrame((state) => {
    const S = view3d;
    const t = state.clock.elapsedTime;
    const L = layout(viewport.width, viewport.height);
    const i = carousel.sel + rel;
    const d = i - carousel.pos;
    const it = introT();
    const g = outer.current;
    // прогрев под прелоадером: каждая банка пула один раз попадает в кадр —
    // иначе дальние банки «Линейки» впервые рисовались бы прямо во время перетаскивания
    if (fx.warmup) {
      g.visible = true;
      g.position.set((mod(j, 7) - 3) * 0.9, (Math.floor(j / 7) - 1) * 1.3, -1);
      g.rotation.set(0, 0, 0);
      g.scale.setScalar(0.3);
      inner.current.rotation.y = 0;
      return;
    }
    carouselPose(A, d, i, t, L);

    if (main) {
      copyPose(P, A);
      // интро: банка проявляется из темноты и чуть поднимается
      P.y -= (1 - easeOut(c01(it / 1.6))) * 0.35;
      // карусель едет — главная банка докручивается сильнее соседей
      P.ry += carousel.vel * 0.2;
      // язычок: в начале перехода к вкусу банку «открывают» (под звук «пш-ш»), потом он чуть приподнят
      opener.a = 1.25 * smooth(c01(S.focus * 4)) - 0.85 * smooth(c01((S.focus - 0.25) * 3));

      // наезд: банка крупно справа; по дороге подаётся к зрителю
      mixInto(P, focusPose(B, t, L), S.focus);
      const fb = Math.sin(Math.PI * S.focus);
      P.z += fb * 0.5;
      P.y += fb * 0.18;
      // смена вкуса в главе вкуса — карусель крупным планом
      focusSlide(P, i - carousel.fpos, S.focus * (1 - S.f0), L);

      // оборот: колонка фактов к камере, активный блок — на одной высоте экрана
      const e = Math.min(3, S.step);
      const k = Math.floor(e);
      const v = lerp(BACK_V[k], BACK_V[Math.min(3, k + 1)], e - k);
      highlight.v = v;
      highlight.h = BACK_HALF;
      highlight.amt = S.f0 * (1 - S.stat);
      highlight.glow = flavor.main;
      const localY = (v - 0.5) * CAN.h - 0.04;
      B.rx = 0.1;
      B.rz = -0.2;
      B.s = L.feat.s;
      B.ry = BACK_RY + Math.sin(t * 0.35) * 0.04;
      B.x = L.feat.x + localY * B.s * Math.sin(B.rz);
      B.y = L.feat.screenY - localY * B.s * Math.cos(B.rz);
      B.z = 0;
      mixInto(P, B, S.f0);
      // разворот к составу: банка докручивается с запасом, кренится и подаётся к зрителю
      const tb = Math.sin(Math.PI * S.f0);
      P.ry += tb * 0.55;
      P.rz -= tb * 0.3;
      P.z += tb * 0.6;
      P.y += tb * 0.12;
      // между шагами фактов банка покачивается и чуть подаётся вперёд
      const sb = Math.sin(Math.PI * (S.step - Math.floor(S.step)));
      P.ry += sb * 0.22;
      P.rz += sb * 0.06;
      P.z += sb * 0.22;

      // лозунг: банка по центру, к камере логотип
      B.x = 0;
      B.y = 0.04 + Math.sin(t * 0.9) * 0.04;
      B.z = 0;
      B.rx = 0.06;
      B.rz = -0.12;
      B.ry = TAU + Math.sin(t * 0.4) * 0.35;
      B.s = L.stat.s;
      mixInto(P, B, S.stat);
      P.s *= 1 + 0.08 * Math.sin(Math.PI * S.stat);
      P.y += Math.sin(Math.PI * S.stat) * 0.2;

      // линейка: встаёт в середину волны
      linePose(B, lineU(j), t, L);
      B.ry += TAU;
      mixInto(P, B, S.line);
      // в ряду язычок закрыт, как у всех
      opener.a *= 1 - S.line;
      // вопросы: волна уезжает вверх
      P.y += S.faq * (L.hh * 2 + 1.6);

      // к вкусу банка делает полный оборот (садится в ту же позу) — переход живой, а не «проезд»
      P.ry += TAU * smooth(S.focus);
      // в главах банка дышит и следит за мышью
      const pw = S.focus * (1 - S.line);
      P.ry += ptr.x * 0.16 * pw;
      P.rx += ptr.y * 0.06 * pw;
      P.y += Math.sin(t * 0.8) * 0.03 * pw;

      // петля: подвал уходит — одна банка поднимается снизу с оборотом, встаёт в центр,
      // выпрямленная; потом кренится как в витрине, а вокруг собираются соседи и подиум
      if (S.loop > 0) {
        const p = S.loop;
        copyPose(P, A);
        P.y -= (1 - easeOut(c01((p - 0.08) / 0.4))) * viewport.height * 1.15;
        P.ry -= (1 - smooth(c01((p - 0.08) / 0.62))) * TAU;
        const tilt = smooth(c01((p - 0.42) / 0.45));
        P.rx = lerp(0.05, P.rx, tilt);
        P.rz = lerp(0, P.rz, tilt);
        P.s *= lerp(0.88, 1, smooth(c01((p - 0.3) / 0.6)));
        opener.a = 0;
      }

      // инерция: на переходах банка кренится и, догнав прокрутку, покачивается
      const lean = sway.x * (1 - S.faq);
      P.rz += lean * 0.3;
      P.rx -= lean * 0.12;
      P.ry += lean * 0.25;
      g.visible = true;
    } else {
      const ad = Math.abs(d);
      const hero = 1 - S.focus;
      if (S.loop > 0) {
        // петля: соседи съезжаются из-за краёв и из глубины, по ходу прокрутки — ближние раньше
        copyPose(P, A);
        const k = smooth(c01((S.loop - 0.42 - ad * 0.035) / 0.42));
        const sg = Math.sign(d);
        P.x *= 1 + (1 - k) * 2.4;
        P.z -= (1 - k) * 1.4;
        P.y += (1 - k) * 0.3 * Math.sin(i * 1.7);
        P.ry += (1 - k) * 2.2 * sg;
        P.rz += (1 - k) * 0.45 * sg;
        g.visible = ad < 4.6 && k > 0.001;
      } else if (hero > 0.001 && S.line <= 0) {
        copyPose(P, A);
        // интро: соседи выезжают из-за краёв, ближние раньше
        const k = easeOut(c01((it - 1.3 - ad * 0.13) / 1.2));
        P.x *= 1 + (1 - k) * 1.6;
        P.rz += (1 - k) * 0.4 * Math.sign(d);
        // наезд камеры: соседи пролетают мимо зрителя за края кадра
        P.z += S.focus * 7;
        P.x *= 1 + S.focus * 1.4;
        g.visible = ad < 4.6 && k > 0.001 && P.z < 5.6;
      } else if (S.f0 < 0.5 && S.line <= 0 && Math.abs(i - carousel.fpos) < 1.35 && carousel.fpos !== carousel.sel) {
        // глава вкуса: уходящая (или въезжающая) банка при смене вкуса
        focusPose(P, t, L);
        focusSlide(P, i - carousel.fpos, 1, L);
        g.visible = true;
      } else if (S.line > 0 && S.faq < 0.999) {
        const u = lineU(j);
        linePose(P, u, t, L);
        // ряд собирается из глубины от середины к краям
        const k = smooth(c01(S.line * 1.6 - Math.abs(u) * 0.055));
        P.y -= (1 - k) * 2.6;
        P.z -= (1 - k) * 3;
        P.y += S.faq * (L.hh * 2 + 1.6);
        // покачивание по инерции — как у главной банки, весь ряд вместе
        const lean = sway.x * (1 - S.faq);
        P.rz += lean * 0.3;
        P.rx -= lean * 0.12;
        P.ry += lean * 0.25;
        g.visible = k > 0.001;
      } else g.visible = false;
    }

    if (!g.visible) return;
    g.position.set(P.x, P.y, P.z);
    g.rotation.set(P.rx, 0, P.rz);
    g.scale.setScalar(P.s);
    inner.current.rotation.y = P.ry;
  });

  return (
    <group ref={outer} visible={false}>
      <group ref={inner}>
        <Can flavorId={flavor.id} highlight={main ? highlight : undefined} tab={main ? opener : undefined} />
      </group>
    </group>
  );
}

/* ---------- Живой фон: студия, свет вкуса, туман лозунга ---------- */

const BG_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;
const BG_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uAspect;
  uniform float uStudio;
  uniform float uFlavor;
  uniform float uFog;
  uniform float uLight;
  uniform vec3 uColor;
  uniform vec3 uColor2;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }
  float blob(vec2 uv, vec2 c, vec2 r) { vec2 d = (uv - c) / r; return exp(-dot(d, d)); }

  void main() {
    vec2 uv = vUv;
    vec2 p = vec2((uv.x - 0.5) * uAspect, uv.y);
    float t = uTime;

    // студия: чёрный верх, светлая дымка «пола», цветные отсветы под подиумом
    float smoke = fbm(p * 1.7 + vec2(t * 0.015, -t * 0.01));
    vec3 studio = vec3(0.085) * blob(uv, vec2(0.3, 0.27), vec2(0.72, 0.25)) * (0.7 + 0.6 * smoke);
    studio += vec3(0.05) * blob(uv, vec2(0.72, 0.2), vec2(0.65, 0.22)) * (0.7 + 0.6 * smoke);
    studio *= smoothstep(0.78, 0.32, uv.y);
    studio += uColor * 0.32 * blob(uv, vec2(0.42, -0.02), vec2(0.22, 0.12));
    studio += uColor2 * 0.18 * blob(uv, vec2(0.6, -0.04), vec2(0.2, 0.1));

    // глава вкуса: тёмный верх, внизу полоса света цвета вкуса, дым медленно плывёт
    float drift = fbm(p * 1.3 + vec2(-t * 0.02, t * 0.012));
    vec3 fc = mix(uColor, vec3(dot(uColor, vec3(0.299, 0.587, 0.114))), 0.22);
    vec3 flavor = fc * (0.01 + 0.26 * blob(uv, vec2(0.5, 0.06), vec2(1.05, 0.27)) * (0.55 + 0.9 * drift));
    flavor += fc * 0.035 * blob(uv, vec2(0.78, 0.5), vec2(0.45, 0.4)) * drift;
    flavor *= 0.2 + 0.8 * smoothstep(0.95, 0.15, uv.y);

    // лозунг: светлые клубы цветного тумана
    float c1 = fbm(p * 0.9 + vec2(t * 0.03, t * 0.012));
    float c2 = fbm(p * 2.1 - vec2(t * 0.018, -t * 0.026));
    float clouds = smoothstep(0.28, 0.82, c1 * 0.72 + c2 * 0.42);
    // пастель: цвет вкуса, сильно разбавленный белым, — светлое облако, а не грязный дым
    vec3 pale = mix(fc, vec3(1.0), 0.58);
    vec3 fog = mix(pale * 0.32, pale * 0.95, clouds);
    fog *= 0.7 + 0.45 * blob(uv, vec2(0.5, 0.52), vec2(0.85, 0.65));

    vec3 col = (studio * uStudio + flavor * uFlavor + fog * uFog) * uLight;
    gl_FragColor = vec4(col, 1.0);
  }
`;

function Backdrop3D({ color }: { color: string }) {
  const size = useThree((s) => s.size);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BG_VERT,
        fragmentShader: BG_FRAG,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uAspect: { value: 1.6 },
          uStudio: { value: 1 },
          uFlavor: { value: 0 },
          uFog: { value: 0 },
          uLight: { value: 0 },
          uColor: { value: new THREE.Color(color) },
          uColor2: { value: new THREE.Color('#3a6cff') },
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const want = useMemo(() => new THREE.Color(), []);
  useFrame((st, dt) => {
    const S = view3d;
    const u = mat.uniforms;
    u.uTime.value = st.clock.elapsedTime;
    u.uAspect.value = size.width / size.height;
    const fl = S.loop > 0 ? 0 : S.focus * (1 - S.stat);
    const fg = S.loop > 0 ? 0 : S.stat * (1 - S.line);
    u.uFlavor.value = fl;
    u.uFog.value = fg;
    u.uStudio.value = Math.max(0, 1 - fl - fg);
    u.uLight.value = smooth(c01((introT() - 0.5) / 1.6));
    want.set(color);
    u.uColor.value.lerp(want, 1 - Math.exp(-4 * dt));
  });
  return (
    <mesh renderOrder={-1000} frustumCulled={false} material={mat}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

/* ---------- Лозунг: огромный текст за банкой ---------- */

function textTexture(line: string, family: string) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const fs = 300;
  ctx.font = `italic 900 ${fs}px ${family}`;
  const w = Math.ceil(ctx.measureText(line).width + fs * 0.3);
  c.width = w;
  c.height = Math.ceil(fs * 1.08);
  ctx.font = `italic 900 ${fs}px ${family}`;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(line, fs * 0.08, fs * 0.9);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, w: c.width, h: c.height };
}

function StatementText({ lines, color }: { lines: readonly [string, string]; color: string }) {
  const viewport = useThree((s) => s.viewport);
  const refs = [useRef<THREE.Mesh>(null!), useRef<THREE.Mesh>(null!)];
  const tex = useMemo(() => lines.map((l) => textTexture(l.toUpperCase(), display.style.fontFamily)), [lines]);
  const mats = useMemo(
    () => tex.map((x) => new THREE.MeshBasicMaterial({ map: x.tex, transparent: true, depthWrite: false, opacity: 0 })),
    [tex],
  );
  useEffect(
    () => () => {
      tex.forEach((x) => x.tex.dispose());
      mats.forEach((m) => m.dispose());
    },
    [tex, mats],
  );
  const tint = useMemo(() => new THREE.Color(), []);
  const Z = -2.6;

  useFrame((st) => {
    const S = view3d;
    // проявляется во второй половине перехода — когда факты уже ушли
    const w = S.loop > 0 ? 0 : smooth(c01((S.stat - 0.45) / 0.55)) * (1 - c01(S.line * 1.6));
    // видимая ширина кадра на глубине текста
    const vis = viewport.getCurrentViewport(st.camera, new THREE.Vector3(0, 0, Z));
    const widest = Math.max(tex[0].w, tex[1].w);
    const k = (vis.width * (narrow(vis) ? 0.98 : 0.9)) / widest;
    tint.set(color).lerp(new THREE.Color('#ffffff'), 0.86);
    refs.forEach((r, i) => {
      const m = r.current;
      m.visible = w > 0.01;
      if (!m.visible) return;
      const dir = i === 0 ? -1 : 1;
      m.scale.set(tex[i].w * k, tex[i].h * k, 1);
      // строки съезжаются навстречу, на выходе разъезжаются
      m.position.set(dir * ((1 - S.stat) * 2.4 + S.line * 3) + Math.sin(st.clock.elapsedTime * 0.3 + i) * 0.05, (i === 0 ? 0.46 : -0.46) * tex[i].h * k * 0.92, Z);
      mats[i].opacity = w * 0.62;
      m.scale.multiplyScalar(1 + (1 - w) * 0.08);
      mats[i].color.copy(tint);
    });
  });
  return (
    <>
      {mats.map((m, i) => (
        <mesh key={i} ref={refs[i]} material={m} visible={false} renderOrder={-10}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      ))}
    </>
  );
}
const narrow = (vis: { width: number; height: number }) => vis.width / vis.height < 0.9;

/* ---------- Свет по главам ---------- */

function Rig({ color }: { color: string }) {
  const scene = useThree((s) => s.scene);
  const key = useRef<THREE.DirectionalLight>(null!);
  const rimL = useRef<THREE.SpotLight>(null!);
  const rimR = useRef<THREE.SpotLight>(null!);
  const fspot = useRef<THREE.SpotLight>(null!);
  const ftarget = useMemo(() => new THREE.Object3D(), []);
  const tint = useMemo(() => new THREE.Color(color), []); // eslint-disable-line react-hooks/exhaustive-deps
  const want = useMemo(() => new THREE.Color(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    const S = view3d;
    const intro = smooth(c01((introT() - 0.2) / 1.5));
    const hero = S.loop > 0 ? 1 : 1 - S.focus;
    const feat = S.loop > 0 ? 0 : S.f0 * (1 - S.stat);
    const stat = S.loop > 0 ? 0 : S.stat * (1 - S.line);
    const line = S.loop > 0 ? 0 : S.line;
    const focus = S.loop > 0 ? 0 : S.focus * (1 - S.f0);
    // окружение (отражения в металле): в фактах почти гасим — банка тёмная, светится только блок
    scene.environmentIntensity = intro * (0.5 * hero + 0.95 * focus + 0.035 * feat + 1.0 * stat + 0.9 * line);
    // блики в каплях — вслед за светом сцены (в фактах банка тёмная, капли светятся только в луче)
    dropUniforms.uDropLight.value = intro * (0.7 * hero + 1.0 * focus + 0.08 * feat + 0.9 * stat + 0.8 * line);
    key.current.intensity = intro * (0.25 * hero + 1.5 * focus + 0.02 * feat + 1.7 * stat + 1.3 * line);

    want.set(color);
    tint.lerp(want, 1 - Math.exp(-4 * dt));
    rimL.current.color.copy(tint);
    // в фактах контровой свет цвета вкуса обрисовывает силуэт тёмной банки
    rimL.current.intensity = intro * (40 * hero + 110 * focus + 95 * feat + 60 * stat + 70 * line);
    rimR.current.intensity = intro * (25 * hero + 40 * focus + 14 * feat + 40 * stat + 50 * line);

    // прожектор на активный блок фактов: пятно света едет по этикетке вслед за шагом
    const m = mainCan.outer;
    if (m && feat > 0.001) {
      const e = Math.min(3, S.step);
      const k = Math.floor(e);
      const v = lerp(BACK_V[k], BACK_V[Math.min(3, k + 1)], e - k);
      tmp.set(0, (v - 0.5) * CAN.h - 0.04, CAN.r);
      m.localToWorld(tmp);
      ftarget.position.copy(tmp);
      ftarget.updateMatrixWorld();
      fspot.current.position.set(tmp.x + 1.2, tmp.y + 1.4, tmp.z + 4.2);
      fspot.current.intensity = 48 * feat;
      fspot.current.color.copy(tint).lerp(want.set('#ffffff'), 0.55);
    } else fspot.current.intensity = 0;
  });

  return (
    <>
      <ambientLight intensity={0.04} />
      <directionalLight ref={key} position={[3, 4, 6]} />
      <spotLight ref={rimL} position={[-4.5, 3.5, -4]} angle={0.7} penumbra={1} decay={2} />
      <spotLight ref={rimR} position={[4.5, -1, -4.5]} angle={0.7} penumbra={1} decay={2} color="#cfe0ff" />
      <spotLight ref={fspot} target={ftarget} angle={0.13} penumbra={1} decay={2} />
      <primitive object={ftarget} />
      <Environment resolution={512} frames={1}>
        <color attach="background" args={['#0b0b0c']} />
        {/* мягкий софтбокс сверху и широкие полосы по бокам — длинные спокойные блики на металле */}
        <Lightformer form="rect" intensity={2} rotation-x={Math.PI / 2} position={[0, 6, 1]} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={2.6} position={[-4, 0.5, 4]} scale={[1.6, 12, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[4.2, 0, 3.5]} scale={[1.1, 12, 1]} />
        <Lightformer form="rect" intensity={1.4} rotation-y={Math.PI} position={[-3, 0, -6]} scale={[1.2, 12, 1]} />
        <Lightformer form="rect" intensity={0.8} rotation-y={Math.PI} position={[3, 0, -6]} scale={[1, 12, 1]} />
        <Lightformer form="circle" intensity={0.4} position={[0, -5, 5]} scale={7} />
      </Environment>
    </>
  );
}

/* ---------- Фрукты в главе про вкус: немного и в глубине ---------- */

const FRUIT_SLOTS: { x: number; y: number; z: number; k: number; spin: number }[] = [
  { x: 0.92, y: -0.63, z: -1.5, k: 1.2, spin: 0.3 },
  { x: -0.62, y: -0.8, z: -3.2, k: 1.5, spin: -0.35 },
  { x: 1.0, y: -0.5, z: 0.9, k: 1.1, spin: 0.45 },
];

function FocusFruits({ flavorId }: { flavorId: FlavorId }) {
  const kinds = FLAVORS[flavorId].fruits;
  const refs = useRef<THREE.Group[]>([]);
  const viewport = useThree((s) => s.viewport);
  useFrame((state) => {
    const S = view3d;
    const t = state.clock.elapsedTime;
    const L = layout(viewport.width, viewport.height);
    const w = S.loop > 0 ? 0 : S.focus * (1 - c01(S.f0 * 1.6));
    FRUIT_SLOTS.forEach((slot, i) => {
      const g = refs.current[i];
      if (!g) return;
      const k = easeOut(c01(w * 1.3 - i * 0.1));
      // сменили вкус в этой главе — новые фрукты выскакивают вслед за банкой
      const pop = easeOutBack(c01((since(fx.swapAt) - 0.18 - i * 0.07) / 0.7));
      g.visible = k * pop > 0.01 && !(L.mobile && i === 1);
      if (!g.visible) return;
      g.position.set(
        slot.x * L.hw + (1 - pop) * L.hw * 0.5 * fx.swapDir,
        slot.y * L.hh + (1 - k) * -1 + Math.sin(t * 0.6 + i) * 0.07,
        slot.z,
      );
      g.scale.setScalar(FRUIT_SIZE[kinds[i]] * slot.k * k * Math.max(0, pop) * (L.mobile ? 0.75 : 1));
      g.rotation.set(t * slot.spin * 0.6 + i, t * slot.spin + i * 2, 0.3 * i);
    });
  });
  return (
    <>
      {FRUIT_SLOTS.map((_, i) => (
        <group key={`${flavorId}-${i}`} ref={(el) => void (el && (refs.current[i] = el))} visible={false}>
          <FruitMesh kind={kinds[i]} />
        </group>
      ))}
    </>
  );
}

/* ---------- Сцена ---------- */

function Scene({ flavorId }: { flavorId: FlavorId }) {
  const { t, setFlavor } = useApp();
  const flavor = FLAVORS[flavorId];
  const scene = useThree((s) => s.scene);
  const viewport = useThree((s) => s.viewport);
  const size = useThree((s) => s.size);
  const [sel, setSel] = useState(() => flavorIndex(flavorId));
  const selRef = useRef(sel);
  const highlight = useMemo<Highlight>(() => ({ v: 0.5, h: 0.07, amt: 0 }), []);
  const podium = useMemo<PodiumState>(() => ({ x: 0, y: 0, s: 1, w: 0, drop: 0, rise: 0, dolly: 0 }), []);

  useMemo(() => {
    carousel.sel = selRef.current;
    carousel.pos = selRef.current;
    carousel.fpos = selRef.current;
    lineup.pos = lineup.target = selRef.current;
    scene.fog = new THREE.Fog('#030303', 6.6, 9.2);
  }, [scene]);

  // смена вкуса: карусель едет на нужное число слотов в сторону, куда листали
  useEffect(() => {
    const cur = mod(selRef.current, 3);
    const target = flavorIndex(flavorId);
    if (cur === target) return;
    let delta = (target - cur + 3) % 3;
    if (fx.swapDir < 0) delta -= 3;
    selRef.current += delta;
    carousel.sel = selRef.current;
    setSel(selRef.current);
  }, [flavorId]);

  // банка, вставшая в середину «Линейки», становится выбранным вкусом:
  // вернёшься наверх — в витрине и главах будет она
  const commit = useCallback(
    (k: number) => {
      lineup.target = k;
      const prev = carousel.sel;
      if (k === prev) return;
      selRef.current = k;
      carousel.sel = carousel.pos = carousel.fpos = k;
      carousel.vel = carousel.fvel = 0;
      setSel(k);
      sfx('click');
      setFlavor(flavorAt(k).id, k > prev ? 1 : -1);
    },
    [setFlavor],
  );

  // перетаскивание «Линейки»: мышь, палец, горизонтальный жест тачпада — пока ряд в кадре
  useEffect(() => {
    const can = () => lineup.on;
    const start = (x: number, y: number) => {
      lineup.drag = true;
      lineup.axis = 0;
      lineup.sx = lineup.lastX = x;
      lineup.sy = y;
      lineup.lastT = performance.now();
      lineup.vel = 0;
    };
    const move = (x: number, y: number) => {
      if (!lineup.drag) return;
      if (lineup.axis === 0 && (Math.abs(x - lineup.sx) > 3 || Math.abs(y - lineup.sy) > 3)) {
        lineup.axis = Math.abs(x - lineup.sx) > Math.abs(y - lineup.sy) ? 1 : 2;
        // вбок — тянем ряд, страница стоит; вертикально — обычная прокрутка
        if (lineup.axis === 1) getLenis()?.stop();
        else lineup.drag = false;
      }
      if (lineup.axis !== 1) return;
      const now = performance.now();
      const ds = -(x - lineup.lastX) / lineup.pxPerSlot;
      lineup.target += ds;
      lineup.vel += (ds / (Math.max(8, now - lineup.lastT) / 1000) - lineup.vel) * 0.4;
      lineup.lastX = x;
      lineup.lastT = now;
    };
    const end = () => {
      if (!lineup.drag && lineup.axis !== 1) return;
      if (lineup.axis === 1) {
        // бросок: по инерции ещё несколько банок, если отпустили на ходу
        const fresh = performance.now() - lineup.lastT < 90;
        commit(Math.round(lineup.target + (fresh ? clamp(lineup.vel * 0.22, -7, 7) : 0)));
        getLenis()?.start();
      }
      lineup.drag = false;
      lineup.axis = 0;
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !can()) return;
      if ((e.target as Element | null)?.closest?.('button, a, input, header, nav')) return;
      start(e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => e.pointerType === 'mouse' && move(e.clientX, e.clientY);
    const onUp = (e: PointerEvent) => e.pointerType === 'mouse' && end();
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || !can()) return;
      if ((e.target as Element | null)?.closest?.('button, a, input, header, nav')) return;
      start(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      move(e.touches[0].clientX, e.touches[0].clientY);
      if (lineup.axis === 1 && e.cancelable) e.preventDefault();
    };
    // тачпад: горизонтальный жест листает ряд (и не уводит браузер «назад»)
    const onWheel = (e: WheelEvent) => {
      if (!can() || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 1) return;
      e.preventDefault();
      lineup.target += e.deltaX / lineup.pxPerSlot;
      lineup.wheelAt = performance.now();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
      window.removeEventListener('wheel', onWheel);
    };
  }, [commit]);

  useEffect(() => {
    const measure = () => measureChapters();
    measure();
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('resize', measure);
    window.addEventListener('pointermove', onMove);
    ScrollTrigger.addEventListener('refresh', measure);
    const late = setTimeout(measure, 800);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('pointermove', onMove);
      ScrollTrigger.removeEventListener('refresh', measure);
      clearTimeout(late);
    };
  }, []);

  // раньше всех: снимок прокрутки, ход карусели, туман и витрина
  useFrame((state, dtRaw) => {
    readStory(window.scrollY);
    // капли на банках стекают по общим часам
    dropUniforms.uDropTime.value = state.clock.elapsedTime;
    const dt = Math.min(dtRaw, 1 / 30);
    const S = smoothStory(dt);
    for (let i = 0; i < 2; i++) {
      const h = dt / 2;
      // карусель: пружина с лёгким перелётом — ряд доезжает и чуть возвращается
      carousel.vel += ((carousel.sel - carousel.pos) * 60 - carousel.vel * 11.5) * h;
      carousel.pos += carousel.vel * h;
      carousel.fvel += ((carousel.sel - carousel.fpos) * 26 - carousel.fvel * 8.2) * h;
      carousel.fpos += carousel.fvel * h;
      // наклон по инерции прокрутки: мягкая пружина, банка покачивается и успокаивается
      sway.v += ((motion.lag - sway.x) * 42 - sway.v * 6.5) * h;
      sway.x += sway.v * h;
    }
    if (Math.abs(carousel.sel - carousel.pos) < 2e-3 && Math.abs(carousel.vel) < 2e-2) {
      carousel.pos = carousel.sel;
      carousel.vel = 0;
    }
    if (Math.abs(carousel.sel - carousel.fpos) < 2e-3 && Math.abs(carousel.fvel) < 2e-2) {
      carousel.fpos = carousel.sel;
      carousel.fvel = 0;
    }
    // «Линейка»: тянуть можно, пока ряд собран и в кадре (и пока снизу наезжает FAQ)
    lineup.on = S.line > 0.995 && S.faq < 0.9 && S.loop <= 0;
    if (!lineup.drag && (S.line <= 0 || S.faq >= 0.999 || S.loop > 0)) {
      // ряд не виден — в его середине всегда выбранная банка
      lineup.pos = lineup.target = carousel.sel;
    } else if (!lineup.drag && performance.now() - lineup.wheelAt > 160) {
      // отпустили (или затих жест тачпада) — ряд докатывается ровно на банку, она и выбрана
      const k = Math.round(lineup.target);
      if (k !== carousel.sel) commit(k);
      else lineup.target = k;
    }
    lineup.pos += (lineup.target - lineup.pos) * (1 - Math.exp(-9 * dt));
    if (Math.abs(lineup.target - lineup.pos) < 1e-4) lineup.pos = lineup.target;
    // курсор: рука над рядом, «схватил» — пока тянут
    const cur = lineup.drag && lineup.axis === 1 ? 'grabbing' : lineup.on ? 'grab' : '';
    if (cur !== lineup.cursor) {
      const html = document.documentElement;
      html.classList.toggle('lineup-grab', cur === 'grab');
      html.classList.toggle('lineup-grabbing', cur === 'grabbing');
      lineup.cursor = cur;
    }
    const kp = 1 - Math.exp(-3 * dt);
    ptr.x += (pointer.x - ptr.x) * kp;
    ptr.y += (pointer.y - ptr.y) * kp;
    const L = layout(viewport.width, viewport.height);
    // сколько пикселей экрана в одном слоте волны (банки чуть глубже нуля — множитель)
    lineup.pxPerSlot = (size.width / viewport.width) * L.line.spacing * 0.92;
    const it = introT();
    const hero = S.loop > 0 ? 1 : 1 - S.focus;

    // туман: в витрине соседи тонут в темноте, дальше его нет
    const fog = scene.fog as THREE.Fog;
    fog.near = lerp(60, 6.6, hero);
    fog.far = lerp(90, 9.2, hero);

    podium.x = 0;
    podium.y = L.heroY;
    podium.s = L.heroS * 0.975;
    if (S.loop > 0) {
      // петля: подиум собирается вслед за соседями, к точке перескока — ровно как в витрине
      podium.w = smooth(c01((S.loop - 0.5) / 0.35));
      podium.drop = easeOut(c01((S.loop - 0.55) / 0.42));
      podium.rise = easeOut(c01((S.loop - 0.6) / 0.38));
      podium.dolly = 0;
    } else {
      podium.w = hero * smooth(c01((it - 0.3) / 1.2));
      podium.drop = easeOut(c01((it - 0.8) / 1.4));
      podium.rise = easeOut(c01((it - 0.9) / 1.3));
      podium.dolly = S.focus;
    }

    view.idle = S.faq > 0.999 && S.loop <= 0;
  }, -1);

  const pool = useMemo(() => Array.from({ length: POOL }, (_, j) => j), []);

  return (
    <>
      <Backdrop3D color={flavor.main} />
      <Rig color={flavor.main} />
      <Podium color={flavor.main} state={podium} />
      {pool.map((j) => (
        <PoolCan key={j} j={j} sel={sel} highlight={highlight} />
      ))}
      <FocusFruits flavorId={flavorId} />
      <StatementText lines={t.statement} color={flavor.main} />
    </>
  );
}

/* ---------- Загрузка: всё тяжёлое делаем, пока висит прелоадер ---------- */

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Шрифты → модели (по байтам) → процедурные фрукты и банка. Потом монтируется сцена. */
function Boot({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    let alive = true;
    (async () => {
      setStage('fonts');
      const d = display.style.fontFamily;
      const s = sans.style.fontFamily;
      // этикетки и лозунг рисуются фирменными шрифтами — без них выйдет запасной
      await Promise.race([
        Promise.all([
          document.fonts.load(`italic 900 100px ${d}`),
          document.fonts.load(`500 20px ${s}`),
          document.fonts.load(`600 20px ${s}`),
        ]),
        wait(4000),
      ]);
      setStage('fonts', 1);

      await loadModels((p) => setStage('models', p));

      const kinds = ALL_KINDS.filter((k) => !getModel(k));
      const CAN_STEPS = 5;
      const total = kinds.length + CAN_STEPS;
      for (let i = 0; i < kinds.length; i++) {
        prebuildFruit(kinds[i]);
        setStage('fruits', (i + 1) / total);
        await nextFrame();
      }
      await prebuildCan(async (done, n) => {
        setStage('fruits', (kinds.length + (done / n) * CAN_STEPS) / total);
        await nextFrame();
      });
    })()
      .catch((e) => console.error('[volta] не всё загрузилось, продолжаем с тем, что есть', e))
      .finally(() => {
        if (!alive) return;
        fx.warmup = true;
        view.hold = true;
        onDone();
      });
    return () => {
      alive = false;
    };
  }, [onDone]);
  return null;
}

/**
 * Прогрев видеокарты: всё, что появится по ходу, один раз попадает в кадр (его закрывает прелоадер).
 * Шейдеры компилируются в фоне, текстуры заливаются заранее, постобработка делает первые кадры.
 */
function Warmup({ onDone }: { onDone: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    let alive = true;
    (async () => {
      setStage('gpu', 0.02);
      await nextFrame();
      const chunks: THREE.Object3D[] = [];
      for (const child of scene.children) {
        if (child.userData.warmup) chunks.push(...child.children);
        else chunks.push(child);
      }
      let ready = 0;
      const pending: Promise<unknown>[] = [];
      for (let i = 0; i < chunks.length; i++) {
        if (!alive) return;
        pending.push(
          gl.compileAsync(chunks[i], camera, scene).then(() => {
            ready++;
            setStage('gpu', 0.02 + 0.6 * (ready / chunks.length));
          }),
        );
        if (i % 4 === 3) await nextFrame();
      }
      await Promise.all(pending);

      const textures = [...canTextures(), ...modelTextures()];
      const maxAniso = gl.capabilities.getMaxAnisotropy();
      for (let i = 0; i < textures.length; i++) {
        textures[i].anisotropy = maxAniso;
        gl.initTexture(textures[i]);
        setStage('gpu', 0.62 + 0.2 * ((i + 1) / textures.length));
        await nextFrame();
      }

      // несколько настоящих кадров: компилируются проходы постобработки и заливаются буферы
      view.hold = false;
      for (let i = 0; i < 5; i++) await nextFrame();
      setStage('gpu', 1);
    })()
      .catch((e) => console.error('[volta] прогрев не удался', e))
      .finally(() => {
        if (!alive) return;
        view.hold = false;
        fx.warmup = false;
        onDone();
      });
    return () => {
      alive = false;
    };
  }, [gl, scene, camera, onDone]);

  return (
    <group position={[0, -0.6, 2]} userData={{ warmup: true }}>
      {ALL_KINDS.map((k, i) => (
        <group key={k} position={[(i - (ALL_KINDS.length - 1) / 2) * 0.32, 0, 0]} scale={0.28}>
          <FruitMesh kind={k} />
        </group>
      ))}
    </group>
  );
}

/**
 * Рендер через постобработку: мягкое свечение ярких мест, тональная кривая AgX, виньетка и
 * плёночное зерно — то, что делает картинку «киношной», а не просто трёхмерной.
 */
function RenderGate() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const composer = useRef<EffectComposer | null>(null);
  const frame = useRef(0);

  // создаём в эффекте, а не в useMemo: в режиме разработки React монтирует дважды,
  // и созданный заранее композер оказался бы уже уничтоженным
  useEffect(() => {
    const mobile = window.matchMedia('(pointer: coarse)').matches;
    const c = new EffectComposer(gl, { multisampling: mobile ? 0 : 4, frameBufferType: THREE.HalfFloatType });
    c.addPass(new RenderPass(scene, camera));
    const bloom = new BloomEffect({ intensity: 0.7, luminanceThreshold: 0.84, luminanceSmoothing: 0.28, mipmapBlur: true, radius: 0.7 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    const vignette = new VignetteEffect({ offset: 0.26, darkness: 0.68 });
    const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY });
    noise.blendMode.opacity.value = 0.07;
    c.addPass(new EffectPass(camera, bloom, tone, vignette, noise));
    gl.toneMapping = THREE.NoToneMapping;
    composer.current = c;
    return () => {
      composer.current = null;
      c.dispose();
    };
  }, [gl, scene, camera]);

  useEffect(() => {
    composer.current?.setSize(size.width, size.height);
  }, [size, dpr]);

  useFrame((_, dt) => {
    if (view.hold) return;
    // в FAQ и подвале в кадре только фон — хватит 15 кадров в секунду
    if (view.idle && frame.current++ % 4 !== 0) return;
    const c = composer.current;
    if (!c) return;
    const auto = gl.autoClear;
    gl.autoClear = true;
    c.render(dt);
    gl.autoClear = auto;
  }, 1);
  return null;
}

const MAX_DPR = 1.75;

export default function Experience() {
  const { flavorId } = useApp();
  const [phase, setPhase] = useState<'load' | 'warm' | 'live'>('load');
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, MAX_DPR));
  const loaded = useCallback(() => setPhase('warm'), []);
  const warmed = useCallback(() => {
    setPhase('live');
    markReady();
  }, []);

  return (
    <Canvas
      style={{ position: 'fixed', inset: 0, zIndex: 10, pointerEvents: 'none', background: '#000' }}
      dpr={dpr}
      camera={{ position: [0, 0, 7], fov: 35 }}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NoToneMapping;
        gl.setClearColor('#000000', 1);
      }}
    >
      {phase === 'load' ? (
        <Boot onDone={loaded} />
      ) : (
        <Suspense fallback={null}>
          <Scene flavorId={flavorId} />
          {phase === 'warm' && <Warmup onDone={warmed} />}
        </Suspense>
      )}
      {phase === 'live' && (
        <PerformanceMonitor
          flipflops={4}
          onDecline={() => setDpr((d) => Math.max(1, d - 0.25))}
          onIncline={() => setDpr((d) => Math.min(Math.min(window.devicePixelRatio || 1, MAX_DPR), d + 0.25))}
          onFallback={() => setDpr(1)}
        />
      )}
      {phase !== 'load' && <RenderGate />}
    </Canvas>
  );
}
