// Загрузка GLB-моделей со счётчиком байт.
// Модели качаем сами (а не через useGLTF), чтобы прелоадер показывал реальный процент,
// и к моменту, когда сцена монтируется, всё уже лежит в памяти — без Suspense и подгрузок.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { asset } from '@/lib/asset';
import manifest from '@/lib/models.generated.json';
import { iceMaterial } from './procedural';

const LIST = manifest as { name: string; bytes: number }[];
export const MODELS = LIST.map((m) => m.name);

/** Нормализованные прототипы: центр в нуле, самая большая сторона = 1. */
const protos = new Map<string, THREE.Object3D>();

export function getModel(name: string) {
  return protos.get(name);
}

function normalize(name: string, scene: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  scene.position.sub(center);
  const wrap = new THREE.Group();
  wrap.add(scene);
  wrap.scale.setScalar(1 / Math.max(size.x, size.y, size.z));
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = name === 'ice_cube' ? iceMaterial() : fruitMaterial(mesh.material as THREE.MeshStandardMaterial);
  });
  return wrap;
}

/**
 * Tripo отдаёт metallic = 1 с картой металличности — фрукт частично становится «металлом»
 * и выглядит тусклым, как глина. Фрукт — не металл: металличность убираем, шероховатость
 * берём из карты, сверху тонкий лак — свежий срез и кожура блестят.
 */
function fruitMaterial(src: THREE.MeshStandardMaterial) {
  const m = new THREE.MeshPhysicalMaterial({
    map: src.map,
    normalMap: src.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: src.roughnessMap,
    roughness: 0.8,
    metalness: 0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    sheen: 0.25,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#fff6d8'),
    side: src.side,
  });
  m.name = src.name;
  src.dispose();
  return m;
}

async function fetchBytes(url: string, onBytes: (n: number) => void) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onBytes(buf.byteLength);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onBytes(got);
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out.buffer;
}

let pending: Promise<void> | null = null;

/** Скачать и разобрать все модели. onProgress — доля скачанных байт 0…1. */
export function loadModels(onProgress: (p: number) => void) {
  pending ??= (async () => {
    const total = LIST.reduce((s, m) => s + m.bytes, 0) || 1;
    const got: Record<string, number> = {};
    const report = () => onProgress(Object.values(got).reduce((a, b) => a + b, 0) / total);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(
      LIST.map(async (m) => {
        const buf = await fetchBytes(asset(`/models/${m.name}.glb`), (n) => {
          got[m.name] = Math.min(n, m.bytes);
          report();
        });
        const gltf = await loader.parseAsync(buf, asset('/models/'));
        protos.set(m.name, normalize(m.name, gltf.scene));
      }),
    );
    onProgress(1);
  })();
  return pending;
}

/** Все текстуры моделей — чтобы залить их на видеокарту заранее. */
export function modelTextures() {
  const out = new Set<THREE.Texture>();
  for (const p of protos.values()) {
    p.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
      if (!mat) return;
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'clearcoatNormalMap'] as const) {
        if (mat[key]) out.add(mat[key]!);
      }
    });
  }
  return [...out];
}
