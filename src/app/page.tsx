import { AppProvider } from '@/components/AppProvider';
import { Backdrop, Header, Hud, Menu, Toast } from '@/components/Chrome';
import { ExperienceLazy, Motion } from '@/components/Motion';
import { FeatureNav, FeatureOverlay, FocusOverlay, HeroOverlay } from '@/components/Overlays';
import { Preloader } from '@/components/Preloader';
import { SceneBoundary } from '@/components/SceneBoundary';
import { Faq, Join } from '@/components/sections/End';

/** Главы-экраны: сами пустые, их интерфейс — в фиксированных слоях поверх 3D */
const SCREENS = ['hero', 'focus', 'f0', 'f1', 'f2', 'f3', 'statement', 'lineup'];

export default function Page() {
  return (
    <AppProvider>
      <Backdrop />
      <SceneBoundary>
        <ExperienceLazy />
      </SceneBoundary>
      <Hud />
      <Header />
      <HeroOverlay />
      <FocusOverlay />
      <FeatureOverlay />
      <FeatureNav />
      <main>
        {SCREENS.map((id) => (
          <section key={id} id={id} className="h-svh" aria-hidden />
        ))}
        <Faq />
        <Join />
        {/* петля: подвал уходит, сцена по ходу прокрутки собирает витрину; в конце — бесшовно сначала */}
        <section id="loop" className="h-[250svh]" aria-hidden />
      </main>
      <Toast />
      <Menu />
      <Preloader />
      <Motion />
    </AppProvider>
  );
}
