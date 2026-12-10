import { useEffect, useState } from 'react';
import { useMemberController } from '../features/workout/useMemberController.js';
import { MemberView } from '../ui/MemberView.js';
import { useSnapshot } from './useSnapshot.js';
import { fitnessProfileSchema, memberSchema } from '../../shared/gym.js';
import type { FitnessProfile, GymMember } from '../../shared/gym.js';
import { gymRequest, useGym } from './gym-client.js';
import { FitnessProfileForm } from './FitnessProfileForm.js';

const memberKey = 'gymflow.membership.v1';
const homeProfileKey = 'gymflow.home-profile.v1';
function storedMembership(): { token: string; member: GymMember } | null {
  try {
    const value = JSON.parse(localStorage.getItem(memberKey) ?? 'null') as { token?: string; member?: unknown } | null;
    if (!value || typeof value.token !== 'string' || !/^[a-f0-9]{64}$/.test(value.token)) return null;
    return { token: value.token, member: memberSchema.parse(value.member) };
  } catch { return null; }
}
function storedHomeProfile(): FitnessProfile | null {
  try { return fitnessProfileSchema.parse(JSON.parse(localStorage.getItem(homeProfileKey) ?? 'null')); } catch { return null; }
}
export default function MemberRoute({
  initialMode,
  initialTab,
  onNavigate,
}: {
  initialMode?: 'gym' | 'home';
  initialTab?: 'home' | 'workout' | 'plan' | 'profile';
  onNavigate?: (path: string) => void;
}) {
  const connection = useSnapshot();
  const gym = useGym();
  const [membership, setMembership] = useState(storedMembership);
  const [homeProfile, setHomeProfile] = useState(storedHomeProfile);
  const [homeOnly, setHomeOnly] = useState(() => initialMode === 'home' || storedHomeProfile() !== null);
  const [message, setMessage] = useState<string | null>(null);
  const profile = membership?.member.profile ?? homeProfile ?? undefined;
  const member = useMemberController(connection, profile, membership?.token);
  const membershipToken = membership?.token;

  useEffect(() => {
    if (initialMode === 'home') setHomeOnly(true);
  }, [initialMode]);

  useEffect(() => {
    if (!membershipToken) return;
    let active = true;
    const token = membershipToken;
    async function refresh() {
      try {
        const data = await gymRequest('/me', { headers: { Authorization: `Bearer ${token}` } });
        const next = { token, member: memberSchema.parse(data.member) };
        if (active) { setMembership(next); setMessage(null); }
      } catch (error) {
        if (active && error instanceof Error) setMessage(error.message);
      }
    }
    void refresh();
    return () => { active = false; };
  }, [membershipToken]);

  async function saveProfile(next: FitnessProfile) {
    if (!membership) {
      localStorage.setItem(homeProfileKey, JSON.stringify(next)); setHomeProfile(next); return;
    }
    const data = await gymRequest('/me', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${membership.token}` }, body: JSON.stringify(next) });
    const saved = { token: membership.token, member: memberSchema.parse(data.member) };
    localStorage.setItem(memberKey, JSON.stringify(saved)); setMembership(saved);
  }

  if (!membership && !(homeOnly && homeProfile)) return (
    <main className="gf-join">
      <div className="gf-join-top">
        <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => (onNavigate ? onNavigate('/') : (window.location.href = '/'))}>
          ← Back to GymFlow
        </button>
      </div>
      <div className="gf-join-brand">GymFlow<span style={{ color: '#72974d' }}>.</span></div>
      <span className="gf-eyebrow">{homeOnly ? 'YOUR SPACE. YOUR PACE.' : 'LESS WAITING. MORE MOVING.'}</span>
      <h1>{homeOnly ? 'Build your home routine' : gym.gym ? `Welcome to ${gym.gym.name}` : 'Your workout starts here'}</h1>
      <p>{homeOnly ? 'Tell us what you want to work towards. Choose your equipment and space when you create your plan.' : 'One quick profile. A workout that fits your goals, time and the equipment available now.'}</p>
      {(gym.gym || homeOnly) ? (
        <FitnessProfileForm
          machines={homeOnly ? [] : member.machines}
          submitLabel={homeOnly ? 'Continue to home workouts' : 'Join gym & continue'}
          onSave={async (next) => {
            if (homeOnly) { await saveProfile(next); window.scrollTo({ top: 0 }); return; }
            const joinCode = new URLSearchParams(location.search).get('join') ?? gym.gym?.joinCode;
            const data = await gymRequest('/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ joinCode, profile: next }) });
            if (typeof data.token !== 'string') throw new Error('Could not finish joining. Please try again.');
            const saved = { token: data.token, member: memberSchema.parse(data.member) };
            localStorage.setItem(memberKey, JSON.stringify(saved));
            if (data.gym && typeof (data.gym as { id?: unknown }).id === 'string') {
              localStorage.setItem('gymflow.membership.gymId.v1', (data.gym as { id: string }).id);
            }
            setMembership(saved); window.scrollTo({ top: 0 });
          }}
        />
      ) : (
        <p role="status">{gym.loaded ? 'The owner is setting up this gym. The joining form will appear automatically.' : 'Connecting to your gym…'}</p>
      )}
      <button className="gf-btn gf-btn--secondary" style={{ marginTop: 20, width: '100%' }} onClick={() => setHomeOnly(!homeOnly)}>
        {homeOnly ? 'Join the gym instead' : 'Train at home instead'}
      </button>
      {gym.error && !homeOnly && <p role="status">{gym.error}</p>}
    </main>
  );

  function switchAccessMode() {
    member.onClearPlan?.();
    if (membership) {
      localStorage.removeItem(memberKey);
      localStorage.removeItem('gymflow.membership.gymId.v1');
      localStorage.removeItem('gymflow.member.gym.v1');
      localStorage.removeItem('gymflow.member.home.v1');
      localStorage.removeItem('gymflow.member.active-mode.v1');
      localStorage.removeItem('gymflow.history.v1');
      setMembership(null);
      setMessage(null);
    } else {
      setHomeOnly(false);
      localStorage.removeItem(homeProfileKey);
      localStorage.removeItem('gymflow.member.home.v1');
      localStorage.removeItem('gymflow.member.active-mode.v1');
      localStorage.removeItem('gymflow.history.v1');
      setHomeProfile(null);
    }
    window.scrollTo({ top: 0 });
  }

  return (
    <MemberView
      {...member}
      initialTab={initialTab}
      preferredMode={membership ? 'gym' : 'home'}
      gymName={gym.gym?.name ?? member.gymName}
      profileSlot={
        <section className="gf-m-card">
          <h2>{membership ? 'Your fitness profile' : 'Your home profile'}</h2>
          <FitnessProfileForm key={membership?.member.id ?? 'home'} profile={profile} machines={membership ? member.machines : []} onSave={saveProfile} />
          <div className="gf-row-actions">
            <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={switchAccessMode}>
              {membership ? 'Leave gym / switch member' : gym.gym ? `Join ${gym.gym.name}` : 'Return to onboarding'}
            </button>
            {onNavigate && (
              <>
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/exercises')}>
                  Exercise Library
                </button>
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/')}>
                  Portal Home
                </button>
              </>
            )}
          </div>
        </section>
      }
      error={member.error ?? message ?? (member.plan?.mode === 'home' ? null : connection.error)}
    />
  );
}
