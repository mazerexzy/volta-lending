import localFont from 'next/font/local';

// Шрифты лежат в src/fonts (OFL, урезаны до латиницы и кириллицы).

/** Акцидентный: жирный курсивный гротеск — заголовки, логотип, надписи на банке. */
export const display = localFont({
  src: '../fonts/InterTight-BlackItalic.woff2',
  weight: '900',
  style: 'italic',
  variable: '--font-display-face',
  display: 'swap',
});

/** Текстовый: гротеск, который рисовали под кириллицу. */
export const sans = localFont({
  src: '../fonts/Onest-VF.woff2',
  weight: '100 900',
  variable: '--font-onest',
  display: 'swap',
});
