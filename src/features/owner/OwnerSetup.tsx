import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Equipment, Zone } from '../../../shared/domain.js';
import { rectSchema } from '../../../shared/domain.js';
import type { Mode } from '../../../shared/api.js';
import type { OwnerSession } from './session.js';
import { LocalRecorder } from './LocalRecorder.js';
import { EquipmentAssist } from './EquipmentAssist.js';
import { CameraIcon, CheckIcon, EquipmentGlyph, LayersIcon, SlidersIcon, SmartphoneIcon, XIcon } from '../../ui/icons.js';
import { playUiSound } from '../../ui/sounds.js';

function fields(event: FormEvent<HTMLFormElement>) { event.preventDefault(); return new FormData(event.currentTarget); }
export function OwnerSetup({ session }: { session: OwnerSession }) {
  const [slot, setSlot] = useState('');
  const [device, setDevice] = useState('');
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [cameraPair, setCameraPair] = useState<{ pairUrl: string; qrSvgUrl: string } | null>(null);
  const [cameraPairBusy, setCameraPairBusy] = useState(false);
  const [cameraPairError, setCameraPairError] = useState<string | null>(null);
  const [showCctvInfo, setShowCctvInfo] = useState(false);
  const [showAddEquipment, setShowAddEquipment] = useState(false);
  const [dialogCameraId, setDialogCameraId] = useState<string | null>(null);
  const [equipmentChoice, setEquipmentChoice] = useState('new');
  const [newEquipmentName, setNewEquipmentName] = useState('');
  const [newEquipmentLocation, setNewEquipmentLocation] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const addEquipmentDialogRef = useRef<HTMLDialogElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const pressedOutsideRef = useRef(false);
  const selected = session.selectedCameraId;
  function setSelection(id: string) { session.selectedCameraId = id || null; session.notify(); }
  useEffect(() => {
    const handleAddEquipment = (event: Event) => {
      const cameraId = (event as CustomEvent<unknown>).detail;
      const resolvedCameraId = typeof cameraId === 'string'
        ? cameraId
        : (session.selectedCameraId ?? session.config.cameras[0]?.id ?? null);
      if (resolvedCameraId) session.selectedCameraId = resolvedCameraId;
      setDialogCameraId(resolvedCameraId);
      setEquipmentChoice('new');
      setNewEquipmentName('');
      setNewEquipmentLocation('');
      setDialogError(null);
      setShowAddEquipment(true);
      session.notify();
    };
    window.addEventListener('gymflow:add-equipment', handleAddEquipment);
    return () => window.removeEventListener('gymflow:add-equipment', handleAddEquipment);
  }, [session]);
  useEffect(() => {
    const dialog = addEquipmentDialogRef.current;
    if (!dialog) return;
    if (showAddEquipment) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      }
      requestAnimationFrame(() => nameInputRef.current?.focus());
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [showAddEquipment]);
  useEffect(() => {
    if (session.error?.toLowerCase().includes('timed out')) playUiSound('warning');
  }, [session.error]);
  function submitAddEquipment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (equipmentChoice === 'new') {
      const trimmed = newEquipmentName.trim();
      if (!trimmed) { setDialogError('Enter an equipment name first.'); return; }
      const id = `M-${crypto.randomUUID()}`;
      const location = newEquipmentLocation.trim();
      const equipment: Equipment = { id, name: trimmed, category: 'strength', ...(location ? { location } : {}) };
      session.updateConfig({ ...session.config, equipment: [...session.config.equipment, equipment] });
      if (!session.config.equipment.some((item) => item.id === id)) {
        setDialogError(session.error ?? 'Could not add equipment. Check the name and try again.');
        return;
      }
      session.selectedEquipmentId = id;
    } else {
      session.selectedEquipmentId = equipmentChoice;
    }
    if (dialogCameraId) session.selectedCameraId = dialogCameraId;
    setDialogError(null);
    setShowAddEquipment(false);
    session.notify();
  }
  function requestCameraPair() {
    setLocalError(null);
    setCameraPairError(null);
    setCameraPairBusy(true);
    void fetch('/api/local/camera-pair', { method: 'POST', headers: session.getAnalyzerHeaders() })
      .then(async (res) => {
        if (!res.ok) {
          const payload = await res.json().catch(() => null) as { error?: string } | null;
          throw new Error(payload?.error || 'Connect as gym owner first to pair another device.');
        }
        setCameraPair(await res.json() as { pairUrl: string; qrSvgUrl: string });
      })
      .catch((err: Error) => {
        setCameraPairError(err.message);
        setLocalError(err.message);
      })
      .finally(() => setCameraPairBusy(false));
  }
  const cameraReady = session.config.cameras.length > 0;
  const equipmentReady = session.config.equipment.length > 0;
  const cameraSetupReady = cameraReady && equipmentReady;
  const zonesReady = session.config.zones.length > 0;
  const inviteReady = session.memberUrls.length > 0 && session.config.gymName !== 'Your gym';
  const openSection = (detail: 'cameras' | 'members') => window.dispatchEvent(new CustomEvent('gymflow:owner-section', { detail }));
  const setupActive = session.cameras.size > 0 && session.publishing;
  const setupReady = session.publishing;
  return <div className="gf-owner-setup">
    <section className="gf-guided-setup" aria-labelledby="gf-guided-setup-title">
      <div className="gf-setup-heading">
        <div><h2 id="gf-guided-setup-title">Set up your gym</h2></div>
        <div className="gf-row-actions">
          <span className={`gf-setup-status ${setupActive || setupReady ? 'is-ready' : ''}`} role="status">{setupActive ? 'Monitoring' : setupReady ? 'Ready' : 'Not started'}</span>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={() => { session.setupOpen = !session.setupOpen; session.notify(); }}>
            <SlidersIcon size={14} />
            <span>{session.setupOpen ? 'Close setup' : 'Open setup'}</span>
          </button>
        </div>
      </div>
      <div className="gf-guided-steps">
        <button type="button" className={`gf-guided-step ${cameraSetupReady ? 'is-done' : 'is-current'}`} onClick={() => { session.setupOpen = true; session.notify(); if (session.cameras.size === 0) void session.startLiveCamera(); }}><span className="gf-guided-number">{cameraSetupReady ? <CheckIcon size={13} /> : '1'}</span><span><strong>Add camera</strong><small>{cameraSetupReady ? `${session.config.cameras.length} view${session.config.cameras.length === 1 ? '' : 's'} · ${session.config.equipment.length} station${session.config.equipment.length === 1 ? '' : 's'}` : 'Webcam, CCTV, or phone'}</small></span></button>
        <button type="button" className={`gf-guided-step ${zonesReady ? 'is-done' : 'is-current'}`} onClick={() => { session.setupOpen = true; if (session.config.cameras[0]) session.selectedCameraId = session.config.cameras[0].id; session.notify(); openSection('cameras'); }}><span className="gf-guided-number">{zonesReady ? <CheckIcon size={13} /> : '2'}</span><span><strong>Map zones</strong><small>{zonesReady ? `${session.config.zones.length} ready` : 'Draw over each station'}</small></span></button>
        <button type="button" className={`gf-guided-step ${inviteReady ? 'is-done' : 'is-current'}`} onClick={() => { openSection('members'); }}><span className="gf-guided-number">{inviteReady ? <CheckIcon size={13} /> : '3'}</span><span><strong>Invite members</strong><small>{inviteReady ? 'QR ready' : 'Share member QR'}</small></span></button>
      </div>
    </section>
    {session.authRequired && !session.authorized && <p role="alert">Sign in to continue. <button type="button" onClick={() => window.location.reload()}>Sign in</button></p>}
    {session.setupOpen && <>
      {(session.error || localError || session.storageWarning) && <p role="alert">{localError ?? session.error ?? session.storageWarning}</p>}
      <section className="gf-simple-camera-setup" aria-labelledby="gf-simple-camera-title">
        <div className="gf-setup-heading"><div><h3 id="gf-simple-camera-title">Add a camera</h3><p className="gf-card-sub">Video stays local on this device.</p></div><span className={`gf-setup-status ${session.cameras.size > 0 ? 'is-ready' : ''}`}>{session.cameras.size > 0 ? 'Connected' : 'Not connected'}</span></div>
        <div className="gf-camera-choice-grid" aria-label="Camera choices">
          <article className="gf-camera-choice">
            <div className="gf-camera-choice-head">
              <span className="gf-icon-badge" aria-hidden="true"><CameraIcon size={16} /></span>
              <div><strong>Device camera</strong><p>Built-in or USB camera.</p></div>
            </div>
            {session.cameras.size === 0
              ? <button type="button" className="gf-btn gf-btn--primary" disabled={session.busy} onClick={() => { void session.startLiveCamera(); }}>{session.busy ? 'Connecting…' : 'Connect camera'}</button>
              : <span className="gf-setup-status is-ready">Connected</span>}
          </article>
          <article className="gf-camera-choice">
            <div className="gf-camera-choice-head">
              <span className="gf-icon-badge" aria-hidden="true"><LayersIcon size={16} /></span>
              <div><strong>CCTV stream</strong><p>Existing gym camera feed.</p></div>
            </div>
            <button type="button" className="gf-btn gf-btn--secondary" onClick={() => setShowCctvInfo((value) => !value)}>
              <SlidersIcon size={14} />
              <span>{showCctvInfo ? 'Hide details' : 'Configure stream'}</span>
            </button>
            {showCctvInfo && <div className="gf-camera-choice__details" role="note"><strong>Stream checklist</strong><ul><li>Camera name</li><li>HTTPS or HLS stream URL</li><li>Bridge RTSP / ONVIF locally</li></ul></div>}
          </article>
          <article className="gf-camera-choice">
            <div className="gf-camera-choice-head">
              <span className="gf-icon-badge" aria-hidden="true"><SmartphoneIcon size={16} /></span>
              <div><strong>Pair phone</strong><p>Use a phone or tablet via QR.</p></div>
            </div>
            <button type="button" className="gf-btn gf-btn--secondary" disabled={cameraPairBusy} onClick={requestCameraPair}>{cameraPairBusy ? 'Creating QR…' : 'Show pairing QR'}</button>
            {cameraPairError && <p role="alert" className="gf-hint" style={{ color: 'var(--occupied)', margin: 0 }}>{cameraPairError}</p>}
          </article>
        </div>
        {cameraPair && <div className="gf-member-pairing gf-camera-pairing" style={{ marginTop: 12 }}>
          <div><strong>Scan with the other device</strong><p className="gf-hint">Keep this page open while the paired device sends live station status.</p><p><a href={cameraPair.pairUrl} target="_blank" rel="noreferrer">Open pairing link</a></p></div>
          <img width="144" height="144" src={cameraPair.qrSvgUrl} alt="Scan to pair another device" />
        </div>}
        {session.config.cameras.length > 0 && <div className="gf-form-row gf-camera-equipment-picker">
          <label>Camera view<select value={selected ?? session.config.cameras[0]?.id ?? ''} onChange={(event) => setSelection(event.target.value)}>{session.config.cameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name}</option>)}</select></label>
          <label>Station to map<select value={session.selectedEquipmentId ?? ''} onChange={(event) => { session.selectedEquipmentId = event.target.value || null; session.notify(); }}><option value="">Select a station</option>{session.config.equipment.map((equipment) => <option key={equipment.id} value={equipment.id}>{equipment.name}</option>)}</select></label>
          {selected && session.cameras.has(selected) && <><span className="gf-hint">Choose a station, then draw its zone.</span><button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={() => openSection('cameras')}>Map zones</button></>}
        </div>}
        <EquipmentAssist session={session} />
        {session.config.equipment.length > 0 && <div className="gf-quick-equipment" aria-label="Choose a station to map"><strong>Station</strong><div className="gf-quick-equipment__list">{session.config.equipment.map((equipment) => <button key={equipment.id} type="button" className={session.selectedEquipmentId === equipment.id ? 'is-selected' : ''} onClick={() => { session.selectedEquipmentId = equipment.id; session.notify(); }}><EquipmentGlyph name={equipment.name} size={14} /><span>{equipment.name}</span></button>)}</div></div>}
      </section>
      <details className="gf-advanced-setup"><summary>More setup options</summary>
      <details><summary>Sync &amp; workspace reset</summary><p>Live sync reconnects automatically when this page is open.</p>
        {session.publishing && <button type="button" onClick={() => session.disconnect()}>Pause live sync</button>}
        <div style={{ marginTop: 10 }}><InlineConfirm label="Clear local workspace" consequence="Stop all sources and clear this device's equipment, zones and session metrics?" onConfirm={() => session.reset()} /></div></details>
      <details className="gf-advanced-tools"><summary>Advanced source controls</summary>
        <label>Evidence mode<select value={session.mode} onChange={(event) => session.setMode(event.target.value as Mode)}>
          <option value="live">LIVE — recorded feeds excluded</option><option value="recorded">RECORDED — live feeds excluded</option><option value="mixed-demo">MIXED DEMO — non-contemporaneous sources</option>
        </select></label>
        {session.mode === 'mixed-demo' && <p role="status">MIXED DEMO: live and prerecorded views are not simultaneous. This mode demonstrates ID merging, not live effectiveness.</p>}
      </details>
      <fieldset><legend>Camera sources</legend>
        <div className="gf-form-row"><button type="button" disabled={session.busy} onClick={() => { void session.refreshDevices(); }}>Refresh camera list</button>
          <button type="button" onClick={() => { void session.ensureDetector(); }}>Load / retry person detector</button></div>
        <form onSubmit={(event) => { event.preventDefault(); setLocalError(null); void session.startLiveCamera(slot, name, device); }}>
          <div className="gf-form-row">
            <label>Camera slot<select value={slot} onChange={(event) => { setSlot(event.target.value); setName(session.config.cameras.find((item) => item.id === event.target.value)?.name ?? ''); }}>
              <option value="">New camera slot</option>{session.config.cameras.filter((item) => !session.cameras.has(item.id)).map((item) => <option key={item.id} value={item.id}>{item.name} (reconnect saved mappings)</option>)}
            </select></label>
            <label>Source name<input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} placeholder="Front camera" /></label>
            <label>Local video device<select value={device} onChange={(event) => setDevice(event.target.value)}><option value="">Select camera</option>{session.devices.map((item, index) => <option key={item.deviceId} value={item.deviceId}>{item.label || `Camera ${index + 1}`}</option>)}</select></label>
            <button type="submit" disabled={session.busy}>Start live camera</button>
          </div>
        </form>
        <div className="gf-form-row">
          <label>Consented local recording<input type="file" accept="video/*" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
          <button type="button" disabled={session.busy || !file} onClick={() => { if (file) void session.addCamera(slot, name || 'Prerecorded view', { file }); }}>Start RECORDED fallback</button>
        </div>
        <p className="gf-hint">Recordings stay on this device. Choose RECORDED mode to use recorded evidence.</p>
        <details style={{ marginTop: 8 }}><summary>Source recovery</summary>
          <p className="gf-hint">Reconnect a saved device or use the recorded fallback only when the live camera is unavailable. Recorded footage is always labeled RECORDED.</p>
        </details>
        {session.config.cameras.map((camera) => {
          const runtime = session.cameras.get(camera.id);
          return <div key={camera.id} className="gf-source-controls"><strong>{camera.name}</strong> <span>{camera.mode.toUpperCase()} · {runtime?.health ?? 'offline'}</span>
            {runtime?.error && <p role="alert">{runtime.error}</p>}
            {runtime && <><label><input type="checkbox" checked={runtime.obstructed} onChange={(event) => session.setObstructed(camera.id, event.target.checked)} />View obstructed / unreliable</label>
              {runtime.mode === 'recorded' && <button type="button" onClick={() => { if (runtime.video.paused) void runtime.video.play().catch(() => { session.error = 'Playback failed; choose another recording'; session.notify(); }); else runtime.video.pause(); }}>{runtime.video.paused ? 'Play recording' : 'Pause recording'}</button>}
              <button type="button" onClick={() => session.stopCamera(camera.id)}>Stop source</button></>}
            {runtime?.mode === 'live' && <LocalRecorder video={runtime.video} onRecorded={setFile} />}
            <button type="button" onClick={() => { setSelection(camera.id); session.selectedEquipmentId ??= session.config.equipment[0]?.id ?? null; }}>Map zones</button>
            <InlineConfirm label="Remove slot" consequence={`Remove ${camera.name} and its zone mappings? This also stops its camera.`} onConfirm={() => session.removeCameraSlot(camera.id)} />
          </div>;
        })}
      </fieldset>
      <fieldset><legend>Equipment registry</legend>
        {session.config.equipment.map((equipment) => <EquipmentRow key={equipment.id} equipment={equipment} session={session} />)}
        <form className="gf-form-row" onSubmit={(event) => {
          const form = event.currentTarget; const data = fields(event);
          const equipment: Equipment = { id: `M-${crypto.randomUUID()}`, name: String(data.get('name') ?? '').trim(), category: 'strength', location: String(data.get('location') ?? '').trim() };
          if (!equipment.name) return;
          session.updateConfig({ ...session.config, equipment: [...session.config.equipment, equipment] }); form.reset();
        }}><label>New equipment name<input name="name" required maxLength={120} /></label><label>Location<input name="location" maxLength={120} /></label><button type="submit">Add equipment</button></form>
      </fieldset>
      <fieldset><legend>Zone mapping</legend>
        <div className="gf-form-row"><label>Camera to map<select value={selected ?? ''} onChange={(event) => setSelection(event.target.value)}><option value="">Select camera</option>{session.config.cameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name}</option>)}</select></label>
          <label>Equipment for drawing<select value={session.selectedEquipmentId ?? ''} onChange={(event) => { session.selectedEquipmentId = event.target.value || null; session.notify(); }}><option value="">Select equipment</option>{session.config.equipment.map((equipment) => <option key={equipment.id} value={equipment.id}>{equipment.name}</option>)}</select></label></div>
        <p className="gf-hint">Draw directly over the selected camera preview. Use the same equipment ID across distinct camera views. Zones should cover actual use, not corridors. Flag obstruction instead of treating it as empty.</p>
        {session.config.zones.filter((zone) => zone.cameraId === selected).map((zone) => <ZoneRow key={`${zone.id}-${JSON.stringify(zone.rect)}`} zone={zone} session={session} />)}
        {selected && session.selectedEquipmentId && <button type="button" onClick={() => session.saveZone({ id: `Z-${crypto.randomUUID()}`, cameraId: selected, equipmentId: session.selectedEquipmentId!, rect: { x: 0.1, y: 0.1, w: 0.3, h: 0.5 }, enabled: true })}>Add rectangle using numeric fields</button>}
      </fieldset>
      </details>
    </>}
    <dialog
      ref={addEquipmentDialogRef}
      className="gf-equipment-dialog"
      aria-labelledby="gf-add-equipment-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => { setShowAddEquipment(false); setDialogError(null); }}
      onPointerDown={(event) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
        const rect = event.currentTarget.getBoundingClientRect();
        pressedOutsideRef.current = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      }}
      onPointerUp={(event) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
        if (pressedOutsideRef.current && outside) { setShowAddEquipment(false); setDialogError(null); }
        pressedOutsideRef.current = false;
      }}
    >
      <form className="gf-equipment-dialog__form" onSubmit={submitAddEquipment}>
        <div className="gf-setup-heading">
          <div>
            <h1 id="gf-add-equipment-title">Add equipment</h1>
            <p className="gf-hint">
              {dialogCameraId
                ? `Camera: ${session.config.cameras.find((item) => item.id === dialogCameraId)?.name ?? dialogCameraId}. `
                : ''}
              Add or pick a station, then drag over it on the camera preview.
            </p>
          </div>
          <button type="button" className="gf-circle-icon-btn gf-circle-icon-btn--sm" aria-label="Close" onClick={() => { setShowAddEquipment(false); setDialogError(null); }}><XIcon size={16} /></button>
        </div>
        <label>
          Station
          <select value={equipmentChoice} onChange={(event) => { setEquipmentChoice(event.target.value); setDialogError(null); }}>
            <option value="new">New equipment</option>
            {session.config.equipment.map((equipment) => <option key={equipment.id} value={equipment.id}>{equipment.name}</option>)}
          </select>
        </label>
        {equipmentChoice === 'new' && (
          <>
            <label>
              Equipment name
              <input
                ref={nameInputRef}
                autoFocus
                value={newEquipmentName}
                onChange={(event) => setNewEquipmentName(event.target.value)}
                placeholder="e.g. Squat rack"
                maxLength={120}
              />
            </label>
            <label>
              Location (optional)
              <input
                value={newEquipmentLocation}
                onChange={(event) => setNewEquipmentLocation(event.target.value)}
                placeholder="e.g. Zone D"
                maxLength={120}
              />
            </label>
          </>
        )}
        {dialogError && <p className="gf-auth-error" role="alert">{dialogError}</p>}
        <div className="gf-equipment-dialog__actions">
          <button type="button" className="gf-btn gf-btn--secondary" onClick={() => { setShowAddEquipment(false); setDialogError(null); }}>Cancel</button>
          <button type="submit" className="gf-btn gf-btn--primary">{equipmentChoice === 'new' ? 'Add and draw zone' : 'Use and draw zone'}</button>
        </div>
      </form>
    </dialog>
  </div>;
}
function InlineConfirm({ label, consequence, onConfirm }: { label: string; consequence: string; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return confirming ? <span role="group" aria-label={label}>
    <span role="status">{consequence} </span>
    <button type="button" onClick={() => { setConfirming(false); onConfirm(); }}>Confirm</button>{' '}
    <button type="button" onClick={() => setConfirming(false)}>Cancel</button>
  </span> : <button type="button" onClick={() => setConfirming(true)}>{label}</button>;
}
function EquipmentRow({ equipment, session }: { equipment: Equipment; session: OwnerSession }) {
  return <form className="gf-equipment-edit" onSubmit={(event) => {
    const data = fields(event);
    session.updateConfig({ ...session.config, equipment: session.config.equipment.map((item) => item.id === equipment.id ? { ...item, name: String(data.get('name')).trim(), location: String(data.get('location')).trim() } : item) });
  }}><div className="gf-form-row">
    <label>Name<input name="name" defaultValue={equipment.name} required maxLength={120} /></label><label>Location<input name="location" defaultValue={equipment.location ?? ''} maxLength={120} /></label>
    <button type="submit">Save</button><InlineConfirm label="Remove" consequence={`Remove ${equipment.name} and all its linked camera zones?`} onConfirm={() => {
      session.updateConfig({ ...session.config, equipment: session.config.equipment.filter((item) => item.id !== equipment.id), zones: session.config.zones.filter((zone) => zone.equipmentId !== equipment.id) });
    }} />
    <button type="button" disabled={!session.publishing} onClick={() => session.report(equipment.id, 'available')}>Report available · 2 min</button>
    <button type="button" disabled={!session.publishing} onClick={() => session.report(equipment.id, 'occupied')}>Report occupied · 2 min</button>
    <button type="button" onClick={() => session.clearReport(equipment.id)}>Clear report</button>
  </div></form>;
}
function ZoneRow({ zone, session }: { zone: Zone; session: OwnerSession }) {
  const [error, setError] = useState<string | null>(null);
  const other = session.config.zones.some((item) => item.id !== zone.id && item.cameraId === zone.cameraId && item.equipmentId !== zone.equipmentId
    && Math.max(item.rect.x, zone.rect.x) < Math.min(item.rect.x + item.rect.w, zone.rect.x + zone.rect.w)
    && Math.max(item.rect.y, zone.rect.y) < Math.min(item.rect.y + item.rect.h, zone.rect.y + zone.rect.h));
  return <form onSubmit={(event) => {
    const data = fields(event); const parsed = rectSchema.safeParse(Object.fromEntries(['x', 'y', 'w', 'h'].map((key) => [key, Number(data.get(key))])));
    if (!parsed.success) { setError('Rectangle must fit within 0–1 normalized frame coordinates.'); return; }
    setError(null); session.saveZone({ ...zone, equipmentId: String(data.get('equipment')), enabled: data.get('enabled') === 'on', rect: parsed.data });
  }} className="gf-zone-edit"><div className="gf-form-row">
    <label>Equipment<select name="equipment" defaultValue={zone.equipmentId}>{session.config.equipment.map((equipment) => <option key={equipment.id} value={equipment.id}>{equipment.name}</option>)}</select></label>
    {(['x', 'y', 'w', 'h'] as const).map((key) => <label key={key}>{key.toUpperCase()}<input name={key} aria-label={`${zone.id} ${key}`} type="number" min={key === 'w' || key === 'h' ? 0.01 : 0} max={1} step={0.01} defaultValue={Number(zone.rect[key].toFixed(3))} required /></label>)}
    <label><input name="enabled" type="checkbox" defaultChecked={zone.enabled} />Reliable calibrated zone</label><button type="submit">Save zone</button>
    <button type="button" onClick={() => session.updateConfig({ ...session.config, zones: session.config.zones.filter((item) => item.id !== zone.id) })}>Delete zone</button>
  </div>{other && <p className="gf-hint">Warning: this rectangle overlaps another equipment zone. Check calibration to avoid counting the same person as two machines.</p>}{error && <p role="alert">{error}</p>}</form>;
}
