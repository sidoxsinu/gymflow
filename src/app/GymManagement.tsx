import { useEffect, useState } from 'react';
import type { Gym, GymMember } from '../../shared/gym.js';
import { gymInputSchema, gymSchema, memberSchema } from '../../shared/gym.js';
import { gymRequest, localHeaders } from './gym-client.js';
import './gym.css';

export function GymManagement({ gym, onSave }: { gym: Gym | null; onSave: (gym: Gym) => void }) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [members, setMembers] = useState<GymMember[]>([]);
  const [busy, setBusy] = useState(false);
  const [integrations, setIntegrations] = useState<{ supabase?: { configured: boolean; connected: boolean; urlHost: string | null }; openai?: { visionEnabled: boolean; workoutEnabled: boolean }; exerciseDb?: { provider: string } } | null>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const data = await gymRequest('/members', { headers: localHeaders });
        if (active) setMembers(memberSchema.array().parse(data.members));
      } catch { /* Member list retries while the local server reconnects. */ }
    }
    void fetch('/api/integrations', { cache: 'no-store' })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => { if (active && data) setIntegrations(data as typeof integrations); })
      .catch(() => {});
    void refresh(); const timer = setInterval(() => { void refresh(); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  return <section className="gf-gym-panel" id="gf-gym-management" aria-label="Gym management">
    <div className="gf-gym-title"><div><span className="gf-eyebrow">YOUR GYM</span><h2>{gym?.name ?? 'Make this gym yours'}</h2><p>{gym?.location || 'Set up once. Share one QR code. Start moving.'}</p></div>
      {gym && <button className="gf-btn gf-btn--secondary" onClick={() => setEditing(!editing)}>{editing ? 'Cancel editing' : 'Edit gym'}</button>}</div>
    {(!gym || editing) && <form className="gf-gym-form" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      const input = gymInputSchema.safeParse({ name: form.get('name'), location: form.get('location') });
      if (!input.success) { setMessage('Enter a gym name.'); return; }
      setBusy(true); void gymRequest('/gym', { method: 'PUT', headers: localHeaders, body: JSON.stringify(input.data) }).then((data) => {
        onSave(gymSchema.parse(data.gym)); setEditing(false); setMessage('Gym saved. Your unique joining QR is ready below.');
      }).catch((error: Error) => setMessage(error.message)).finally(() => setBusy(false));
    }}>
      <label>Gym name<input name="name" defaultValue={gym?.name ?? ''} placeholder="Your gym name" required maxLength={120} /></label>
      <label>Location<input name="location" defaultValue={gym?.location ?? ''} placeholder="Neighbourhood or venue" maxLength={160} /></label>
      <button className="gf-btn gf-btn--primary" disabled={busy}>{busy ? 'Saving…' : gym ? 'Save gym' : 'Create gym'}</button>
    </form>}
    {message && <p role="status">{message}</p>}
    {integrations && <p className="gf-hint" style={{ marginTop: 10 }}>
      {integrations.supabase?.connected ? `Cloud database: Supabase connected (${integrations.supabase.urlHost})` : integrations.supabase?.configured ? `Cloud database: Supabase offline fallback (${integrations.supabase.urlHost})` : 'Cloud database: Local storage mode (set SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY in .env to sync)'}
      {integrations.openai?.visionEnabled || integrations.openai?.workoutEnabled ? ' · AI: OpenAI ready' : ''}
      {integrations.exerciseDb?.provider ? ` · Exercises: ${integrations.exerciseDb.provider}` : ''}
    </p>}
    {gym && <details className="gf-gym-members"><summary>Members <span>{members.filter((member) => member.active).length} active</span></summary>
      <p>Members appear here after joining. Profiles are stored on this Mac; workout logs stay on each member’s device.</p>
      {members.length === 0 ? <p>No members yet. Share your joining QR below.</p> : members.map((member) => <div className="gf-member-row" key={member.id}>
        <div><strong>{member.profile.displayName}</strong><p>{member.profile.goal} · {member.profile.level} · {member.profile.timeBudgetMinutes} min · {member.active ? 'Active' : 'Paused'}</p></div>
        <button className="gf-btn gf-btn--secondary" disabled={busy} onClick={() => {
          setBusy(true); void gymRequest(`/members/${member.id}`, { method: 'PATCH', headers: localHeaders, body: JSON.stringify({ active: !member.active }) })
            .then((data) => setMembers(memberSchema.array().parse(data.members))).catch((error: Error) => setMessage(error.message)).finally(() => setBusy(false));
        }}>{member.active ? 'Pause membership' : 'Reactivate'}</button>
      </div>)}
    </details>}
  </section>;
}
