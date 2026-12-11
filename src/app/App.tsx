import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrandWordmark } from '../ui/components.js';
import { AlertIcon, ChevronLeftIcon } from '../ui/icons.js';
import { AnimatedContent, runViewTransition } from '../ui/motion.js';
import { playUiSound } from '../ui/sounds.js';
import '../ui/ui.css';

const LandingPage = lazy(() => import('./LandingPage.js'));
const DemoSandboxRoute = lazy(() => import('./DemoSandboxRoute.js'));
const ExerciseLibraryRoute = lazy(() => import('./ExerciseLibraryRoute.js'));
const CameraNodeRoute = lazy(() => import('./CameraNodeRoute.js'));
const OwnerRoute = lazy(() => import('./OwnerRoute.js'));
const MemberRoute = lazy(() => import('./MemberRoute.js'));
const Preview = import.meta.env.DEV ? lazy(() => import('../ui/preview/Preview.js')) : null;

const OWNER_PATHS = ['/owner', '/owner/cameras', '/owner/equipment', '/owner/analytics', '/owner/members', '/owner/settings', '/owner/insights', '/setup'];
const MEMBER_PATHS = ['/workout', '/plan', '/home'];

function routeGroupFor(path: string): string {
  if (import.meta.env.DEV && path === '/__preview' && Preview) return 'preview';
  if (path === '/') return 'landing';
  if (path === '/demo') return 'demo';
  if (path === '/exercises') return 'exercises';
  if (path === '/camera') return 'camera';
  if (OWNER_PATHS.includes(path)) return 'owner';
  if (MEMBER_PATHS.includes(path)) return 'member';
  return 'not-found';
}

export function App() {
  const [urlPath, setUrlPath] = useState(() => window.location.pathname + window.location.search);

  useEffect(() => {
    const onPop = () => setUrlPath(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target.closest('button, a') : null;
      if (!target || target.hasAttribute('disabled') || target.getAttribute('aria-disabled') === 'true' || target.hasAttribute('data-no-sound')) return;
      playUiSound('click');
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== window.location.pathname + window.location.search) {
      const currentGroup = routeGroupFor((window.location.pathname || '/'));
      const nextGroup = routeGroupFor(nextPath.split('?')[0] ?? '/');
      const commit = () => {
        window.history.pushState(null, '', nextPath);
        setUrlPath(nextPath);
        if (currentGroup !== nextGroup) window.scrollTo({ top: 0 });
      };
      if (currentGroup !== nextGroup) {
        const direction = nextGroup === 'landing' ? 'backward' : 'forward';
        runViewTransition(commit, direction);
      } else {
        commit();
      }
    }
  }, []);

  const path = urlPath.split('?')[0] ?? '/';
  const group = routeGroupFor(path);
  let screen;
  if (group === 'preview' && Preview) screen = <Preview />;
  else if (group === 'landing') screen = <LandingPage onNavigate={navigate} />;
  else if (group === 'demo') screen = <DemoSandboxRoute onNavigate={navigate} />;
  else if (group === 'exercises') screen = <ExerciseLibraryRoute onNavigate={navigate} />;
  else if (group === 'camera') screen = <CameraNodeRoute onNavigate={navigate} />;
  else if (group === 'owner') screen = <OwnerRoute pathname={path} onNavigate={navigate} />;
  else if (group === 'member') {
    screen = (
      <MemberRoute
        initialMode={path === '/home' ? 'home' : undefined}
        initialTab={path === '/plan' ? 'plan' : undefined}
        onNavigate={navigate}
      />
    );
  } else {
    screen = (
      <main className="app-status gf-not-found">
        <div className="gf-not-found-card">
          <BrandWordmark />
          <span className="gf-icon-badge" aria-hidden="true"><AlertIcon size={20} /></span>
          <h1>Page not found</h1>
          <p className="gf-card-sub">This route does not exist in GymFlow.</p>
          <button type="button" className="gf-btn gf-btn--primary" onClick={() => navigate('/')}>
            <ChevronLeftIcon size={16} />
            <span>Back to GymFlow</span>
          </button>
        </div>
      </main>
    );
  }
  return (
    <Suspense fallback={<main className="app-status"><p role="status">Connecting to GymFlow…</p></main>}>
      <AnimatedContent key={group} distance={10} duration={0.26} triggerKey={group}>
        {screen}
      </AnimatedContent>
    </Suspense>
  );
}
