import { lazy, Suspense } from 'react';

const OwnerRoute = lazy(() => import('./OwnerRoute.js'));
const MemberRoute = lazy(() => import('./MemberRoute.js'));
const Preview = import.meta.env.DEV ? lazy(() => import('../ui/preview/Preview.js')) : null;

export function App() {
  const path = window.location.pathname;
  let screen;
  if (import.meta.env.DEV && path === '/__preview' && Preview) screen = <Preview />;
  else if (['/owner', '/owner/insights', '/setup'].includes(path)) screen = <OwnerRoute />;
  else if (['/', '/workout', '/plan'].includes(path)) screen = <MemberRoute />;
  else screen = <main className="app-status"><h1>Page not available</h1><a href="/workout">Open your workout</a></main>;
  return <Suspense fallback={<main className="app-status"><p role="status">Connecting to GymFlow…</p></main>}>{screen}</Suspense>;
}
