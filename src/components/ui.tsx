'use client';

import type { FeatureIcon as Kind } from '@/lib/i18n';

/** Иконки фактов — те же, что напечатаны на обороте банки */
export function FeatureIcon({ kind, className = '' }: { kind: Kind; className?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox="-12 -12 24 24" className={className} aria-hidden>
      {kind === 'sugar' && (
        <path {...p} d="M0 -7.9 5 -5.4 5 5.4 0 7.9 -5 5.4 -5 -5.4Z M-5 -5.4 0 -2.9 5 -5.4 M0 -2.9V7.9" />
      )}
      {kind === 'drop' && <path {...p} d="M0 -8.5C2.2 -5 5.5 -2.5 5.5 1.5A5.5 5.5 0 0 1 -5.5 1.5C-5.5 -2.5 -2.2 -5 0 -8.5Z" />}
      {kind === 'bean' && (
        <g {...p}>
          <ellipse rx="7.5" ry="6" />
          <circle r="3.3" />
          <circle r="1.1" fill="currentColor" />
        </g>
      )}
      {kind === 'leaf' && <path {...p} d="M-7 7C-8 -3 -1 -8 7.5 -7.5 8 1 2 8 -7 7Z M-7 7 3.5 -3.5" />}
    </svg>
  );
}

/** Стрелка из точек, как у витрины: точки по очереди вспыхивают */
export function DotArrow({ dir }: { dir: 1 | -1 }) {
  const pts = [
    [2, 0],
    [5, 3],
    [8, 6],
    [5, 9],
    [2, 12],
  ];
  return (
    <svg viewBox="-1 -1 11 14" className="chev h-5 w-4" aria-hidden style={{ transform: dir < 0 ? 'scaleX(-1)' : undefined }}>
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.1" fill="currentColor">
          <animate attributeName="opacity" values="0.25;1;0.25" dur="1.6s" begin={`${(dir > 0 ? i : 4 - i) * 0.12}s`} repeatCount="indefinite" />
        </circle>
      ))}
    </svg>
  );
}

/** Шеврон «листай вниз» из трёх точек */
export function DotChevron() {
  return (
    <svg viewBox="-1 -1 10 6" className="h-2 w-3" aria-hidden>
      {[
        [0, 0],
        [4, 3.5],
        [8, 0],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="0.9" fill="currentColor" />
      ))}
    </svg>
  );
}
