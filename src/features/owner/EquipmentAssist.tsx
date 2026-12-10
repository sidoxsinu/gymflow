import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { rectSchema } from '../../../shared/domain.js';
import type { Rect } from '../../../shared/domain.js';
import type { OwnerSession } from './session.js';

const safeText = z.string().trim().min(1).max(120).refine((value) => !/[<>]/.test(value) && [...value].every((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127));
const suggestionSchema = z.object({
  name: safeText,
  category: z.enum(['strength', 'cardio', 'accessory']),
  locationHint: safeText.max(60).optional(),
  suggestedZone: rectSchema.optional(),
});
type Suggestion = z.infer<typeof suggestionSchema>;
type Draft = Suggestion & { id: string; source: 'manual' | 'AI'; equipmentId: string };
const presets: Suggestion[] = [
  { name: 'Bench press', category: 'strength' }, { name: 'Leg press', category: 'strength' },
  { name: 'Lat pulldown', category: 'strength' }, { name: 'Cable row', category: 'strength' },
  { name: 'Dumbbell station', category: 'strength' }, { name: 'Treadmill', category: 'cardio' },
];
const visionConsentKey = 'gymflow.owner.vision-consent.v1';

function readVisionConsent() {
  try { return localStorage.getItem(visionConsentKey) === 'yes'; } catch { return false; }
}

function saveVisionConsent() {
  try { localStorage.setItem(visionConsentKey, 'yes'); } catch { /* A blocked store only means consent is requested again. */ }
}

export function EquipmentAssist({ session }: { session: OwnerSession }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [availability, setAvailability] = useState('Checking optional AI scan…');
  const [frame, setFrame] = useState<{ dataUrl: string; cameraId: string; mode: string } | null>(null);
  const [consent, setConsent] = useState(readVisionConsent);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const cameraId = session.config.cameras.some((camera) => camera.id === session.selectedCameraId)
    ? session.selectedCameraId! : session.config.cameras[0]?.id ?? '';
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/local/vision', { headers: session.getAnalyzerHeaders(), cache: 'no-store', signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error('Unavailable');
      const status = z.object({ enabled: z.boolean(), provider: z.literal('OpenAI') }).parse(await response.json());
      if (!controller.signal.aborted) {
        setEnabled(status.enabled);
        setAvailability(status.enabled ? 'Optional AI scan is enabled.' : 'AI scan is not enabled. Manual presets are ready.');
      }
    }).catch(() => { if (!controller.signal.aborted) setAvailability('AI scan is unavailable. Manual presets are ready.'); });
    return () => { controller.abort(); request.current?.abort(); };
  }, [session, session.authorized, session.publishing]);
  function draft(suggestion: Suggestion, source: Draft['source']): Draft {
    const matches = session.config.equipment.filter((equipment) => equipment.name.toLocaleLowerCase() === suggestion.name.toLocaleLowerCase());
    return { ...suggestion, id: crypto.randomUUID(), source, equipmentId: matches.length === 1 ? matches[0]!.id : '' };
  }
  function capture() {
    setMessage(null); setConsent(readVisionConsent());
    const camera = session.cameras.get(cameraId);
    if (!camera || !camera.sampleFrame(performance.now()) || camera.frameAt === null || performance.now() - camera.frameAt >= 5_000) {
      setMessage('Start a camera with fresh video before capturing a setup still.'); return;
    }
    const video = camera.video;
    if (!video.videoWidth || !video.videoHeight) { setMessage('The camera image is not ready.'); return; }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) { setMessage('Still capture is unavailable in this browser. Use manual presets.'); return; }
    try {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
      if (dataUrl.length > 1_000_000) { setMessage('Still is too large. Use manual presets.'); return; }
      setFrame({ dataUrl, cameraId, mode: camera.mode });
    } catch { setMessage('Could not capture this source. Use manual presets.'); }
    finally { canvas.width = 0; canvas.height = 0; }
  }
  function captureDataUrl() {
    const camera = session.cameras.get(cameraId);
    if (!camera || !camera.sampleFrame(performance.now()) || camera.frameAt === null || performance.now() - camera.frameAt >= 5_000) {
      setMessage('Connect this camera and wait for a fresh frame before scanning.'); return null;
    }
    const video = camera.video;
    if (!video.videoWidth || !video.videoHeight) { setMessage('The camera image is not ready yet. Try again in a moment.'); return null; }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale)); canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) { setMessage('Still capture is unavailable in this browser. Add equipment manually.'); return null; }
    try {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
      if (dataUrl.length > 1_000_000) { setMessage('Still is too large. Add equipment manually.'); return null; }
      return { dataUrl, cameraId, mode: camera.mode };
    } catch { setMessage('Could not capture this camera. Add equipment manually.'); return null; }
    finally { canvas.width = 0; canvas.height = 0; }
  }
  async function loadPhoto(selectedFile: File | null) {
    if (!selectedFile) return;
    setMessage(null); setConsent(readVisionConsent());
    if (!selectedFile.type.startsWith('image/')) { setMessage('Select a JPEG, PNG, or WebP gym photo.'); return; }
    const url = URL.createObjectURL(selectedFile);
    const img = new Image();
    try {
      await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('Image unreadable')); img.src = url; });
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 960 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      canvas.width = 0; canvas.height = 0;
      if (dataUrl.length > 1_000_000) { setMessage('Photo exceeds size limit even after scaling.'); return; }
      setFrame({ dataUrl, cameraId: cameraId || 'photo-upload', mode: 'photo' });
    } catch { setMessage('Could not read that photo file. Try a standard JPEG or PNG.'); }
    finally { URL.revokeObjectURL(url); }
  }
  async function scanFrame(nextFrame: { dataUrl: string; cameraId: string; mode: string }) {
    if (!consent || !enabled || scanning || request.current) return;
    const controller = new AbortController(); request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 25_000);
    setScanning(true); setMessage(null);
    try {
      const response = await fetch('/api/local/vision', { method: 'POST', headers: session.getAnalyzerHeaders(),
        body: JSON.stringify({ imageDataUrl: nextFrame.dataUrl, consent: true }), signal: controller.signal });
      if (!response.ok) throw new Error(response.status === 429 ? 'Wait ten seconds between scans.' : 'AI scan failed. Use manual presets or retry explicitly.');
      const result = z.object({ suggestions: z.array(suggestionSchema).max(12), provider: z.literal('OpenAI') }).parse(await response.json());
      if (controller.signal.aborted) return;
      setDrafts(result.suggestions.map((suggestion) => draft(suggestion, 'AI')));
      if (session.config.cameras.some((c) => c.id === nextFrame.cameraId)) {
        session.selectedCameraId = nextFrame.cameraId; session.notify();
      }
      setMessage(result.suggestions.length ? 'Review every suggestion. Confirm individually or confirm all to register equipment.' : 'No equipment suggestions returned. Add only what you can verify using manual presets.');
      setFrame(null); setConsent(readVisionConsent());
    } catch (error) {
      if (request.current === controller) setMessage(controller.signal.aborted ? 'Scan stopped or timed out. No equipment was changed.' : error instanceof Error ? error.message : 'Scan unavailable. Use manual presets.');
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) { request.current = null; setScanning(false); }
    }
  }
  async function scan() {
    if (!frame) return;
    await scanFrame(frame);
  }
  async function scanCurrentCamera() {
    if (!enabled || scanning) return;
    const nextFrame = captureDataUrl();
    if (!nextFrame) return;
    setFrame(nextFrame);
    if (!consent) {
      setMessage('Allow one camera still to be sent for equipment suggestions, then tap Scan again.');
      return;
    }
    await scanFrame(nextFrame);
  }
  function update(id: string, next: Partial<Draft>) { setDrafts((items) => items.map((item) => item.id === id ? { ...item, ...next } : item)); }
  return <section className="gf-equipment-assist" aria-label="Camera equipment setup">
    <div className="gf-equipment-assist__heading">
      <div><h3>Identify equipment in this camera</h3><p className="gf-hint">Scan one fresh frame, confirm the stations you can see, then draw their zones. Live occupancy still comes from local person detection.</p></div>
      <span className={`gf-setup-status ${enabled ? 'is-ready' : ''}`}>{enabled ? 'AI ready' : 'Manual setup'}</span>
    </div>
    <div className="gf-equipment-assist__primary-actions">
      <button type="button" className="gf-btn gf-btn--primary" disabled={!cameraId || scanning} onClick={() => { if (!enabled) setMessage('AI scan is unavailable. Open “More ways to add” and choose a manual equipment preset.'); else void scanCurrentCamera(); }}>
        {scanning ? 'Identifying equipment…' : enabled ? 'Scan current camera' : 'Choose equipment manually'}
      </button>
      {!cameraId && <span className="gf-hint">Connect a device camera above first.</span>}
      {enabled && !consent && <label className="gf-equipment-consent"><input type="checkbox" checked={consent} disabled={scanning} onChange={(event) => { setConsent(event.target.checked); if (event.target.checked) saveVisionConsent(); }} />Allow one still frame to be sent to OpenAI for setup suggestions</label>}
    </div>
    <details className="gf-equipment-assist__more"><summary>More ways to add or review equipment</summary>
    <p className="gf-hint">{availability} Manual presets are always available. AI suggestions are tentative and never set occupancy.</p>
    <label>Camera for mapping<select value={cameraId} disabled={scanning} onChange={(event) => { session.selectedCameraId = event.target.value; session.notify(); setFrame(null); setConsent(false); }}>
      {!cameraId && <option value="">Start or configure a camera first</option>}
      {session.config.cameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name} · {camera.mode.toUpperCase()}</option>)}
    </select></label>
    <p className="gf-hint">Manual presets — owner selected, not AI recognition</p>
    <div className="gf-equipment-presets">{presets.map((preset) => <button key={preset.name} type="button" disabled={drafts.length >= 12 || scanning}
      onClick={() => { setDrafts((items) => [...items, draft(preset, 'manual')]); setMessage(null); }}>{preset.name}</button>)}</div>
    <details><summary>Upload a different gym photo</summary>
      <p className="gf-hint">{availability} Live person detection runs locally and does not recognize gym equipment.</p>
      {enabled && <>
        <p className="gf-hint">Capture a camera still or upload one gym floor photo. Sending shares that single image with OpenAI (api.openai.com). Continuous video is never sent; suggestions always require your confirmation.</p>
        <div className="gf-form-row">
          <button type="button" disabled={scanning || !cameraId} onClick={capture}>Capture still for review</button>
          <label>Upload gym photo<input type="file" accept="image/*" disabled={scanning} onChange={(event) => { void loadPhoto(event.target.files?.[0] ?? null); event.target.value = ''; }} /></label>
        </div>
        {frame && <div className="gf-equipment-scan">
          <img src={frame.dataUrl} alt={`Local ${frame.mode} still awaiting explicit submission to OpenAI`} />
          <span className="gf-hint">{frame.mode === 'photo' ? 'Uploaded gym photo' : `${frame.mode.toUpperCase()} still · camera ${session.config.cameras.find((camera) => camera.id === frame.cameraId)?.name ?? frame.cameraId}`}</span>
          <label className="gf-equipment-consent"><input type="checkbox" checked={consent} disabled={scanning} onChange={(event) => setConsent(event.target.checked)} />I have permission to send this still to OpenAI for equipment suggestions.</label>
          <div className="gf-form-row"><button type="button" disabled={!consent || scanning} onClick={() => { void scan(); }}>{scanning ? 'Analyzing this still…' : 'Send this still to OpenAI'}</button>
            <button type="button" onClick={() => { request.current?.abort(); setFrame(null); setConsent(false); }}>Discard still{scanning ? ' / stop request' : ''}</button></div>
        </div>}
      </>}
    </details>
    </details>
    {message && <p role="status">{message}</p>}
    {drafts.length > 1 && <div className="gf-form-row">
      <button type="button" disabled={scanning} onClick={() => {
        const remaining: Draft[] = [];
        let confirmed = 0;
        for (const item of drafts) {
          const ok = session.confirmEquipmentSetup({ cameraId, name: item.name, category: item.category, location: item.locationHint, ...(item.equipmentId ? { equipmentId: item.equipmentId } : {}), ...(item.suggestedZone && cameraId ? { suggestedZone: item.suggestedZone } : {}) });
          if (ok) confirmed++; else remaining.push(item);
        }
        setDrafts(remaining);
        if (confirmed > 0) setMessage(`Confirmed ${confirmed} equipment item${confirmed === 1 ? '' : 's'}. Review zones on the camera preview.`);
      }}>Confirm all ({drafts.length})</button>
      <button type="button" disabled={scanning} onClick={() => setDrafts([])}>Dismiss all</button>
    </div>}
    {drafts.map((item) => <form key={item.id} className="gf-equipment-suggestion" onSubmit={(event) => {
      event.preventDefault();
      const applyZone: Rect | undefined = item.suggestedZone;
      if (session.confirmEquipmentSetup({ cameraId, name: item.name, category: item.category, location: item.locationHint, ...(item.equipmentId ? { equipmentId: item.equipmentId } : {}), ...(applyZone && cameraId ? { suggestedZone: applyZone } : {}) })) {
        setDrafts((items) => items.filter((candidate) => candidate.id !== item.id));
        setMessage(applyZone ? 'Equipment confirmed with suggested zone. Adjust the rectangle on the camera preview if needed.' : 'Equipment confirmed. Draw its usage rectangle on the selected camera preview, or use the numeric zone fields below.');
        document.getElementById('gf-cameras-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }}>
      <strong>{item.source === 'AI' ? 'AI suggestion · needs confirmation' : 'Manual preset'}: {item.name}</strong>
      {(item.locationHint || item.suggestedZone) && <p className="gf-hint">{item.locationHint ? `Location hint: ${item.locationHint}` : ''}{item.locationHint && item.suggestedZone ? ' · ' : ''}{item.suggestedZone ? `Suggested zone: (${item.suggestedZone.x.toFixed(2)}, ${item.suggestedZone.y.toFixed(2)}, ${item.suggestedZone.w.toFixed(2)}×${item.suggestedZone.h.toFixed(2)})` : ''}</p>}
      <div className="gf-form-row"><label>Physical equipment<select value={item.equipmentId} onChange={(event) => update(item.id, { equipmentId: event.target.value })}>
        <option value="">Create a new physical machine</option>{session.config.equipment.map((equipment) => <option key={equipment.id} value={equipment.id}>{equipment.name} · {equipment.id}</option>)}
      </select></label>
        {!item.equipmentId && <><label>Correct equipment name<input required maxLength={120} value={item.name} onChange={(event) => update(item.id, { name: event.target.value })} /></label>
          <label>Category<select value={item.category} onChange={(event) => update(item.id, { category: event.target.value as Suggestion['category'] })}><option value="strength">Strength</option><option value="cardio">Cardio</option><option value="accessory">Accessory</option></select></label></>}
        <button type="submit" disabled={scanning}>{cameraId ? 'Confirm & map zone' : 'Add to registry'}</button>
        <button type="button" onClick={() => setDrafts((items) => items.filter((candidate) => candidate.id !== item.id))}>Dismiss</button>
      </div>
    </form>)}
  </section>;
}
