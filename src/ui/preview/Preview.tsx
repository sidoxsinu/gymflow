import { useState } from 'react';
import { MemberView } from '../MemberView.js';
import { OwnerView } from '../OwnerView.js';
import type { MemberViewProps, OwnerViewProps } from '../../../shared/views.js';

/** Dev-only visual harness. No network writes, tokens, real media, or production route. */
export default function Preview() {
  const [action, setAction] = useState('No action invoked');
  const owner: OwnerViewProps = {
    gymName: 'Synthetic UI preview', mode: 'simulated', connection: 'offline',
    machines: [], cameras: [], utilization: [], events: [], setup: null, error: null,
    onAddCamera: () => setAction('Add camera requested'), onRemoveCamera: (id) => setAction(`Remove camera ${id}`),
    onEditZones: (id) => setAction(`Edit zones ${id}`), onSelectEquipment: (id) => setAction(`Selected ${id}`),
    onManualReport: (id, status) => setAction(`Manual report ${id}: ${status}`), onReset: () => setAction('Reset requested'),
  };
  const member: MemberViewProps = {
    gymName: 'Synthetic UI preview', mode: 'simulated', connection: 'offline',
    machines: [], plan: null, templates: [], recommendation: null, error: null, nowMs: Date.now(),
    onCreatePlan: (input) => setAction(`Create plan ${input.templateId}`),
    onApplyReroute: (id) => setAction(`Apply reroute ${id}`), onStart: (id) => setAction(`Start ${id}`),
    onComplete: (id) => setAction(`Complete ${id}`), onLock: (id, locked) => setAction(`Lock ${id}: ${locked}`),
  };
  return <main><p className="notice">DEV-ONLY SYNTHETIC UI PREVIEW. No live analyzer or workout engine.</p>
    <OwnerView {...owner} /><MemberView {...member} /><p role="status">Callback log: {action}</p>
  </main>;
}
