import { useState } from 'react';
import type { OwnerViewProps } from '../../../shared/views.js';
import { ownerHeaders } from '../../app/gym-client.js';

export function OwnerAdvice({ machines, utilization, onSelectEquipment }: Pick<OwnerViewProps, 'machines' | 'utilization' | 'onSelectEquipment'>) {
  const [busy, setBusy] = useState(false);
  const [ranking, setRanking] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const choices = machines.flatMap((machine) => {
    const row = utilization.find((item) => item.equipmentId === machine.id);
    const actions: { id: string; equipmentId: string; title: string; evidence: string }[] = [];
    if (machine.status === 'unknown' || machine.conflict) actions.push({ id: `coverage-${machine.id}`, equipmentId: machine.id,
      title: `Check coverage for ${machine.name}`, evidence: `${machine.reason}. Verify the camera angle and calibrated usage zone before relying on availability.` });
    if (row && row.knownSeconds >= 30 && row.occupiedSeconds / row.knownSeconds >= 0.75) actions.push({ id: `demand-${machine.id}`, equipmentId: machine.id,
      title: `Offer an alternative to ${machine.name}`, evidence: `${Math.round(row.occupiedSeconds)} occupied seconds out of ${Math.round(row.knownSeconds)} known seconds in this ${row.mode} session. Help members use another suitable station; observe longer before changing the gym layout.` });
    return actions;
  }).slice(0, 20);
  const ordered = [...choices].sort((left, right) => (ranking.includes(left.id) ? ranking.indexOf(left.id) : 100) - (ranking.includes(right.id) ? ranking.indexOf(right.id) : 100));
  return <section className="gf-card" aria-label="Gym management recommendations"><div className="gf-card-head"><div><h2>What to improve next</h2><p className="gf-card-sub">Actions from measured equipment state. No predictions or inferred member counts.</p></div>
    <button className="gf-btn gf-btn--secondary" disabled={busy || !choices.length} onClick={() => {
      setBusy(true); setMessage(null);
      void fetch('/api/advice', { method: 'POST', signal: AbortSignal.timeout(18000), headers: ownerHeaders(),
        body: JSON.stringify({ kind: 'owner', context: 'Prioritize the most useful gym operations actions from these measured session observations.', choices: choices.map(({ id, title, evidence }) => ({ id, title, evidence })) }) })
        .then(async (response) => { if (!response.ok) throw new Error('Unavailable'); const data = await response.json() as { ids?: unknown };
          if (!Array.isArray(data.ids) || !data.ids.every((id) => typeof id === 'string' && choices.some((choice) => choice.id === id))) throw new Error('Invalid');
          setRanking(data.ids as string[]); setMessage('AI prioritized the measured actions below. Review conditions before acting.'); })
        .catch(() => { setRanking([]); setMessage('AI is unavailable. These local evidence-based recommendations remain usable.'); }).finally(() => setBusy(false));
    }}>{busy ? 'Prioritizing…' : 'Prioritize with AI'}</button></div>
    {message && <p role="status" className="gf-card-sub">{message}</p>}
    {ordered.length ? <ul className="gf-alert-list">{ordered.slice(0, 4).map((choice) => <li className="gf-alert-row" key={choice.id}><div className="gf-alert-body"><strong>{choice.title}</strong><p>{choice.evidence}</p>{ranking.includes(choice.id) && <small>AI-prioritized · measured evidence</small>}</div><button className="gf-btn gf-btn--secondary" onClick={() => onSelectEquipment(choice.equipmentId)}>Review station</button></li>)}</ul>
      : <div className="gf-empty-box gf-empty-box--compact"><p>No action is indicated yet. Keep cameras running to collect session observations.</p></div>}
  </section>;
}
