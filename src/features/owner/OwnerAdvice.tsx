import { useState } from 'react';
import type { OwnerViewProps } from '../../../shared/views.js';
import { ownerHeaders } from '../../app/gym-client.js';
import { BoltIcon, ChevronRightIcon } from '../../ui/icons.js';

export function OwnerAdvice({ machines, utilization, onSelectEquipment }: Pick<OwnerViewProps, 'machines' | 'utilization' | 'onSelectEquipment'>) {
  const [busy, setBusy] = useState(false);
  const [ranking, setRanking] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const choices = machines.flatMap((machine) => {
    const row = utilization.find((item) => item.equipmentId === machine.id);
    const actions: { id: string; equipmentId: string; title: string; evidence: string }[] = [];
    if (machine.status === 'unknown' || machine.conflict) actions.push({ id: `coverage-${machine.id}`, equipmentId: machine.id,
      title: `Check coverage for ${machine.name}`, evidence: `${machine.reason}. Verify camera angle and zone.` });
    if (row && row.knownSeconds >= 30 && row.occupiedSeconds / row.knownSeconds >= 0.75) actions.push({ id: `demand-${machine.id}`, equipmentId: machine.id,
      title: `High demand: ${machine.name}`, evidence: `${Math.round(row.occupiedSeconds)}s busy / ${Math.round(row.knownSeconds)}s known (${row.mode}).` });
    return actions;
  }).slice(0, 20);
  const ordered = [...choices].sort((left, right) => (ranking.includes(left.id) ? ranking.indexOf(left.id) : 100) - (ranking.includes(right.id) ? ranking.indexOf(right.id) : 100));
  return <section className="gf-card" aria-label="Gym management recommendations"><div className="gf-card-head">
    <div className="gf-card-title-group">
      <span className="gf-icon-badge" aria-hidden="true"><BoltIcon size={17} /></span>
      <div><h2>Next Actions</h2><p className="gf-card-sub">From measured station status</p></div>
    </div>
    <button
      type="button"
      className="gf-btn gf-btn--secondary gf-btn--compact"
      disabled={busy || !choices.length}
      title={!choices.length ? 'Unlocks once station coverage or demand triggers appear' : undefined}
      onClick={() => {
        setBusy(true); setMessage(null);
        void fetch('/api/advice', { method: 'POST', signal: AbortSignal.timeout(18000), headers: ownerHeaders(),
          body: JSON.stringify({ kind: 'owner', context: 'Prioritize the most useful gym operations actions from these measured session observations.', choices: choices.map(({ id, title, evidence }) => ({ id, title, evidence })) }) })
          .then(async (response) => { if (!response.ok) throw new Error('Unavailable'); const data = await response.json() as { ids?: unknown };
            if (!Array.isArray(data.ids) || !data.ids.every((id) => typeof id === 'string' && choices.some((choice) => choice.id === id))) throw new Error('Invalid');
            setRanking(data.ids as string[]); setMessage('AI prioritized by measured evidence.'); })
          .catch(() => { setRanking([]); setMessage('AI unavailable; local evidence actions remain ready.'); }).finally(() => setBusy(false));
      }}>
      <BoltIcon size={14} />
      <span>{busy ? 'Prioritizing…' : 'Prioritize with AI'}</span>
    </button></div>
    {message && <p role="status" className="gf-card-sub">{message}</p>}
    {ordered.length ? <ul className="gf-alert-list">{ordered.slice(0, 4).map((choice) => <li className="gf-alert-row" key={choice.id}><div className="gf-alert-body"><strong>{choice.title}</strong><p>{choice.evidence}</p>{ranking.includes(choice.id) && <small>AI-prioritized · measured evidence</small>}</div><button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={() => onSelectEquipment(choice.equipmentId)}><span>Review</span><ChevronRightIcon size={14} /></button></li>)}</ul>
      : <div className="gf-empty-box gf-empty-box--compact"><p className="gf-empty-title">No actions needed</p><p className="gf-empty-desc">Start a camera to monitor stations.</p></div>}
  </section>;
}
