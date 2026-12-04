'use client';

import { Component, type ReactNode } from 'react';
import { fx, markReady } from '@/lib/fx';

/** Если 3D упало (нет WebGL, старая видеокарта) — сайт продолжает работать без него. */
export class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[volta] 3D не запустилось, показываем сайт без него', error);
    fx.no3d = true;
    markReady();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
