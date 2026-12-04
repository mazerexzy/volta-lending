// Процедурные модели фруктов. Всё строится кодом — без внешних файлов.
// Каждая модель ~1 единица по самой большой стороне, центр в нуле.

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FruitKind } from '@/lib/flavors';

/* ---------- Шум ---------- */

function hash3(x: number, y: number, z: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Value-noise 0…1 */
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const w = fade(z - zi);
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
}

export function fbm(x: number, y: number, z: number, oct = 4) {
  let a = 0.5;
  let f = 1;
  let s = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise3(x * f, y * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ---------- Утилиты геометрии ---------- */

/** Сварить вершины (без UV), чтобы после деформации не было швов. */
function welded(geo: THREE.BufferGeometry) {
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  const g = mergeVertices(geo, 1e-4);
  geo.dispose();
  return g;
}

/** Сдвинуть каждую вершину функцией и раскрасить. */
function sculpt(
  geo: THREE.BufferGeometry,
  move: (p: THREE.Vector3) => void,
  paint?: (p: THREE.Vector3, orig: THREE.Vector3) => THREE.Color,
) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = paint ? new Float32Array(pos.count * 3) : null;
  const p = new THREE.Vector3();
  const o = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    o.fromBufferAttribute(pos, i);
    p.copy(o);
    move(p);
    pos.setXYZ(i, p.x, p.y, p.z);
    if (colors && paint) paint(p, o).toArray(colors, i * 3);
  }
  if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

const C = (hex: string) => new THREE.Color(hex);
const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.min(1, Math.max(0, t)));

/**
 * Имитация светопропускания (сочная мякоть, ягода на просвет): та часть поверхности,
 * что смотрит на камеру, слегка светится собственным цветом, края остаются густыми.
 * Без transmission — тот требует отдельного прохода рендера и на прозрачном холсте темнит.
 */
function translucent(mat: THREE.MeshPhysicalMaterial, strength: number, key: string) {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float tlFacing = abs(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance += diffuseColor.rgb * ${strength.toFixed(3)} * pow(tlFacing, 1.6);`,
    );
  };
  mat.customProgramCacheKey = () => `volta-translucent-${key}`;
  return mat;
}

/**
 * Волокнистая мякоть (манго): волокна рисуются в шейдере по координатам объекта —
 * и цветом, и микрорельефом нормали. Так они чёткие при любой плотности сетки.
 */
function fibrous(mat: THREE.MeshPhysicalMaterial, glow: number, key: string) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vObjPos;
        float fbHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float fbNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(fbHash(i), fbHash(i + vec3(1, 0, 0)), f.x), mix(fbHash(i + vec3(0, 1, 0)), fbHash(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(fbHash(i + vec3(0, 0, 1)), fbHash(i + vec3(1, 0, 1)), f.x), mix(fbHash(i + vec3(0, 1, 1)), fbHash(i + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }
        // неровные волокна: шум, сильно вытянутый вдоль Y, плюс крупные пятна сочности
        float fibers(vec3 p) {
          float fine = fbNoise(vec3(p.x * 70.0, p.y * 5.0, p.z * 70.0));
          float mid = fbNoise(vec3(p.x * 24.0 + 3.0, p.y * 2.5, p.z * 24.0));
          return fine * 0.65 + mid * 0.35;
        }
        vec3 fiberBump(vec3 pos, vec3 n, float h) {
          vec3 sx = dFdx(pos);
          vec3 sy = dFdy(pos);
          vec3 r1 = cross(sy, n);
          vec3 r2 = cross(n, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          return normalize(abs(det) * n - grad);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float fib = fibers(vObjPos);
        normal = fiberBump(-vViewPosition, normal, fib * 0.003);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        diffuseColor.rgb *= 0.86 + 0.24 * fib;
        float fbFacing = abs(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(3)} * pow(fbFacing, 1.6);`,
      );
  };
  mat.customProgramCacheKey = () => `volta-fibrous-${key}`;
  return mat;
}

/* ---------- Малина ---------- */

/*
 * Настоящая малина — не шар из бусин: это «напёрсток» (у плодоножки шире, к кончику уже),
 * костянки плотно прижаты друг к другу и сплюснуты, на каждой торчит светлый волосок,
 * а сверху — пустая ямка, откуда ягоду сняли с цветоложа.
 */
const RB_R = 0.4;
/** Точка на поверхности ягоды по направлению d (d.y: −1 кончик … 1 основание). */
function raspberrySurface(d: THREE.Vector3, out: THREE.Vector3) {
  const w = 0.8 + 0.2 * smooth(-1, 0.55, d.y);
  out.set(d.x * RB_R * w, d.y * RB_R * 1.2, d.z * RB_R * w);
  if (d.y < 0) out.y -= 0.06 * d.y * d.y * RB_R; // кончик чуть вытянут
  return out;
}

function raspberry() {
  seed = 11;
  const g = new THREE.Group();
  const OPEN = 0.72; // выше — ямка от цветоложа

  // сердцевина той же формы: тёмная, заполняет щели между костянками; сверху — ямка
  const dCore = new THREE.Vector3();
  const coreGeo = sculpt(
    welded(new THREE.SphereGeometry(1, 48, 36)),
    (p) => {
      dCore.copy(p).normalize();
      raspberrySurface(dCore, p);
      p.multiplyScalar(0.84 * (1 - 0.6 * smooth(OPEN - 0.12, 1, dCore.y)));
    },
    (_, o) => mix(C('#5a0a1d'), C('#1c0206'), smooth(OPEN - 0.1, 0.95, o.clone().normalize().y)),
  );
  g.add(new THREE.Mesh(coreGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));

  // костянки: равномерно по площади (спираль Фибоначчи), сплюснуты вдоль нормали и чуть
  // перекрывают соседей — тогда ягода читается как одна поверхность, а не горсть бусин
  const N = 104;
  const d = new THREE.Vector3();
  const n = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const drupes: THREE.Matrix4[] = [];
  const cols: THREE.Color[] = [];
  const hairs: THREE.Matrix4[] = [];
  const dark = C('#6e0620');
  const bright = C('#b8133a');
  for (let i = 0; i < N; i++) {
    const y = -1 + ((i + 0.5) / N) * (OPEN + 1);
    const r = Math.sqrt(1 - y * y);
    const th = i * 2.39996 + rnd() * 0.12;
    d.set(Math.cos(th) * r, y, Math.sin(th) * r);
    raspberrySurface(d, pos);
    // нормаль эллипсоида: компоненты делим на масштаб по осям
    const w = 0.8 + 0.2 * smooth(-1, 0.55, y);
    n.set(d.x / w, d.y / 1.2, d.z / w).normalize();
    const size = 0.094 * (0.88 + rnd() * 0.24) * (y < -0.82 ? 0.8 : 1) * (y > OPEN - 0.12 ? 0.86 : 1);
    pos.addScaledVector(n, size * 0.22);
    q.setFromUnitVectors(up, n);
    twist.setFromAxisAngle(up, rnd() * Math.PI * 2);
    q.multiply(twist);
    s.set(size, size * 0.66, size);
    m.compose(pos, q, s);
    drupes.push(m.clone());
    // цвет: густой малиновый; к кончику и у ямки чуть темнее
    const shade = (0.35 + rnd() * 0.65) * (1 - 0.3 * smooth(-0.6, -1, y));
    cols.push(mix(dark, bright, shade));

    // волосок-столбик на макушке костянки — светлый, тонкий, слегка вбок
    if (rnd() < 0.5) {
      const tip = pos.clone().addScaledVector(n, size * 0.6);
      const hn = n
        .clone()
        .add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.9))
        .normalize();
      const hq = new THREE.Quaternion().setFromUnitVectors(up, hn);
      const len = 0.026 + rnd() * 0.026;
      hairs.push(new THREE.Matrix4().compose(tip, hq, new THREE.Vector3(0.0034, len, 0.0034)));
    }
  }

  const drupeMat = translucent(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.5,
      clearcoat: 0.3,
      clearcoatRoughness: 0.32,
      sheen: 0.55,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color('#ff8fa6'),
    }),
    0.62,
    'raspberry',
  );
  const drupe = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 16), drupeMat, drupes.length);
  drupes.forEach((mm, i) => {
    drupe.setMatrixAt(i, mm);
    drupe.setColorAt(i, cols[i]);
  });
  g.add(drupe);

  const hairGeo = new THREE.CylinderGeometry(0.5, 1, 1, 5, 1).translate(0, 0.5, 0);
  const hair = new THREE.InstancedMesh(
    hairGeo,
    new THREE.MeshStandardMaterial({ color: '#f1d6d4', roughness: 0.6, transparent: true, opacity: 0.75 }),
    hairs.length,
  );
  hairs.forEach((mm, i) => hair.setMatrixAt(i, mm));
  g.add(hair);
  return g;
}

/* ---------- Черника / асаи ---------- */

function berry(kind: 'blueberry' | 'acai') {
  const blue = kind === 'blueberry';
  const geo = welded(new THREE.IcosahedronGeometry(0.5, 5));
  // черника: почти чёрно-синяя с пятнистым сизым налётом; асаи — глянцевая тёмно-фиолетовая
  const base = blue ? C('#161a44') : C('#22071d');
  const bloom = blue ? C('#7586c4') : C('#4b1545');
  const crater = blue ? C('#0a0b20') : C('#0d020b');
  sculpt(
    geo,
    (p) => {
      const d = p.clone().normalize();
      // гладкая ягода — лишь лёгкая неровность, без «комков»
      let r = 0.5 * (1 + (fbm(d.x * 2.2, d.y * 2.2, d.z * 2.2) - 0.5) * 0.03);
      // впадинка сверху
      r -= (blue ? 0.075 : 0.035) * smooth(0.9, 0.985, d.y);
      // пятилепестковая «корона» вокруг впадинки (у черники)
      if (blue) {
        const phi = Math.atan2(d.z, d.x);
        const ring = smooth(0.83, 0.89, d.y) * (1 - smooth(0.925, 0.965, d.y));
        const lobes = Math.pow(Math.max(0, Math.cos(phi * 5)), 2.5);
        r += ring * (0.012 + lobes * 0.04);
      }
      p.copy(d.multiplyScalar(r));
      p.y *= blue ? 0.8 : 0.93;
    },
    (p) => {
      const d = p.clone().normalize();
      const n = fbm(d.x * 7 + 3, d.y * 7, d.z * 7);
      // налёт пятнами, сверху гуще
      const patches = smooth(0.3, 0.72, n) * (0.8 + 0.2 * d.y);
      let c = mix(base, bloom, blue ? 0.14 + patches * 0.42 : patches * 0.22);
      c = mix(c, crater, smooth(0.9, 0.975, d.y));
      return c;
    },
  );
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: blue ? 0.68 : 0.18,
    clearcoat: blue ? 0 : 1,
    clearcoatRoughness: 0.06,
    sheen: blue ? 0.75 : 0.25,
    sheenColor: new THREE.Color(blue ? '#b3c1f2' : '#a66aa6'),
    sheenRoughness: 0.45,
  });
  return new THREE.Mesh(geo, blue ? mat : translucent(mat, 0.25, 'acai'));
}

/* ---------- Кубик манго ---------- */

function mangoCube() {
  // кубик, нарезанный ножом: чуть неровный и скошенный, грани мягкие, волокна вдоль одной оси
  const geo = welded(new RoundedBoxGeometry(0.86, 0.78, 0.82, 44, 0.11));
  const deep = C('#ff7a00');
  const light = C('#ffb11f');
  const pale = C('#ffd05a');
  sculpt(
    geo,
    (p) => {
      const n = fbm(p.x * 2.2 + 1, p.y * 2.2, p.z * 2.2) - 0.5;
      // волокна — вытянутый вдоль Y шум, заметный на гранях
      const fib = noise3(p.x * 16, p.y * 2, p.z * 16) - 0.5;
      const d = p.clone().normalize();
      p.x += p.y * 0.07; // лёгкий перекос, как от ножа
      p.addScaledVector(d, n * 0.16 + fib * 0.025);
    },
    (p) => {
      const fib = noise3(p.x * 16, p.y * 2, p.z * 16);
      const n = fbm(p.x * 2, p.y * 2, p.z * 2);
      // к рёбрам мякоть светлее (там тоньше и просвечивает)
      const edge = smooth(0.32, 0.46, Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)));
      return mix(mix(deep, light, fib * 0.55 + n * 0.35), pale, edge * 0.3);
    },
  );
  return new THREE.Mesh(
    geo,
    fibrous(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.32,
        clearcoat: 0.75,
        clearcoatRoughness: 0.16,
        sheen: 0.35,
        sheenColor: new THREE.Color('#ffe9a8'),
      }),
      0.42,
      'mango',
    ),
  );
}

/* ---------- Маракуйя в разрезе ---------- */

function passionFruit() {
  seed = 23;
  const g = new THREE.Group();

  // морщинистая кожура — нижняя полусфера
  const shellGeo = welded(new THREE.SphereGeometry(0.5, 72, 36, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));
  const purple = C('#3f0f33');
  const speck = C('#8b4f7d');
  sculpt(
    shellGeo,
    (p) => {
      const d = p.clone().normalize();
      const w = fbm(d.x * 5, d.y * 5, d.z * 5, 5);
      const r = 0.5 * (1 + (w - 0.5) * 0.12 * smooth(-0.05, -0.3, d.y));
      p.copy(d.multiplyScalar(r));
    },
    (p) => {
      const d = p.clone().normalize();
      const s = noise3(d.x * 30, d.y * 30, d.z * 30);
      return mix(purple, speck, s > 0.82 ? 0.9 : fbm(d.x * 4, d.y * 4, d.z * 4) * 0.35);
    },
  );
  g.add(
    new THREE.Mesh(
      shellGeo,
      new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide }),
    ),
  );

  // белая мякоть по краю среза
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.5, 72),
    new THREE.MeshPhysicalMaterial({ color: '#f4e7c9', roughness: 0.7 }),
  );
  rim.rotation.x = -Math.PI / 2;
  g.add(rim);

  // вогнутая мякоть
  const pulpGeo = new THREE.CircleGeometry(0.425, 64, 0, Math.PI * 2);
  pulpGeo.rotateX(-Math.PI / 2);
  const pp = pulpGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i);
    const z = pp.getZ(i);
    const r = Math.hypot(x, z) / 0.425;
    pp.setY(i, -0.07 * (1 - r * r) - 0.005 + (noise3(x * 12, 0, z * 12) - 0.5) * 0.02);
  }
  pulpGeo.computeVertexNormals();
  g.add(
    new THREE.Mesh(
      pulpGeo,
      new THREE.MeshPhysicalMaterial({ color: '#f59a12', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
    ),
  );

  // семечки в желе
  const N = 46;
  const seeds = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshPhysicalMaterial({ color: '#120a06', roughness: 0.25, clearcoat: 1 }),
    N,
  );
  const gel = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 16, 10),
    new THREE.MeshPhysicalMaterial({
      color: '#ffcf3d',
      roughness: 0.05,
      clearcoat: 1,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
    N,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 0.36;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = -0.07 * (1 - (r / 0.425) ** 2) + 0.03;
    q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(0.035, 0.022, 0.045));
    seeds.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, y + 0.005, z), q, new THREE.Vector3(0.065, 0.05, 0.07));
    gel.setMatrixAt(i, m);
  }
  g.add(seeds, gel);
  g.position.y = 0.2; // центрируем по высоте
  const wrap = new THREE.Group();
  wrap.add(g);
  return wrap;
}

/* ---------- Лист мяты ---------- */

function mintLeaf() {
  const SX = 24;
  const SY = 48;
  const geo = new THREE.PlaneGeometry(1, 1, SX, SY);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const dark = C('#1f7a35');
  const mid = C('#34a84a');
  const light = C('#6fd27a');
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) * 2; // -1 … 1 поперёк
    const v = pos.getY(i) + 0.5; // 0 … 1 вдоль
    // форма листа + зубчики по краю
    const width = 0.36 * Math.sin(Math.PI * Math.pow(v, 0.75)) * (1 + 0.07 * (1 - Math.abs(((v * 16) % 1) * 2 - 1)));
    const x = u * width;
    // боковые прожилки — «ёлочкой» от центральной
    const vp = (v - Math.abs(u) * 0.35) * 7;
    const vein = Math.exp(-Math.pow(vp - Math.floor(vp) - 0.5, 2) * 40) * Math.abs(u);
    const mid_ = Math.exp(-(u * u) * 90);
    const z = 0.14 * u * u - 0.12 * v * v - 0.012 * mid_ - 0.006 * vein + 0.02 * Math.sin(v * 9 + u * 4) * Math.abs(u);
    pos.setXYZ(i, x, v - 0.5, z);
    const c = mix(mix(mid, light, Math.abs(u) * 0.6 + v * 0.2), dark, mid_ * 0.8 + vein * 0.5);
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.42,
        side: THREE.DoubleSide,
        sheen: 0.7,
        sheenColor: new THREE.Color('#c6ffcf'),
        clearcoat: 0.4,
      }),
    ),
  );
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.018, 0.16, 8),
    new THREE.MeshPhysicalMaterial({ color: '#2a8a3e', roughness: 0.5 }),
  );
  stem.position.y = -0.56;
  g.add(stem);
  return g;
}

/* ---------- Лёд ---------- */

let ice: THREE.MeshPhysicalMaterial | null = null;
export function iceMaterial() {
  if (ice) return ice;
  ice = new THREE.MeshPhysicalMaterial({
    color: '#eef8ff',
    roughness: 0.03,
    metalness: 0,
    transparent: true,
    clearcoat: 1,
    clearcoatRoughness: 0.01,
    ior: 1.31,
    envMapIntensity: 2.6,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Прозрачность по Френелю: лицом к камере лёд почти прозрачный, к рёбрам плотнее
  // и светится холодным — выглядит как чистый лёд, а не мутный пластик.
  ice.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float iceF = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      diffuseColor.a = mix(0.04, 0.85, pow(iceF, 1.3));
      totalEmissiveRadiance += vec3(0.62, 0.86, 1.0) * pow(iceF, 2.5) * 0.65;`,
    );
  };
  ice.customProgramCacheKey = () => 'volta-ice';
  return ice;
}

function iceCube() {
  seed = 5;
  const g = new THREE.Group();
  // грани ровнее, рёбра острее — кубик только из морозилки, чуть подтаявший
  const geo = welded(new RoundedBoxGeometry(0.86, 0.86, 0.86, 8, 0.1));
  sculpt(geo, (p) => {
    const n = fbm(p.x * 2.5 + 7, p.y * 2.5, p.z * 2.5) - 0.5;
    p.addScaledVector(p.clone().normalize(), n * 0.045);
  });
  const shell = new THREE.Mesh(geo, iceMaterial());
  shell.renderOrder = 2;

  // пузырьки воздуха, вмёрзшие ближе к центру
  const N = 22;
  const bubbles = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.1, transparent: true, opacity: 0.6, depthWrite: false }),
    N,
  );
  const m = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const s = 0.008 + rnd() * 0.02;
    m.makeScale(s, s, s).setPosition((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5);
    bubbles.setMatrixAt(i, m);
  }
  bubbles.renderOrder = 1;
  g.add(bubbles, shell);
  return g;
}

/* ---------- Кофейное зерно ---------- */

function coffeeBean() {
  // овальное зерно: выпуклая спинка, плоская сторона сверху и S-образная бороздка по ней
  const geo = welded(new THREE.SphereGeometry(0.5, 72, 54));
  const brown = C('#3a1c0b');
  const light = C('#6a3b1c');
  const groove = C('#0d0502');
  const grooveAt = (x: number, z: number, y: number) => {
    const off = x - 0.03 * Math.sin(z * 8);
    return Math.exp(-(off * off) / 0.0011) * smooth(-0.02, 0.05, y);
  };
  sculpt(
    geo,
    (p) => {
      p.x *= 0.6;
      p.y *= 0.46;
      p.z *= 0.84;
      // плоская сторона: всё выше 0.05 прижимаем
      if (p.y > 0.05) p.y = 0.05 + (p.y - 0.05) * 0.18;
      p.y -= grooveAt(p.x, p.z, p.y) * 0.075;
    },
    (p) => {
      const n = fbm(p.x * 7, p.y * 7, p.z * 7);
      // плоская сторона обжарена светлее, спинка темнее
      const top = smooth(-0.05, 0.06, p.y);
      return mix(mix(brown, light, n * 0.55 + top * 0.35), groove, grooveAt(p.x, p.z, p.y + 0.06));
    },
  );
  return new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.22 }),
  );
}

/* ---------- Запасные варианты для тех, что пришли из Tripo ---------- */

function citrusSlice(rind: string, flesh: string) {
  const g = new THREE.Group();
  const side = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 0.12, 64, 1, true),
    new THREE.MeshPhysicalMaterial({ color: rind, roughness: 0.45, side: THREE.DoubleSide }),
  );
  const faceGeo = new THREE.CircleGeometry(0.48, 64);
  const pos = faceGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const a = C(flesh);
  const b = C('#fffbe0');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const ang = Math.atan2(y, x);
    const r = Math.hypot(x, y) / 0.48;
    const seg = Math.abs(Math.cos(ang * 5)); // 10 долек
    const sep = Math.pow(seg, 40) * smooth(0.1, 0.3, r);
    mix(a, b, Math.max(sep, smooth(0.86, 0.95, r), 1 - smooth(0.05, 0.12, r)) * 0.9).toArray(colors, i * 3);
  }
  faceGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 1, transmission: 0 });
  const top = new THREE.Mesh(faceGeo, mat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.06;
  const bottom = top.clone();
  bottom.rotation.x = Math.PI / 2;
  bottom.position.y = -0.06;
  g.add(side, top, bottom);
  g.rotation.x = Math.PI / 2;
  const wrap = new THREE.Group();
  wrap.add(g);
  return wrap;
}

function guaranaFallback() {
  const g = new THREE.Group();
  const husk = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 32, 24),
    new THREE.MeshPhysicalMaterial({ color: '#c4232c', roughness: 0.35, clearcoat: 0.8 }),
  );
  const flesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: 0.6 }));
  flesh.position.z = 0.3;
  flesh.scale.z = 0.6;
  const seedM = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#111', roughness: 0.1, clearcoat: 1 }));
  seedM.position.z = 0.44;
  g.add(husk, flesh, seedM);
  return g;
}

/* ---------- Кэш и нормализация ---------- */

function normalize(obj: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const k = 1 / Math.max(size.x, size.y, size.z);
  const wrap = new THREE.Group();
  obj.position.sub(center);
  wrap.add(obj);
  wrap.scale.setScalar(k);
  return wrap;
}

const BUILDERS: Record<FruitKind, () => THREE.Object3D> = {
  raspberry,
  blueberry: () => berry('blueberry'),
  acai: () => berry('acai'),
  mango_cube: mangoCube,
  passion_fruit: passionFruit,
  mint_leaf: mintLeaf,
  ice_cube: iceCube,
  coffee_bean: coffeeBean,
  lime: () => citrusSlice('#4d8a16', '#c9ef4f'),
  yuzu: () => citrusSlice('#e8b81f', '#ffe27a'),
  guarana: guaranaFallback,
};

const cache = new Map<FruitKind, THREE.Object3D>();

/** Готовая процедурная модель (прототип кэшируется, отдаётся копия). */
/** Построить прототип заранее (в прелоадере), чтобы смена вкуса не тормозила. */
export function prebuildFruit(kind: FruitKind) {
  if (!cache.has(kind)) cache.set(kind, normalize(BUILDERS[kind]()));
}

export function proceduralFruit(kind: FruitKind) {
  let proto = cache.get(kind);
  if (!proto) {
    proto = normalize(BUILDERS[kind]());
    cache.set(kind, proto);
  }
  return proto.clone(true);
}
