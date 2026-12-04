import type { NextConfig } from 'next';

// `npm run build:pages` — статическая сборка для GitHub Pages: сайт живёт в подпапке /volta-lending/.
// Обычные `npm run dev` / `npm run build` работают от корня, как раньше.
const pages = process.env.npm_lifecycle_event === 'build:pages';
const base = pages ? '/volta-lending' : '';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(pages ? { output: 'export', basePath: base, trailingSlash: true } : {}),
  env: { NEXT_PUBLIC_BASE_PATH: base },
};

export default nextConfig;
