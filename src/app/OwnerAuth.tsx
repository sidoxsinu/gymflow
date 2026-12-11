import { useState } from 'react';
import { BrandWordmark } from '../ui/components.js';
import { ChevronLeftIcon, LockIcon } from '../ui/icons.js';
import { AnimatedContent } from '../ui/motion.js';
import { localHeaders, setOwnerSession } from './gym-client.js';
import './gym.css';

type OwnerAuthResponse = { token: string; owner: { id: string; email: string; displayName: string; gymId: string | null } };

export function OwnerAuth({
  onAuthenticated,
  onBack,
  onLocalContinue,
}: {
  onAuthenticated: (owner: OwnerAuthResponse['owner']) => void;
  onBack?: () => void;
  onLocalContinue?: () => void;
}) {
  const [mode, setMode] = useState<'signin' | 'register'>('register');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  return <main className="gf-auth" aria-labelledby="gf-auth-title">
    <AnimatedContent className="gf-auth-card" distance={14} scale={0.98} duration={0.32}>
      {onBack && (
        <div className="gf-auth-top">
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={onBack}>
            <ChevronLeftIcon size={16} />
            <span>Back to GymFlow</span>
          </button>
        </div>
      )}
      <div className="gf-auth-brand"><BrandWordmark subtitle="Owner Console" /></div>
      <h1 id="gf-auth-title">{mode === 'signin' ? 'Owner sign in' : 'Create owner account'}</h1>
      <p>{mode === 'signin' ? 'Manage cameras, stations, and member QR.' : 'Set up your gym workspace.'}</p>
      <div className="gf-auth-tabs" role="tablist" aria-label="Owner account access">
        <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'is-active' : ''} onClick={() => { setMode('signin'); setMessage(null); }}>Sign in</button>
        <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-active' : ''} onClick={() => { setMode('register'); setMessage(null); }}>Create account</button>
      </div>
      <AnimatedContent triggerKey={mode} distance={8} duration={0.22}>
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
          {mode === 'register' && (
            <label htmlFor="owner-display-name">
              Name
              <input id="owner-display-name" name="displayName" autoComplete="name" enterKeyHint="next" required maxLength={80} placeholder="Your name" />
            </label>
          )}
          <label htmlFor="owner-email">
            Email
            <input id="owner-email" name="email" type="email" autoComplete="username" spellCheck={false} enterKeyHint="next" required maxLength={254} placeholder="you@example.com" />
          </label>
          <div className="gf-auth-field">
            <label htmlFor="owner-password">Password</label>
            <div className="gf-password-wrap">
              <input
                id="owner-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                enterKeyHint="done"
                required
                minLength={mode === 'register' ? 6 : 1}
                placeholder={mode === 'register' ? '6+ characters' : 'Your password'}
              />
              <button
                type="button"
                className="gf-password-toggle"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          {message && <p className="gf-auth-error" role="alert">{message}</p>}
          <button type="submit" className="gf-btn gf-btn--primary gf-btn--full" disabled={busy}>
            <LockIcon size={16} />
            <span>{busy ? 'Connecting…' : mode === 'signin' ? 'Sign in' : 'Create account'}</span>
          </button>
        </form>
      </AnimatedContent>
      {onLocalContinue && (
        <div className="gf-auth-footer">
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--full" onClick={onLocalContinue}>
            Continue in local studio mode
          </button>
        </div>
      )}
    </AnimatedContent>
  </main>;
}
