import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

const LandingPage = lazy(() => import('./LandingPage.js'));
const DemoSandboxRoute = lazy(() => import('./DemoSandboxRoute.js'));
const ExerciseLibraryRoute = lazy(() => import('./ExerciseLibraryRoute.js'));
const CameraNodeRoute = lazy(() => import('./CameraNodeRoute.js'));
const OwnerRoute = lazy(() => import('./OwnerRoute.js'));
const MemberRoute = lazy(() => import('./MemberRoute.js'));
const Preview = import.meta.env.DEV ? lazy(() => import('../ui/preview/Preview.js')) : null;

const OWNER_PATHS = ['/owner', '/owner/cameras', '/owner/equipment', '/owner/analytics', '/owner/members', '/owner/settings', '/owner/insights', '/setup'];
const MEMBER_PATHS = ['/workout', '/plan', '/home'];

export function App() {
  const [urlPath, setUrlPath] = useState(() => window.location.pathname + window.location.search);

  useEffect(() => {
    const onPop = () => setUrlPath(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== window.location.pathname + window.location.search) {
      window.history.pushState(null, '', nextPath);
      setUrlPath(nextPath);
      window.scrollTo({ top: 0 });
    }
  }, []);

  const path = urlPath.split('?')[0] ?? '/';
  let screen;
  if (import.meta.env.DEV && path === '/__preview' && Preview) screen = <Preview />;
  else if (path === '/') screen = <LandingPage onNavigate={navigate} />;
  else if (path === '/demo') screen = <DemoSandboxRoute onNavigate={navigate} />;
  else if (path === '/exercises') screen = <ExerciseLibraryRoute onNavigate={navigate} />;
  else if (path === '/camera') screen = <CameraNodeRoute onNavigate={navigate} />;
  else if (OWNER_PATHS.includes(path)) screen = <OwnerRoute pathname={path} onNavigate={navigate} />;
  else if (MEMBER_PATHS.includes(path)) {
    screen = (
      <MemberRoute
        initialMode={path === '/home' ? 'home' : undefined}
        initialTab={path === '/plan' ? 'plan' : undefined}
        onNavigate={navigate}
      />
    );
  } else {
    screen = (
      <main className="app-status">
        <h1>Page not found</h1>
        <p>The page you requested does not exist.</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 12 }}>
          <button type="button" className="gf-btn gf-btn--primary" onClick={() => navigate('/')}>Back to GymFlow</button>
          <button type="button" className="gf-btn gf-btn--secondary" onClick={() => navigate('/demo')}>Open Interactive Demo</button>
        </div>
      </main>
    );
  }
  return <Suspense fallback={<main className="app-status"><p role="status">Connecting to GymFlow…</p></main>}>{screen}</Suspense>;
}
