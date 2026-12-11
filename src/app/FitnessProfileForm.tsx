import { useState } from 'react';
import { fitnessProfileSchema } from '../../shared/gym.js';
import type { FitnessProfile } from '../../shared/gym.js';
import type { PublicMachine } from '../../shared/api.js';
import './gym.css';

export const defaultProfile: FitnessProfile = { displayName: '', goal: 'fitness', level: 'beginner', preferredEquipmentIds: [], timeBudgetMinutes: 30 };
export function FitnessProfileForm({ profile = defaultProfile, machines, onSave, submitLabel = 'Save profile' }: {
  profile?: FitnessProfile; machines: PublicMachine[]; onSave: (profile: FitnessProfile) => Promise<void>; submitLabel?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  return <form className="gf-gym-form gf-fitness-form" onSubmit={(event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const parsed = fitnessProfileSchema.safeParse({ displayName: form.get('displayName'), goal: form.get('goal'), level: form.get('level'),
      timeBudgetMinutes: Number(form.get('timeBudgetMinutes')), preferredEquipmentIds: form.getAll('equipment') });
    if (!parsed.success) { setMessage('Enter a name and a time budget between 5 and 240 minutes.'); return; }
    setBusy(true); setMessage(''); void onSave(parsed.data).then(() => setMessage('Profile saved. Your preferences will shape your next plan.'))
      .catch((error: Error) => setMessage(error.message)).finally(() => setBusy(false));
  }}>
    <label htmlFor="gf-member-name">Your name<input id="gf-member-name" name="displayName" autoComplete="given-name" enterKeyHint="next" defaultValue={profile.displayName} placeholder="What should we call you?" maxLength={60} required /></label>
    <label htmlFor="gf-member-goal">Your goal<select id="gf-member-goal" name="goal" defaultValue={profile.goal}><option value="fitness">General fitness</option><option value="strength">Build strength</option><option value="mobility">Move more comfortably</option></select></label>
    <label htmlFor="gf-member-level">Experience<select id="gf-member-level" name="level" defaultValue={profile.level}><option value="beginner">Starting out</option><option value="intermediate">Regular training</option><option value="advanced">Experienced</option></select></label>
    <label htmlFor="gf-member-budget">Time available (minutes)<input id="gf-member-budget" name="timeBudgetMinutes" type="number" min="5" max="240" step="1" enterKeyHint="done" defaultValue={profile.timeBudgetMinutes} required /></label>
    {machines.length > 0 && <fieldset><legend>Favourite equipment <small>Optional — leave blank for all</small></legend><div className="gf-equipment-choices">{machines.map((machine) => <label key={machine.id}><input type="checkbox" name="equipment" value={machine.id} defaultChecked={profile.preferredEquipmentIds.includes(machine.id)} />{machine.name}</label>)}</div></fieldset>}
    <p className="gf-form-note">No password or camera needed.</p>
    <button className="gf-btn gf-btn--primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
    {message && <p role="status">{message}</p>}
  </form>;
}
