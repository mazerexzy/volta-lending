import type { Metadata, Viewport } from 'next';
import { display, sans } from '@/lib/fonts';
import { asset } from '@/lib/asset';
import './globals.css';

export const metadata: Metadata = {
  title: 'VOLTA — Zero sugar. Full charge.',
  description:
    'VOLTA is a sugar-free natural energy drink in three flavors: Citrus Surge, Berry Pulse and Mango Rush. A portfolio demo, the brand is fictional.',
};

export const viewport: Viewport = {
  themeColor: '#000000',
};

/**
 * Настройки фирменной заставки студии (public/alien/preloader.js). Сам скрипт запускает
 * наш прелоадер, когда всё загрузилось: «created by alien» идёт после загрузки, перед интро.
 * Цвета — из палитры сайта; «наезд» body выключен — он ломает fixed-слои (3D, шапку).
 */
const ALIEN_CONFIG = `window.ALIEN_PRELOADER={text:"created by alien",bg:"#050505",ink:"#F2F2F0",zoomSite:false,hold:800};`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ALIEN_CONFIG }} />
        {/* качаем заранее, чтобы заставка встала без задержки сразу после прелоадера */}
        <link rel="prefetch" href={asset('/alien/preloader.js?v=1')} as="script" />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}
