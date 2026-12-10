import { lazy, Suspense } from 'react';
import { useSnapshot } from './useSnapshot.js';

const Preview = import.meta.env.DEV ? lazy(() => import('../ui/preview/Preview.js')) : null;
export function App() {
  if (import.meta.env.DEV && window.location.pathname === '/__preview' && Preview) {
    return <Suspense fallback={<p>Loading isolated UI preview…</p>}><Preview /></Suspense>;
  }
  return <FoundationRoutes />;
}
function FoundationRoutes() {
  const { snapshot, connection, error } = useSnapshot();
  const titles: Record<string, string> = {
    '/': 'GymFlow foundation', '/owner': 'Owner foundation', '/owner/insights': 'Insights foundation',
    '/setup': 'Setup foundation', '/workout': 'Member foundation', '/plan': 'Plan foundation', '/home': 'Home mode deferred',
  };
  const title = titles[window.location.pathname];
  if (!title) return <main><h1>Page not found</h1><a href="/workout">Open member view</a></main>;
  return <main className="foundation">
    <header><a className="wordmark" href="/">GymFlow</a><span>Foundation · relay verification</span></header>
    <h1>{title}</h1>
    <p>This is a working connection inspector. Camera analysis, workout routing, and approved screen layouts are separate development phases.</p>
    <nav aria-label="Foundation routes"><a href="/owner">Owner</a><a href="/workout">Member</a><a href="/setup">Setup</a><a href="/plan">Plan</a></nav>
    <section aria-label="Relay connection">
      <h2>Shared equipment snapshot</h2>
      <p role="status">Connection: <strong>{connection}</strong> · Source: <strong>{snapshot?.machines.length ? snapshot.mode.toUpperCase() : 'Awaiting analyzer'}</strong></p>
      {snapshot?.mode === 'simulated' && <p className="notice">SIMULATED plumbing fixture — no camera evidence or real gym measurements.</p>}
      {snapshot?.mode === 'mixed-demo' && <p className="notice">MIXED DEMO — recordings and live evidence are not contemporaneous.</p>}
      {error && <p role="alert">{error}</p>}
      <p>Revision: {snapshot?.revision ?? '—'} · Analyzer: {snapshot?.analyzerOnline ? 'online' : 'offline'}</p>
      {!snapshot?.machines.length ? <p>No equipment received. Run the explicit fixture publisher to verify this connection.</p> :
        <ul className="machines">{snapshot.machines.map((machine) => <li key={machine.id}>
          <div><strong>{machine.name}</strong> <small>{machine.id}</small></div>
          <strong className={`status-${machine.status}`}>{machine.status.toUpperCase()}</strong>
          <p>{machine.reason}</p>
          <small>Source: {machine.source} · Evidence age: {machine.lastObservedAgeMs === null ? 'none' : `${Math.floor(machine.lastObservedAgeMs / 1000)}s`}</small>
        </li>)}</ul>}
    </section>
    <p>No video or analyzer token is delivered to member clients. Transport availability does not mean equipment is confirmed available.</p>
  </main>;
}
