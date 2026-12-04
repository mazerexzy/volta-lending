'use client';

import { useMemo } from 'react';
import type { FruitKind } from '@/lib/flavors';
import { getModel } from './assets';
import { proceduralFruit } from './procedural';

/** Итоговый размер объекта в сцене (по самой большой стороне). */
export const FRUIT_SIZE: Record<FruitKind, number> = {
  lime: 0.85,
  yuzu: 0.75,
  mint_leaf: 0.5,
  raspberry: 0.4,
  blueberry: 0.3,
  acai: 0.28,
  mango_cube: 0.44,
  passion_fruit: 0.78,
  ice_cube: 0.5,
  guarana: 0.62,
  coffee_bean: 0.34,
};

export const ALL_KINDS = Object.keys(FRUIT_SIZE) as FruitKind[];

/**
 * Фрукт: модель из Tripo, если она есть, иначе процедурный.
 * Клон делит геометрию и материалы с прототипом — на видеокарте они одни на всех.
 * Модели к этому моменту уже загружены прелоадером.
 */
export function FruitMesh({ kind }: { kind: FruitKind }) {
  const obj = useMemo(() => getModel(kind)?.clone(true) ?? proceduralFruit(kind), [kind]);
  return <primitive object={obj} />;
}
