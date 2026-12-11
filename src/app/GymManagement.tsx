import { useEffect, useState } from 'react';
import type { Gym, GymMember } from '../../shared/gym.js';
import { gymInputSchema, gymSchema, memberSchema } from '../../shared/gym.js';
import { getSavedOwnerGym, gymRequest, ownerHeaders, setSavedOwnerGym } from './gym-client.js';
import { SettingsIcon } from '../ui/icons.js';
import './gym.css';

export function GymManagement({
  gym,
  onSave,
  onAuthorized,
  view = 'all',
}: {
  gym: Gym | null;
  onSave: (gym: Gym | null) => void;
  onAuthorized?: () => void;
  view?: 'all' | 'settings' | 'members';
}) {
  const [editing, setEditing] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [message, setMessage] = useState('');
  const [members, setMembers] = useState<GymMember[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const data = await gymRequest('/members', { headers: ownerHeaders(false) });
        if (active) setMembers(memberSchema.array().parse(data.members));
      } catch { /* Member list retries while the local server reconnects. */ }
    }
    void refresh(); const timer = setInterval(() => { void refresh(); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  const savedOwner = getSavedOwnerGym();
  const showSettings = view === 'all' || view === 'settings';
  const showMembers = view === 'all' || view === 'members';

  const memberList = (
    <>
      <p>Members appear here after joining via QR code.</p>
      {members.length === 0 ? <p>No members yet. Share your joining QR above.</p> : members.map((member) => <div className="gf-member-row" key={member.id}>
        <div><strong>{member.profile.displayName}</strong><p>{member.profile.goal} · {member.profile.level} · {member.profile.timeBudgetMinutes} min · {member.active ? 'Active' : 'Paused'}</p></div>
        <button className="gf-btn gf-btn--secondary" disabled={busy} onClick={() => {
          setBusy(true); void gymRequest(`/members/${member.id}`, { method: 'PATCH', headers: ownerHeaders(), body: JSON.stringify({ active: !member.active }) })
            .then((data) => setMembers(memberSchema.array().parse(data.members))).catch((error: Error) => setMessage(error.message)).finally(() => setBusy(false));
        }}>{member.active ? 'Pause membership' : 'Reactivate'}</button>
      </div>)}
    </>
  );

  return <section className="gf-gym-panel" id={view === 'members' ? 'gf-gym-members-panel' : 'gf-gym-management'} aria-label={view === 'members' ? 'Member directory' : 'Gym management'}>
    {showSettings && (
      <>
        <div className="gf-gym-title"><div><span className="gf-eyebrow">YOUR GYM</span><h2>{gym?.name ?? 'Create your gym'}</h2><p>{gym?.location || 'Share one QR code with members.'}</p></div>
          <div className="gf-row-actions">
            {gym && <button type="button" className="gf-btn gf-btn--secondary" onClick={() => { setCreatingNew(false); setEditing(!editing); }}>{editing ? 'Cancel editing' : 'Edit gym'}</button>}
            {gym && <button type="button" className="gf-btn gf-btn--secondary" onClick={() => { setEditing(false); setCreatingNew(!creatingNew); }}>{creatingNew ? 'Cancel' : 'Create new gym'}</button>}
          </div></div>
        {(!gym || editing || creatingNew) && <form className="gf-gym-form" onSubmit={(event) => {
          event.preventDefault(); const form = new FormData(event.currentTarget);
          const input = gymInputSchema.safeParse({ name: form.get('name'), location: form.get('location') });
          if (!input.success) { setMessage('Enter a gym name.'); return; }
          const isNew = !gym || creatingNew || !savedOwner;
          setBusy(true); void gymRequest(isNew ? '/gyms' : '/gym', {
            method: isNew ? 'POST' : 'PUT',
            headers: ownerHeaders(),
            body: JSON.stringify(input.data),
          }).then((data) => {
            const nextGym = gymSchema.parse(data.gym);
            if (typeof data.ownerToken === 'string') setSavedOwnerGym(nextGym.id, data.ownerToken);
            if (isNew) {
              try {
                localStorage.removeItem('gymflow.config.v1');
                localStorage.removeItem('gymflow.local-camera-bindings.v1');
              } catch { /* Ignore storage errors. */ }
              window.dispatchEvent(new CustomEvent('gymflow:owner-new-gym', { detail: nextGym.name }));
            }
            onSave(nextGym);
            window.dispatchEvent(new CustomEvent('gymflow:gym-updated', { detail: nextGym.name }));
            onAuthorized?.();
            setEditing(false);
            setCreatingNew(false);
            setMessage('Gym saved.');
          }).catch((error: Error) => setMessage(error.message)).finally(() => setBusy(false));
        }}>
          <label>Gym name<input name="name" defaultValue={creatingNew ? '' : (gym?.name ?? '')} placeholder="Your gym name" required maxLength={120} /></label>
          <label>Location<input name="location" defaultValue={creatingNew ? '' : (gym?.location ?? '')} placeholder="Neighborhood or venue" maxLength={160} /></label>
          <button className="gf-btn gf-btn--primary" disabled={busy}>{busy ? 'Saving…' : (creatingNew || !gym) ? 'Create gym' : 'Save gym'}</button>
        </form>}
        {message && <p role="status">{message}</p>}
      </>
    )}
    {showMembers && gym && (
      view === 'members' ? (
        <div className="gf-gym-members gf-gym-members--open">
          <div className="gf-gym-title">
            <div>
              <span className="gf-eyebrow">DIRECTORY</span>
              <h2>Joined members</h2>
            </div>
            <span className="gf-inline-tag gf-num">{members.filter((member) => member.active).length} active</span>
          </div>
          {memberList}
        </div>
      ) : (
        <details className="gf-gym-members"><summary>Members <span>{members.filter((member) => member.active).length} active</span></summary>
          {memberList}
        </details>
      )
    )}
    {view === 'members' && !gym && (
      <div className="gf-row-actions" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <p className="gf-card-sub">Create your gym in Settings to manage joined members.</p>
        <button
          type="button"
          className="gf-btn gf-btn--secondary gf-btn--sm"
          onClick={() => window.dispatchEvent(new CustomEvent('gymflow:owner-section', { detail: 'settings' }))}
        >
          <SettingsIcon size={15} />
          <span>Open Settings</span>
        </button>
      </div>
    )}
  </section>;
}
