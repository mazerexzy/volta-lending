import * as THREE from 'three';
import type { Flavor } from '@/lib/flavors';

/*
 * Этикетка банки: развёртка цилиндра. Середина по X — «лицо» банки, края — шов сзади.
 * Рисуем дважды по одной разметке: цвет (map) и карту материала (G — шероховатость,
 * B — металличность). Так логотип выходит зеркальным серебром, а краска — металлик-эмалью.
 */

export const LABEL_W = 2048;
export const LABEL_H = 1024;
const W = LABEL_W;
const H = LABEL_H;

/**
 * Пиксель развёртки на банке не квадратный: окружность 2π·0.42 на 2048 px, высота 2.3 на 1024 px.
 * Чтобы буквы на банке были нормальных пропорций, рисуем с растяжением по X.
 */
const SX = (2.3 / H) / ((2 * Math.PI * 0.42) / W); // ≈ 1.74

/** Колонка фактов на обороте: центр по развёртке и полуширина (в долях U) */
export const BACK_U = 0.17;
const BACK_X0 = 70; // px
const BACK_VW = (580 / SX) | 0; // ширина колонки в «настоящих» пикселях (до растяжения)

/** Четыре блока фактов: верх каждого (px сверху) и высота */
const BLOCK_TOP = 300;
const BLOCK_STEP = 168;
const BLOCK_H = 150;
/** Центры блоков в координатах текстуры V (0 — низ, 1 — верх) и полувысота блока */
export const BACK_V = [0, 1, 2, 3].map((i) => 1 - (BLOCK_TOP + i * BLOCK_STEP + BLOCK_H / 2) / H);
export const BACK_HALF = BLOCK_H / 2 / H;

/** Тексты на обороте. Упаковка у бренда английская — на банке всегда английский. */
const BACK = [
  { icon: 'sugar', title: 'ZERO SUGAR', not: '27 G OF SUGAR', text: 'Stevia and fruit. 1 g of sugar, all from the juice.' },
  { icon: 'drop', title: 'REAL JUICE', not: 'FLAVORINGS', text: '5% juice in every can. No “nature-identical” anything.' },
  { icon: 'bean', title: 'GUARANA', not: 'SYNTHETIC CAFFEINE', text: '160 mg per can, released slower than coffee.' },
  { icon: 'leaf', title: 'CALM FOCUS', not: 'JITTERS', text: '50 mg L-theanine from green tea.' },
] as const;

type Role = 'paint' | 'logo' | 'white' | 'soft' | 'accent';
type Palette = Record<Role, string>;

/** Для карты материала: G = шероховатость, B = металличность */
const pbr = (rough: number, metal: number) => `rgb(0, ${Math.round(rough * 255)}, ${Math.round(metal * 255)})`;
const PBR: Palette = {
  paint: pbr(0.32, 0.42), // металлик-эмаль
  logo: pbr(0.3, 1), // сатиновое серебро
  white: pbr(0.5, 0.08), // белая печать
  soft: pbr(0.45, 0.25),
  accent: pbr(0.42, 0.3),
};

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function icon(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = s * 0.09;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (kind === 'sugar') {
    // кубик сахара
    const a = s * 0.42;
    const h = s * 0.24;
    ctx.moveTo(0, -h - a * 0.5);
    ctx.lineTo(a, -h);
    ctx.lineTo(a, h);
    ctx.lineTo(0, h + a * 0.5);
    ctx.lineTo(-a, h);
    ctx.lineTo(-a, -h);
    ctx.closePath();
    ctx.moveTo(-a, -h);
    ctx.lineTo(0, -h + a * 0.5);
    ctx.lineTo(a, -h);
    ctx.moveTo(0, -h + a * 0.5);
    ctx.lineTo(0, h + a * 0.5);
  } else if (kind === 'drop') {
    ctx.moveTo(0, -s * 0.48);
    ctx.bezierCurveTo(s * 0.18, -s * 0.2, s * 0.38, 0, s * 0.38, s * 0.16);
    ctx.arc(0, s * 0.16, s * 0.38, 0, Math.PI);
    ctx.bezierCurveTo(-s * 0.38, 0, -s * 0.18, -s * 0.2, 0, -s * 0.48);
  } else if (kind === 'bean') {
    // ягода гуараны: «глаз» в раскрытой кожуре
    ctx.ellipse(0, 0, s * 0.44, s * 0.36, 0, 0, Math.PI * 2);
    ctx.moveTo(s * 0.2, 0);
    ctx.arc(0, 0, s * 0.2, 0, Math.PI * 2);
    ctx.moveTo(s * 0.07, 0);
    ctx.arc(0, 0, s * 0.07, 0, Math.PI * 2);
  } else {
    // лист
    ctx.moveTo(-s * 0.42, s * 0.42);
    ctx.bezierCurveTo(-s * 0.5, -s * 0.2, s * 0.05, -s * 0.5, s * 0.46, -s * 0.46);
    ctx.bezierCurveTo(s * 0.48, s * 0.06, s * 0.1, s * 0.5, -s * 0.42, s * 0.42);
    ctx.moveTo(-s * 0.42, s * 0.42);
    ctx.lineTo(s * 0.2, -s * 0.2);
  }
  ctx.stroke();
  ctx.restore();
}

function setSpacing(ctx: CanvasRenderingContext2D, px: number) {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`;
}

/** Вертикальная надпись (читается снизу вверх) с поправкой на растяжение развёртки. */
function vText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, color: string, spacing = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(SX, 1);
  ctx.rotate(-Math.PI / 2);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setSpacing(ctx, spacing);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function paint(ctx: CanvasRenderingContext2D, flavor: Flavor, pal: Palette, display: string, sans: string, albedo: boolean) {
  const cx = W / 2;
  ctx.fillStyle = pal.paint;
  ctx.fillRect(0, 0, W, H);

  if (albedo) {
    // лёгкая неравномерность краски: к плечикам банки чуть темнее
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0.28)');
    g.addColorStop(0.12, 'rgba(0,0,0,0)');
    g.addColorStop(0.88, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // тонкие кольца цвета вкуса у плечиков
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, 34, W, 7);
  ctx.fillRect(0, H - 41, W, 7);

  // ---------- лицо: огромный серебряный логотип вдоль банки
  ctx.save();
  ctx.font = `italic 900 100px ${display}`;
  const base = ctx.measureText('VOLTA').width;
  ctx.restore();
  const size = (100 * H * 0.86) / base;
  vText(ctx, 'VOLTA', cx - 30, H / 2 + 6, `italic 900 ${size}px ${display}`, pal.logo, -size * 0.02);

  // название вкуса цветом и мелкая строка с другой стороны логотипа
  vText(ctx, flavor.name.toUpperCase(), cx + 228, H / 2, `italic 900 54px ${display}`, pal.accent, 2);
  vText(ctx, '330 ML  ·  ZERO SUGAR  ·  NATURAL ENERGY', cx - 262, H / 2, `600 24px ${sans}`, pal.soft, 5);

  // ---------- оборот: колонка фактов
  ctx.save();
  ctx.translate(BACK_X0, 0);
  ctx.scale(SX, 1);
  const vw = BACK_VW;

  ctx.fillStyle = pal.white;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 900 64px ${display}`;
  setSpacing(ctx, -1);
  ctx.fillText('GOOD', 0, 150);
  ctx.fillText('ENERGY.', 0, 212);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, 238, 46, 5);

  BACK.forEach((b, i) => {
    const top = BLOCK_TOP + i * BLOCK_STEP;
    ctx.strokeStyle = pal.accent;
    icon(ctx, b.icon, 20, top + 26, 40);

    ctx.fillStyle = pal.white;
    ctx.font = `italic 900 32px ${display}`;
    setSpacing(ctx, 0);
    ctx.fillText(b.title, 56, top + 36);

    // зачёркнутое «как у других»
    ctx.font = `600 19px ${sans}`;
    setSpacing(ctx, 1.5);
    ctx.fillStyle = pal.soft;
    ctx.fillText(b.not, 56, top + 66);
    const nw = ctx.measureText(b.not).width;
    ctx.fillRect(54, top + 59, nw + 4, 2.5);

    ctx.font = `500 19px ${sans}`;
    setSpacing(ctx, 0);
    ctx.fillStyle = pal.white;
    wrap(ctx, b.text, vw - 84).forEach((line, k) => ctx.fillText(line, 56, top + 96 + k * 25));
  });
  ctx.restore();

  // ---------- второй бок: штрихкод и мелкий текст
  ctx.save();
  ctx.translate(1720, 0);
  ctx.scale(SX, 1);
  ctx.fillStyle = pal.white;
  ctx.fillRect(0, 700, 150, 120);
  ctx.fillStyle = pal.paint;
  for (let i = 0; i < 40; i++) {
    const w = (i * 7919) % 3 === 0 ? 4 : 2;
    ctx.fillRect(10 + i * 3.3, 712, w, 84);
  }
  ctx.fillStyle = pal.soft;
  ctx.font = `500 15px ${sans}`;
  ['ENERGY DRINK. 330 ML.', 'STORE COOL. BEST ICE-COLD.', 'NOT FOR CHILDREN.'].forEach((l, k) => ctx.fillText(l, 0, 860 + k * 22));
  ctx.restore();
}

/** Рисует развёртку этикетки: цвет и карту материала. */
export function drawLabel(albedo: HTMLCanvasElement, rm: HTMLCanvasElement, flavor: Flavor, display: string, sans: string) {
  const colors: Palette = {
    paint: flavor.can,
    logo: '#dfe3e8',
    white: '#f4f4f2',
    soft: 'rgba(244,244,242,0.62)',
    accent: flavor.main,
  };
  paint(albedo.getContext('2d')!, flavor, colors, display, sans, true);
  const c = rm.getContext('2d')!;
  c.save();
  // карта материала в половинном разрешении — мелкие детали ей не нужны
  c.scale(rm.width / W, rm.height / H);
  paint(c, flavor, PBR, display, sans, false);
  c.restore();
}

export function createLabelTexture(flavor: Flavor, display: string, sans: string) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const rmCanvas = document.createElement('canvas');
  rmCanvas.width = W / 2;
  rmCanvas.height = H / 2;
  drawLabel(canvas, rmCanvas, flavor, display, sans);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const rm = new THREE.CanvasTexture(rmCanvas);
  rm.anisotropy = 8;
  return { tex, rm, canvas, rmCanvas };
}
