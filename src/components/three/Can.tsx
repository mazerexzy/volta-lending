'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLAVOR_LIST, type FlavorId } from '@/lib/flavors';
import { display, sans } from '@/lib/fonts';
import { BACK_U, createLabelTexture, drawLabel } from './canTextures';

/** Размеры банки в мировых единицах (пропорции slim 330 мл). */
export const CAN = { r: 0.42, h: 2.3 };
const HH = CAN.h / 2;
const LID_Y = HH + 0.172;

const white = new THREE.Color('#ffffff');

/** Поворот банки, при котором к камере смотрит колонка фактов на обороте */
export const BACK_RY = (0.5 - BACK_U) * Math.PI * 2;

/** Подсветка блока на обороте: центр и полувысота по V, сила 0…1 */
export interface Highlight {
  v: number;
  h: number;
  amt: number;
  /** Цвет свечения текста под прожектором (цвет вкуса) */
  glow?: string;
}

/* ---------- Общие ресурсы (одни на все банки) ---------- */

let shared: ReturnType<typeof buildShared> | null = null;

// Текстуры рисуются на canvas и стоят дорого — каждую кэшируем отдельно,
// чтобы прелоадер мог строить их по одной за кадр.
const labelCache: Partial<Record<FlavorId, ReturnType<typeof createLabelTexture>>> = {};

function getLabel(id: FlavorId) {
  return (labelCache[id] ??= createLabelTexture(
    FLAVOR_LIST.find((f) => f.id === id)!,
    display.style.fontFamily,
    sans.style.fontFamily,
  ));
}

function buildShared() {
  const { r } = CAN;
  const v = (x: number, y: number) => new THREE.Vector2(x, y);

  const body = new THREE.CylinderGeometry(r, r, CAN.h, 128, 1, true, -Math.PI, Math.PI * 2);
  const top = new THREE.LatheGeometry(
    [
      v(r, HH),
      v(r, HH + 0.02),
      v(r * 0.975, HH + 0.07),
      v(r * 0.92, HH + 0.13),
      v(r * 0.87, HH + 0.18),
      v(r * 0.865, HH + 0.205),
      v(r * 0.872, HH + 0.218),
      v(r * 0.855, HH + 0.23),
      v(r * 0.832, HH + 0.218),
      v(r * 0.822, HH + 0.19),
      v(r * 0.81, LID_Y),
    ],
    128,
  );
  const bottom = new THREE.LatheGeometry(
    [
      v(0.001, -HH - 0.05),
      v(r * 0.55, -HH - 0.085),
      v(r * 0.72, -HH - 0.125),
      v(r * 0.8, -HH - 0.135),
      v(r * 0.93, -HH - 0.1),
      v(r * 0.99, -HH - 0.035),
      v(r, -HH),
    ],
    128,
  );
  const lid = new THREE.CircleGeometry(r * 0.81, 96);
  lid.rotateX(-Math.PI / 2);
  lid.translate(0, LID_Y, 0);

  // Ключ: геометрия относительно оси вращения (заклёпки)
  const shape = new THREE.Shape();
  const w = 0.2;
  const ht = 0.24;
  const rr = 0.07;
  shape.moveTo(-w / 2 + rr, -ht / 2);
  shape.lineTo(w / 2 - rr, -ht / 2);
  shape.quadraticCurveTo(w / 2, -ht / 2, w / 2, -ht / 2 + rr);
  shape.lineTo(w / 2, ht / 2 - rr);
  shape.quadraticCurveTo(w / 2, ht / 2, w / 2 - rr, ht / 2);
  shape.lineTo(-w / 2 + rr, ht / 2);
  shape.quadraticCurveTo(-w / 2, ht / 2, -w / 2, ht / 2 - rr);
  shape.lineTo(-w / 2, -ht / 2 + rr);
  shape.quadraticCurveTo(-w / 2, -ht / 2, -w / 2 + rr, -ht / 2);
  const hole = new THREE.Path();
  hole.absellipse(0, 0.045, 0.062, 0.042, 0, Math.PI * 2, true, 0);
  shape.holes.push(hole);
  const tab = new THREE.ExtrudeGeometry(shape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 24,
  });
  // кольцо смотрит назад (-Z), нос — к отверстию (+Z)
  tab.rotateX(-Math.PI / 2);
  tab.translate(0, 0.006, -0.03);

  const rivet = new THREE.CylinderGeometry(0.026, 0.032, 0.02, 24);
  rivet.translate(0, LID_Y + 0.008, 0);

  // линия надреза на крышке
  const score = new THREE.RingGeometry(0.098, 0.106, 48);
  score.scale(1.15, 0.8, 1);
  score.rotateX(-Math.PI / 2);
  score.translate(0, LID_Y + 0.0015, 0.17);

  const labels = {} as Record<FlavorId, ReturnType<typeof createLabelTexture>>;
  for (const f of FLAVOR_LIST) labels[f.id] = getLabel(f.id);

  // Прелоадер дожидается шрифтов заранее; перерисовываем, только если шрифт всё же не успел
  const family = display.style.fontFamily;
  if (!document.fonts.check(`italic 900 100px ${family}`)) {
    document.fonts.load(`italic 900 100px ${family}`).then(() => {
      for (const f of FLAVOR_LIST) {
        drawLabel(labels[f.id].canvas, labels[f.id].rmCanvas, f, family, sans.style.fontFamily);
        labels[f.id].tex.needsUpdate = true;
        labels[f.id].rm.needsUpdate = true;
      }
    });
  }

  const metal = new THREE.MeshStandardMaterial({ color: '#d8dce2', metalness: 1, roughness: 0.24 });
  const lidMat = new THREE.MeshStandardMaterial({ color: '#b9bec6', metalness: 1, roughness: 0.3 });
  const scoreMat = new THREE.MeshStandardMaterial({ color: '#7d828a', metalness: 1, roughness: 0.5 });

  return {
    geo: { body, top, bottom, lid, tab, rivet, score },
    labels,
    mats: { metal, lid: lidMat, score: scoreMat },
  };
}

function getShared() {
  shared ??= buildShared();
  return shared;
}

/**
 * Собрать банку заранее: карта капель и этикетки — по одной на шаг (между шагами
 * прелоадер получает кадр), в конце геометрия. step(i, n) — для прогресса.
 */
export async function prebuildCan(step: (done: number, total: number) => Promise<void>) {
  const total = FLAVOR_LIST.length + 2;
  await step(1, total);
  for (let i = 0; i < FLAVOR_LIST.length; i++) {
    getLabel(FLAVOR_LIST[i].id);
    await step(i + 2, total);
  }
  getShared();
  await step(total, total);
}

/** Все текстуры банки — для заливки на видеокарту. */
export function canTextures() {
  const s = getShared();
  return Object.values(s.labels).flatMap((l) => [l.tex, l.rm]);
}

/**
 * Капли конденсата — общие для всех банок: время (крупные капли стекают) и сила (0 — сухая банка).
 * Время двигает сцена раз за кадр.
 */
export const dropUniforms = { uDropTime: { value: 0 }, uDropAmt: { value: 1 }, uDropLight: { value: 1 } };

/**
 * Капли считаются прямо в шейдере этикетки, в «физических» координатах (вокруг банки × вдоль),
 * поэтому они круглые, а шов этикетки незаметен. Слои: испарина, средние и крупные капли,
 * стекающие капли с мокрой дорожкой. Каждая капля — линза: искажает этикетку под собой,
 * у неё зеркальный блик, тёмный край и светлое пятно внизу (капля собирает свет сверху).
 * Капли мельче пары пикселей плавно гаснут — на мелких банках нет мерцания.
 */
const DROP_GLSL = /* glsl */ `
  #define DROP_C 2.63894
  #define DROP_H 2.3
  uniform float uDropTime;
  uniform float uDropAmt;
  uniform float uDropLight;

  float dHash(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  // кладём каплю в накопитель, если она «сверху» (крупные слои идут позже и перекрывают мелкие)
  void dropPut(vec2 q, float r, float d, float fw, float k, inout vec4 acc, inout vec2 refr) {
    float aa = clamp(fw / r * 1.4, 0.03, 1.0);
    float cov = (1.0 - smoothstep(1.0 - aa, 1.0, d)) * smoothstep(0.8 * fw, 2.0 * fw, r) * k;
    if (cov <= 0.001 || cov < acc.z - 0.001) return;
    acc = vec4(q / r, cov, d);
    // линза: под каплей этикетка увеличена — текстуру берём ближе к центру капли
    refr = -q * 0.42;
  }

  // слой неподвижных капель: cols — столбцов вокруг банки (без шва), ch — высота ячейки,
  // prob — доля ячеек с каплей, rr — радиусы; seed — у каждого слоя свой узор
  void dropLayer(vec2 P, float cols, float ch, float prob, vec2 rr, float seed, float fw, inout vec4 acc, inout vec2 refr) {
    float cw = DROP_C / cols;
    vec2 cell = vec2(cw, ch);
    vec2 g = P / cell;
    vec2 id = floor(g);
    id.x = mod(id.x, cols);
    if (dHash(id + seed * 7.31) > prob) return;
    float r = mix(rr.x, rr.y, pow(dHash(id + seed * 3.17 + 1.3), 2.2));
    r = min(r, min(cw, ch) * 0.42);
    vec2 c = mix(vec2(r * 1.15), cell - r * 1.15, vec2(dHash(id + seed + 5.1), dHash(id + seed + 9.7)));
    vec2 q = fract(g) * cell - c;
    // низ капли полнее — вода тяжёлая
    q.y *= q.y > 0.0 ? 1.12 : 0.9;
    float d = length(q) / r;
    if (d < 1.0) dropPut(q, r, d, fw, 1.0, acc, refr);
  }

  // стекающие капли: сползают рывками, за собой оставляют чистую мокрую дорожку и бусинки
  void dropTrail(vec2 P, float cols, float ch, float seed, float fw, float t, inout vec4 acc, inout vec2 refr, inout float wet) {
    float cw = DROP_C / cols;
    vec2 cell = vec2(cw, ch);
    vec2 g = P / cell;
    vec2 id = floor(g);
    id.x = mod(id.x, cols);
    if (dHash(id + seed * 7.31) > 0.42) return;
    float h1 = dHash(id + seed + 2.7);
    float h2 = dHash(id + seed + 8.9);
    float phase = fract(t * (0.016 + 0.02 * h2) + h1);
    float slide = clamp(phase + 0.02 * sin(phase * 40.0 + h1 * 6.283), 0.0, 1.0);
    float r = 0.03 + 0.016 * h2;
    float life = smoothstep(0.0, 0.08, phase) * (1.0 - smoothstep(0.86, 1.0, phase));
    float yTop = ch - r * 2.0;
    float yc = mix(yTop, r * 1.5, slide);
    vec2 p = fract(g) * cell;
    float x0 = mix(r * 2.0, cw - r * 2.0, dHash(id + seed + 4.4));
    float rr = r * (0.6 + 0.4 * life);
    vec2 q = p - vec2(x0 + sin(yc * 7.0 + h1 * 6.283) * r * 0.35, yc);
    // сверху капля вытянута хвостом, снизу — круглый «нос»
    q.y *= q.y > 0.0 ? 0.75 : 1.0;
    float d = length(q) / rr;
    if (d < 1.0) dropPut(q, rr, d, fw, life, acc, refr);
    float above = p.y - yc;
    if (above <= 0.0 || p.y > yTop + r) return;
    float tx = x0 + sin(p.y * 7.0 + h1 * 6.283) * r * 0.35;
    float age = above / max(yTop - yc, 1e-3);
    float streak = (1.0 - smoothstep(0.55, 1.0, abs(p.x - tx) / (rr * 0.5))) * (1.0 - 0.6 * age) * life;
    wet = max(wet, streak);
    // бусинки, оставшиеся на дорожке
    float bs = 0.055;
    float bi = floor(p.y / bs);
    float bh = dHash(vec2(bi, id.x * 3.1 + id.y + seed));
    if (bh < 0.35) return;
    float by = (bi + 0.5) * bs + (bh - 0.5) * bs * 0.4;
    if (by < yc + rr * 1.3 || by > yTop) return;
    float br = rr * (0.16 + 0.2 * dHash(vec2(bi * 1.7, seed + id.x)));
    vec2 bq = p - vec2(x0 + sin(by * 7.0 + h1 * 6.283) * r * 0.35 + (bh - 0.6) * rr * 0.5, by);
    float bd = length(bq) / br;
    if (bd < 1.0) dropPut(bq, br, bd, fw, life, acc, refr);
  }

  // касательный базис по производным (у цилиндра нет касательных в геометрии)
  mat3 dropFrame(vec3 eyePos, vec3 n, vec2 uv) {
    vec3 q0 = dFdx(eyePos);
    vec3 q1 = dFdy(eyePos);
    vec2 st0 = dFdx(uv);
    vec2 st1 = dFdy(uv);
    vec3 q1perp = cross(q1, n);
    vec3 q0perp = cross(n, q0);
    vec3 T = q1perp * st0.x + q0perp * st1.x;
    vec3 B = q1perp * st0.y + q0perp * st1.y;
    return mat3(normalize(T + 1e-6), normalize(B + 1e-6), n);
  }
`;

/**
 * Этикетка: металлик с печатью, капли конденсата и подсветка блока на обороте
 * (вне активной полосы колонка фактов притушена, внутри — чуть светится).
 * Шейдер общий для всех банок, значения подсветки — у каждой свои.
 */
function labelMaterial(map: THREE.Texture, rm: THREE.Texture) {
  const uniforms = {
    uFocusV: { value: 0.5 },
    uFocusH: { value: 0.07 },
    uFocusAmt: { value: 0 },
    uFocusU: { value: BACK_U },
    uGlow: { value: new THREE.Color('#ffffff') },
  };
  const mat = new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap: rm,
    metalnessMap: rm,
    roughness: 1,
    metalness: 1,
    clearcoat: 0.45,
    clearcoatRoughness: 0.09,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, dropUniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uFocusV;
        uniform float uFocusH;
        uniform float uFocusAmt;
        uniform float uFocusU;
        uniform vec3 uGlow;
        ${DROP_GLSL}`,
      )
      .replace(
        '#include <map_fragment>',
        `// ---- капли ----
        vec2 dropP = vMapUv * vec2(DROP_C, DROP_H);
        float dropFw = max(length(fwidth(dropP)), 1e-4);
        vec4 dropAcc = vec4(0.0, 0.0, 0.0, 1.0);
        vec2 dropRefr = vec2(0.0);
        dropLayer(dropP, 120.0, 0.022, 0.55, vec2(0.0025, 0.0065), 1.0, dropFw, dropAcc, dropRefr);
        dropLayer(dropP + vec2(0.011, 0.013), 120.0, 0.022, 0.45, vec2(0.0025, 0.006), 2.0, dropFw, dropAcc, dropRefr);
        dropLayer(dropP, 44.0, 0.06, 0.55, vec2(0.006, 0.017), 3.0, dropFw, dropAcc, dropRefr);
        dropLayer(dropP + vec2(0.03, 0.031), 44.0, 0.06, 0.4, vec2(0.006, 0.015), 4.0, dropFw, dropAcc, dropRefr);
        dropLayer(dropP, 18.0, 0.15, 0.5, vec2(0.016, 0.042), 5.0, dropFw, dropAcc, dropRefr);
        // стекающая капля собирает неподвижные на своём пути
        vec4 trailAcc = vec4(0.0, 0.0, 0.0, 1.0);
        vec2 trailRefr = vec2(0.0);
        float dropWet = 0.0;
        dropTrail(dropP, 13.0, 0.95, 6.0, dropFw, uDropTime, trailAcc, trailRefr, dropWet);
        dropAcc.z *= 1.0 - smoothstep(0.25, 0.8, dropWet);
        if (trailAcc.z >= dropAcc.z) { dropAcc = trailAcc; dropRefr = trailRefr; }
        dropAcc.z *= uDropAmt;
        dropWet *= uDropAmt;
        float dropMist = uDropAmt * (1.0 - smoothstep(0.2, 0.9, dropWet));
        vec2 dropUV = dropRefr * dropAcc.z / vec2(DROP_C, DROP_H);

        vec4 sampledDiffuseColor = texture2D(map, vMapUv + dropUV);
        diffuseColor *= sampledDiffuseColor;
        // тёмный край капли и светлое пятно внизу внутри — капля собирает свет сверху
        float dropEdge = smoothstep(0.6, 1.0, dropAcc.w) * dropAcc.z;
        diffuseColor.rgb *= 1.0 - 0.42 * dropEdge;
        diffuseColor.rgb *= 1.0 + 0.4 * dropAcc.z * smoothstep(0.1, 0.8, -dropAcc.y) * (1.0 - dropAcc.w);
        // испарина чуть приглушает цвет, мокрая дорожка — темнее и насыщеннее
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * 1.05 + 0.015, 0.07 * dropMist);
        diffuseColor.rgb *= 1.0 - 0.08 * dropWet;

        // мягкое пятно света на активном блоке; краска уходит почти в черноту,
        // а светлая печать (текст, иконки) под пятном светится цветом вкуса — как подсветка сзади
        vec2 fD = vec2((vMapUv.x - uFocusU) / 0.2, (vMapUv.y - uFocusV) / (uFocusH * 1.45));
        float fBand = exp(-dot(fD, fD));
        float fK = uFocusAmt;
        vec3 fBase = diffuseColor.rgb;
        float fText = smoothstep(0.42, 0.82, dot(fBase, vec3(0.299, 0.587, 0.114)));
        diffuseColor.rgb *= mix(1.0, 0.035 + 0.38 * fBand, fK);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          roughnessFactor *= texture2D(roughnessMap, vRoughnessMapUv + dropUV).g;
        #endif
        // испарина матирует, вода на банке — почти зеркальная
        roughnessFactor = min(1.0, roughnessFactor + 0.14 * dropMist);
        roughnessFactor *= 1.0 - 0.45 * dropWet;
        roughnessFactor = mix(roughnessFactor, 0.035, dropAcc.z);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `float metalnessFactor = metalness;
        #ifdef USE_METALNESSMAP
          metalnessFactor *= texture2D(metalnessMap, vMetalnessMapUv + dropUV).b;
        #endif
        metalnessFactor *= 1.0 - 0.18 * dropAcc.z;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (dropAcc.z > 0.001) {
          mat3 dropTBN = dropFrame(-vViewPosition, normal, vMapUv);
          float dropZ = sqrt(max(1.0 - dropAcc.w * dropAcc.w, 0.0)) + 0.22;
          vec3 dropN = normalize(dropTBN * normalize(vec3(dropAcc.xy, dropZ)));
          normal = normalize(mix(normal, dropN, dropAcc.z));
        }`,
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          clearcoatNormal = normalize(mix(clearcoatNormal, normal, dropAcc.z));
        #endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += mix(fBase, uGlow, 0.5) * fText * fBand * fK * 1.5;
        // блик студийного света в каждой капле: софтбокс сверху-слева и контровой справа
        if (dropAcc.z > 0.001) {
          vec3 dropR = reflect(-normalize(vViewPosition), normal);
          float dropG = pow(max(dot(dropR, normalize(vec3(-0.35, 0.75, 0.55))), 0.0), 230.0)
                      + 0.5 * pow(max(dot(dropR, normalize(vec3(0.62, 0.15, 0.77))), 0.0), 420.0);
          totalEmissiveRadiance += vec3(dropG * dropAcc.z * uDropLight * 6.0);
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'volta-label-drops';
  return { mat, uniforms };
}

/** Банка. highlight — подсветка фактов на обороте (у главной банки в главе «Состав»). */
export function Can({ flavorId, highlight, tab }: { flavorId: FlavorId; highlight?: Highlight; tab?: { a: number } }) {
  const tabRef = useRef<THREE.Group>(null!);
  const s = getShared();
  const label = useMemo(
    () => labelMaterial(s.labels[flavorId].tex, s.labels[flavorId].rm),
    // материал создаём один раз, карты меняем ниже
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    label.mat.map = s.labels[flavorId].tex;
    label.mat.roughnessMap = s.labels[flavorId].rm;
    label.mat.metalnessMap = s.labels[flavorId].rm;
  }, [flavorId, label, s]);

  useEffect(() => () => label.mat.dispose(), [label]);

  useFrame(() => {
    tabRef.current.rotation.x = tab ? tab.a : 0;
    const u = label.uniforms;
    if (!highlight) {
      u.uFocusAmt.value = 0;
      return;
    }
    u.uFocusV.value = highlight.v;
    u.uFocusH.value = highlight.h;
    u.uFocusAmt.value = highlight.amt;
    if (highlight.glow) u.uGlow.value.set(highlight.glow).lerp(white, 0.35);
  });

  return (
    <group position-y={-0.04}>
      <mesh geometry={s.geo.body} material={label.mat} />
      <mesh geometry={s.geo.top} material={s.mats.metal} />
      <mesh geometry={s.geo.bottom} material={s.mats.metal} />
      <mesh geometry={s.geo.lid} material={s.mats.lid} />
      <mesh geometry={s.geo.score} material={s.mats.score} />
      <mesh geometry={s.geo.rivet} material={s.mats.metal} />
      <group ref={tabRef} position={[0, LID_Y + 0.004, 0]}>
        <mesh geometry={s.geo.tab} material={s.mats.metal} />
      </group>
    </group>
  );
}
