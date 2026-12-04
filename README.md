<div align="center">

<a href="https://mazerexzy.github.io/volta-lending/"><img src="docs/hero.jpg" alt="VOLTA" /></a>

# volta-lending

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)
![GLSL](https://img.shields.io/badge/GLSL-5586A4?logo=opengl&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-0AE448?logo=greensock&logoColor=black)
![Tailwind](https://img.shields.io/badge/Tailwind-06B6D4?logo=tailwindcss&logoColor=white)

**[Демо](https://mazerexzy.github.io/volta-lending/)**

</div>

Концепт лендинга энергетика VOLTA. Бренд выдуманный: банки, этикетки, тексты и звуки сделаны под этот проект. Весь сайт — одна 3D сцена, которую ведёт прокрутка: банка выезжает на витрину, приближается, поворачивается составом к зрителю, а в конце страницы витрина собирается заново и прокрутка бесшовно начинается сначала.

Лучше смотреть с компьютера и со звуком.

<table>
  <tr>
    <td width="50%"><img src="docs/focus.jpg" alt="Глава вкуса" /></td>
    <td width="50%"><img src="docs/back.jpg" alt="Состав на обороте банки" /></td>
  </tr>
  <tr>
    <td align="center">глава вкуса, капли конденсата на шейдере</td>
    <td align="center">состав на обороте, свет прожектора идёт за шагом</td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/lineup.jpg" alt="Линейка" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center">линейка закручена спиралью, ряд можно тянуть мышью</td>
  </tr>
</table>

## Что внутри

- витрина-карусель: банки висят над подиумом, вкус листается стрелками, свайпом и клавишами
- прокрутка по главам: один жест колеса — один плавный переход, текст выезжает построчно из-под маски
- банка и этикетка собраны в коде, текстуры рисуются на canvas при загрузке
- капли конденсата целиком в шейдере: линза над этикеткой, блики, крупные капли стекают и оставляют мокрую дорожку
- на обороте банки прожектор подсвечивает активный блок состава
- линейка из 21 банки, закрученная как цепочка ДНК, тянется мышью и пальцем, по кругу без конца
- бесконечная прокрутка: после подвала сцена по ходу скролла собирает витрину, шов не виден
- постобработка: bloom, тональная кривая AgX, виньетка, плёночное зерно
- звуки переходов и кликов на Web Audio, две языковые версии, EN и RU
- всё тяжёлое (шрифты, модели, компиляция шейдеров) готовится под прелоадером, чтобы потом ничего не дёргалось

## Стек

Next.js 16, React 19, TypeScript, three.js через React Three Fiber, свои GLSL шейдеры, postprocessing, GSAP с SplitText, Lenis, Tailwind 4.

## Запуск

```
npm install
npm run dev
```

Сборка для GitHub Pages `npm run build:pages`, выкладка `npm run deploy`. Сайт лежит в ветке `gh-pages`.

Модели фруктов сжимаются скриптом `npm run optimize-models` из исходников в папке `models` (в репозиторий они не входят, на сайте уже сжатые версии из `public/models`).
