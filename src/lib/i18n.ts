// Тексты сайта на двух языках. Английский — основной (его отдаёт сервер),
// русский включается переключателем в шапке и запоминается в localStorage.

import type { FlavorId } from './flavors';
import type { Stage } from './loading';

export type Lang = 'en' | 'ru';
export const LANGS: Lang[] = ['en', 'ru'];
export const DEFAULT_LANG: Lang = 'en';

export type FeatureIcon = 'sugar' | 'drop' | 'bean' | 'leaf';

export interface Dict {
  header: { sound: string; on: string; off: string; menu: string; close: string; order: string; langLabel: string };
  menu: { id: string; label: string }[];
  preloader: { stages: Record<Stage, string> };

  hero: { scroll: string; prev: string; next: string; pick: string };
  flavors: Record<FlavorId, { title: [string, string]; text: string; notes: string }>;
  focus: { label: string };
  features: { icon: FeatureIcon; not: string; title: [string, string]; text: string }[];
  statement: [string, string];
  lineup: string;

  faq: { title: [string, string]; items: { q: string; a: string }[] };
  join: { title: [string, string]; text: string; button: string; toast: string };
  footer: { links: string[]; copy: string; note: string };
}

const en: Dict = {
  header: { sound: 'Sound', on: 'On', off: 'Off', menu: 'Menu', close: 'Close', order: 'Order', langLabel: 'Language' },
  menu: [
    { id: 'hero', label: 'Flavors' },
    { id: 'focus', label: 'The drink' },
    { id: 'features', label: 'Inside' },
    { id: 'lineup', label: 'Lineup' },
    { id: 'faq', label: 'FAQ' },
    { id: 'join', label: 'Order' },
  ],
  preloader: {
    stages: {
      boot: 'Opening the fridge',
      fonts: 'Printing labels',
      models: 'Slicing fruit',
      fruits: 'Picking berries',
      gpu: 'Chilling the cans',
      done: 'Ready',
    },
  },

  hero: { scroll: 'Scroll to discover', prev: 'Previous flavor', next: 'Next flavor', pick: 'Pick a flavor' },
  flavors: {
    citrus: {
      title: ['Citrus', 'Surge'],
      notes: 'Lime · yuzu · mint',
      text: 'Lime, Japanese yuzu and a little mint. Sour, with a slightly bitter zest. The can is empty before you finish reading the label.',
    },
    berry: {
      title: ['Berry', 'Pulse'],
      notes: 'Raspberry · blueberry · açaí',
      text: 'Raspberry, blueberry and açaí. Sweet enough to stay fun to the last sip, never cloying. A bit like your grandma’s berry juice, except this one wakes you up.',
    },
    mango: {
      title: ['Mango', 'Rush'],
      notes: 'Mango · passion fruit',
      text: 'Ripe mango and tart passion fruit. Crack one open in November and for a couple of minutes you forget about the slush outside.',
    },
  },
  focus: { label: 'Flavor' },
  features: [
    {
      icon: 'sugar',
      not: '27 g of sugar',
      title: ['Zero', 'sugar'],
      text: 'Stevia and the fruit itself do the sweetening. A can holds 1 g of sugar, and all of it comes from the juice.',
    },
    {
      icon: 'drop',
      not: 'Flavorings',
      title: ['Real', 'juice'],
      text: 'Every can is 5% juice. Lime and yuzu, raspberry and blueberry, mango and passion fruit. You taste the difference on the first sip.',
    },
    {
      icon: 'bean',
      not: 'Synthetic caffeine',
      title: ['Caffeine from', 'guarana'],
      text: '160 mg per can, about two espressos. Guarana releases it slower than coffee, so the energy lasts longer and fades gently.',
    },
    {
      icon: 'leaf',
      not: 'Jitters',
      title: ['Calm', 'focus'],
      text: '50 mg of L-theanine from green tea. It keeps the buzz focused instead of shaky.',
    },
  ],
  statement: ['Zero sugar.', 'Full charge.'],
  lineup: 'Three flavors. One charge.',

  faq: {
    title: ['Frequently asked', 'questions'],
    items: [
      {
        q: 'How is VOLTA different from other energy drinks?',
        a: 'No sugar, caffeine from guarana instead of synthetic, real juice instead of flavorings. And no crash an hour later.',
      },
      { q: 'Is it carbonated?', a: 'Lightly. Fewer bubbles than soda, so you can drink it quickly before a workout.' },
      { q: 'How much caffeine is in a can?', a: '160 mg per 330 ml, about two espressos. We don’t recommend more than two cans a day.' },
      { q: 'How much sugar and how many calories?', a: '1 g of sugar, all of it from the juice, and 8 kcal per can.' },
      { q: 'Is there taurine?', a: 'No. Guarana, green tea and B vitamins do the job.' },
      { q: 'Who shouldn’t drink it?', a: 'Children, pregnant or breastfeeding women, and anyone sensitive to caffeine.' },
      { q: 'How should I store it?', a: 'Somewhere dry, out of direct sun. It tastes best ice-cold.' },
      {
        q: 'Where can I buy it?',
        a: 'Nowhere, sadly: VOLTA is a demo brand made for a studio portfolio. The Telegram shop below is the part we build for real clients.',
      },
    ],
  },
  join: {
    title: ['Order in', 'Telegram'],
    text: 'The shop opens right inside the chat. Pick a flavor, tap Pay, and the courier messages you in the same chat.',
    button: 'Open the mini app',
    toast: 'Demo project: in a real one, the mini app opens here',
  },
  footer: {
    links: ['Telegram', 'Instagram', 'Privacy', 'Terms'],
    copy: '© 2026 VOLTA · demo by alien',
    note: 'VOLTA is a fictional brand',
  },
};

const ru: Dict = {
  header: { sound: 'Звук', on: 'Вкл', off: 'Выкл', menu: 'Меню', close: 'Закрыть', order: 'Заказать', langLabel: 'Язык' },
  menu: [
    { id: 'hero', label: 'Вкусы' },
    { id: 'focus', label: 'Напиток' },
    { id: 'features', label: 'Состав' },
    { id: 'lineup', label: 'Линейка' },
    { id: 'faq', label: 'Вопросы' },
    { id: 'join', label: 'Заказать' },
  ],
  preloader: {
    stages: {
      boot: 'Открываем холодильник',
      fonts: 'Печатаем этикетки',
      models: 'Режем фрукты',
      fruits: 'Собираем ягоды',
      gpu: 'Охлаждаем банки',
      done: 'Готово',
    },
  },

  hero: { scroll: 'Листай, чтобы узнать', prev: 'Предыдущий вкус', next: 'Следующий вкус', pick: 'Выбери вкус' },
  flavors: {
    citrus: {
      title: ['Citrus', 'Surge'],
      notes: 'Лайм · юдзу · мята',
      text: 'Лайм, японский юдзу и немного мяты. Кислый, слегка горчит цедрой. Банка заканчивается раньше, чем ты дочитал этикетку.',
    },
    berry: {
      title: ['Berry', 'Pulse'],
      notes: 'Малина · черника · асаи',
      text: 'Малина, черника и асаи. Сладкий ровно настолько, чтобы не надоесть к последнему глотку. Чем-то похож на бабушкин морс, только бодрит.',
    },
    mango: {
      title: ['Mango', 'Rush'],
      notes: 'Манго · маракуйя',
      text: 'Спелое манго и кислая маракуйя. Открываешь в ноябре и на пару минут забываешь, что за окном слякоть.',
    },
  },
  focus: { label: 'Вкус' },
  features: [
    {
      icon: 'sugar',
      not: '27 г сахара',
      title: ['Ноль', 'сахара'],
      text: 'Сладость дают стевия и сами фрукты. В банке 1 г сахара, и весь он из сока.',
    },
    {
      icon: 'drop',
      not: 'Ароматизаторы',
      title: ['Настоящий', 'сок'],
      text: 'В каждой банке 5% сока: лайм с юдзу, малина с черникой, манго с маракуйей. Разницу слышно с первого глотка.',
    },
    {
      icon: 'bean',
      not: 'Синтетический кофеин',
      title: ['Кофеин', 'из гуараны'],
      text: '160 мг на банку, примерно два эспрессо. Гуарана отдаёт его медленнее кофе, поэтому бодрость держится дольше и уходит мягко.',
    },
    {
      icon: 'leaf',
      not: 'Мандраж',
      title: ['Спокойный', 'фокус'],
      text: '50 мг L-теанина из зелёного чая. С ним бодрость собранная, а не дёрганая.',
    },
  ],
  statement: ['Ноль сахара.', 'Полный заряд.'],
  lineup: 'Три вкуса. Один заряд.',

  faq: {
    title: ['Частые', 'вопросы'],
    items: [
      {
        q: 'Чем VOLTA отличается от других энергетиков?',
        a: 'Нет сахара, кофеин из гуараны вместо синтетического, сок вместо ароматизаторов. И через час не накрывает откатом.',
      },
      { q: 'Он газированный?', a: 'Слегка. Пузырьков меньше, чем в газировке, его можно быстро выпить перед тренировкой.' },
      { q: 'Сколько в банке кофеина?', a: '160 мг на 330 мл, это примерно два эспрессо. Больше двух банок в день не советуем.' },
      { q: 'Сколько сахара и калорий?', a: '1 г сахара, и весь он из сока. Калорий 8 на банку.' },
      { q: 'Есть ли таурин?', a: 'Нет. Хватает гуараны, зелёного чая и витаминов группы B.' },
      { q: 'Кому лучше не пить?', a: 'Детям, беременным и кормящим, а также тем, кто плохо переносит кофеин.' },
      { q: 'Как хранить?', a: 'В сухом месте, без прямого солнца. Вкуснее всего ледяным.' },
      {
        q: 'Где купить?',
        a: 'Увы, нигде: VOLTA — выдуманный бренд для портфолио студии. А вот магазин в Telegram ниже — то, что мы делаем для настоящих клиентов.',
      },
    ],
  },
  join: {
    title: ['Заказ', 'в Telegram'],
    text: 'Магазин открывается прямо в чате. Выбрал вкус, нажал «Оплатить», а курьер напишет туда же.',
    button: 'Открыть мини-приложение',
    toast: 'Это демо: в настоящем проекте здесь откроется мини-приложение',
  },
  footer: {
    links: ['Telegram', 'VK', 'Конфиденциальность', 'Условия'],
    copy: '© 2026 VOLTA · демо от alien',
    note: 'Бренд VOLTA выдуманный',
  },
};

export const DICT: Record<Lang, Dict> = { en, ru };
