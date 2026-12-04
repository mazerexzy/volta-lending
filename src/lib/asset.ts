// Путь к файлу из public/ с учётом подпапки сайта.
// Локально и на своём домене — как есть; на GitHub Pages сайт живёт в /volta-lending/.
// next/link и next/image префикс ставят сами, а fetch, аудио и <script> — нет.

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const asset = (path: string) => BASE + path;
