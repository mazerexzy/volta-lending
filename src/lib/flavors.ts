export type FlavorId = 'citrus' | 'berry' | 'mango';

export type FruitKind =
  | 'lime'
  | 'yuzu'
  | 'mint_leaf'
  | 'raspberry'
  | 'blueberry'
  | 'acai'
  | 'mango_cube'
  | 'passion_fruit'
  | 'ice_cube'
  | 'guarana'
  | 'coffee_bean';

export interface Flavor {
  id: FlavorId;
  name: string;
  short: string;
  /** Яркий цвет вкуса: свет, свечение, акценты в интерфейсе */
  main: string;
  /** Краска банки — глубже и темнее, на ней читается серебряный логотип */
  can: string;
  /** Тёмный оттенок для надписей на светлом */
  ink: string;
  /** Что парит вокруг банки в главе про вкус */
  fruits: FruitKind[];
}

export const FLAVORS: Record<FlavorId, Flavor> = {
  citrus: {
    id: 'citrus',
    name: 'Citrus Surge',
    short: 'Citrus',
    main: '#C8F31D',
    can: '#2C5A0E',
    ink: '#0B1A06',
    fruits: ['lime', 'yuzu', 'mint_leaf', 'lime'],
  },
  berry: {
    id: 'berry',
    name: 'Berry Pulse',
    short: 'Berry',
    main: '#FF2E7E',
    can: '#5E0B36',
    ink: '#22040F',
    fruits: ['raspberry', 'blueberry', 'raspberry', 'acai'],
  },
  mango: {
    id: 'mango',
    name: 'Mango Rush',
    short: 'Mango',
    main: '#FF9A1F',
    can: '#A9420B',
    ink: '#2A1000',
    fruits: ['mango_cube', 'passion_fruit', 'mango_cube', 'passion_fruit'],
  },
};

export const FLAVOR_LIST: Flavor[] = [FLAVORS.citrus, FLAVORS.berry, FLAVORS.mango];

export const flavorIndex = (id: FlavorId) => FLAVOR_LIST.findIndex((f) => f.id === id);
/** Вкус по любому целому индексу (карусель бесконечная) */
export const flavorAt = (i: number) => FLAVOR_LIST[((i % FLAVOR_LIST.length) + FLAVOR_LIST.length) % FLAVOR_LIST.length];
