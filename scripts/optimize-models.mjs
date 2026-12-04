// Оптимизация моделей из Tripo для веба.
// Берёт все .glb из ./models, упрощает сетку, сжимает текстуры в WebP,
// жмёт геометрию meshopt и кладёт результат в ./public/models.
// Плюс пишет src/lib/models.generated.json — список готовых моделей с размерами
// (по размерам прелоадер считает честный процент загрузки).
//
// Запуск: npm run optimize-models            (только изменённые)
//         npm run optimize-models -- --force (пересобрать всё)

import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  weld,
  simplify,
  textureCompress,
  meshopt,
  center,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const SRC = 'models';
const OUT = 'public/models';
const MANIFEST = 'src/lib/models.generated.json';

// Крупные объекты (видно близко) — больше полигонов и текстура побольше.
const HERO = new Set(['lime', 'yuzu', 'passion_fruit', 'guarana', 'can']);
// Фрукты на экране максимум ~200 px: больше 12k треугольников глазу уже не видно.
const TARGET_TRIS = { hero: 12000, particle: 4000 };
const FORCE = process.argv.includes('--force');
const TEXTURE_SIZE = { hero: 1024, particle: 512 };

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });

function countTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      tris += idx ? idx.getCount() / 3 : pos.getCount() / 3;
    }
  }
  return Math.round(tris);
}

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;

fs.mkdirSync(OUT, { recursive: true });
const files = fs.existsSync(SRC) ? fs.readdirSync(SRC).filter((f) => f.endsWith('.glb')) : [];
const manifest = [];

for (const file of files) {
  const name = path.basename(file, '.glb');
  const src = path.join(SRC, file);
  const dst = path.join(OUT, file);
  const kind = HERO.has(name) ? 'hero' : 'particle';

  // Пропускаем, если уже оптимизировано и исходник не менялся.
  if (!FORCE && fs.existsSync(dst) && fs.statSync(dst).mtimeMs > fs.statSync(src).mtimeMs) {
    console.log(`= ${name}: без изменений`);
    manifest.push({ name, bytes: fs.statSync(dst).size });
    continue;
  }

  const doc = await io.read(src);
  const before = countTriangles(doc);
  const ratio = Math.min(1, TARGET_TRIS[kind] / before);

  await doc.transform(
    dedup(),
    center({ pivot: 'center' }),
    weld(),
    ...(ratio < 1
      ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02 })]
      : []),
    prune(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [TEXTURE_SIZE[kind], TEXTURE_SIZE[kind]],
      quality: 82,
    }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );

  await io.write(dst, doc);
  const after = countTriangles(doc);
  console.log(
    `✓ ${name}: ${before.toLocaleString()} → ${after.toLocaleString()} треугольников, ` +
      `${kb(fs.statSync(src).size)} → ${kb(fs.statSync(dst).size)}`,
  );
  manifest.push({ name, bytes: fs.statSync(dst).size });
}

// Удаляем из public/models то, чего больше нет в исходниках (переименовали / удалили)
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.glb'))) {
  if (!files.includes(f)) {
    fs.rmSync(path.join(OUT, f));
    console.log(`− ${path.basename(f, '.glb')}: исходника нет, удалено`);
  }
}

manifest.sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
console.log(`\nГотово. Моделей в манифесте: ${manifest.length}`);
