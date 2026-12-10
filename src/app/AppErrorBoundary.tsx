import { Component } from 'react';
import type { ReactNode } from 'react';

/** Keep a recoverable screen if media or saved local state fails unexpectedly. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (this.state.failed) return <main className="app-status">
      <h1>GymFlow needs to reconnect</h1>
      <p role="alert">The current screen could not continue. Reload to reconnect; saved local data will be kept.</p>
      <button onClick={() => window.location.reload()}>Reload GymFlow</button>
    </main>;
    return this.props.children;
  }
}
