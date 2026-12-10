import { useState } from 'react';
import { localHeaders, setOwnerSession } from './gym-client.js';
import './gym.css';

type OwnerAuthResponse = { token: string; owner: { id: string; email: string; displayName: string; gymId: string | null } };

export function OwnerAuth({ onAuthenticated }: { onAuthenticated: (owner: OwnerAuthResponse['owner']) => void }) {
  const [mode, setMode] = useState<'signin' | 'register'>('register');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  return <main className="gf-auth" aria-labelledby="gf-auth-title">
    <div className="gf-auth-card">
      <div className="gf-auth-brand">GymFlow<span>.</span></div>
      <span className="gf-eyebrow">OWNER WORKSPACE</span>
      <h1 id="gf-auth-title">{mode === 'register' ? 'Create your owner account' : 'Welcome back'}</h1>
      <p>{mode === 'register' ? 'Set up your gym once, then invite members with a private joining link.' : 'Sign in to manage your gym, cameras and member invitations.'}</p>
      <div className="gf-auth-tabs" role="tablist" aria-label="Owner account access">
        <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-active' : ''} onClick={() => { setMode('register'); setMessage(null); }}>Create account</button>
        <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'is-active' : ''} onClick={() => { setMode('signin'); setMessage(null); }}>Sign in</button>
      </div>
      <form className="gf-auth-form" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const payload = { email: String(form.get('email') ?? ''), password: String(form.get('password') ?? ''), ...(mode === 'register' ? { displayName: String(form.get('displayName') ?? '') } : {}) };
        setBusy(true); setMessage(null);
        void fetch(`/api/auth/${mode === 'register' ? 'register' : 'login'}`, { method: 'POST', headers: localHeaders, body: JSON.stringify(payload) })
          .then(async (response) => {
            const body = await response.json() as Partial<OwnerAuthResponse> & { error?: string };
            if (!response.ok || typeof body.token !== 'string' || !body.owner) throw new Error(body.error ?? 'Could not sign in. Try again.');
            setOwnerSession(body.token); onAuthenticated(body.owner);
          })
          .catch((error: Error) => setMessage(error.message))
          .finally(() => setBusy(false));
      }}>
        {mode === 'register' && <label>Your name<input name="displayName" autoComplete="name" required maxLength={80} placeholder="Alex Carter" /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label>
        <label>Password<input name="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={mode === 'register' ? 6 : 1} placeholder={mode === 'register' ? '6 characters · no symbols required' : 'Your password'} /></label>
        {message && <p className="gf-auth-error" role="alert">{message}</p>}
        <button className="gf-btn gf-btn--primary gf-btn--full" disabled={busy}>{busy ? 'Connecting…' : mode === 'register' ? 'Create owner account' : 'Sign in'}</button>
      </form>
      <p className="gf-auth-note">Use a short password you can remember. Your account protects gym settings and member data; camera video stays local to the monitoring device.</p>
    </div>
  </main>;
}
