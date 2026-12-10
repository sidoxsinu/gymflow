import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import type { OwnerSession } from './session.js';

const suggestionSchema = z.object({ name: z.string().trim().min(1).max(120).refine((value) => !/[<>]/.test(value) && [...value].every((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)), category: z.enum(['strength', 'cardio', 'accessory']) });
type Suggestion = z.infer<typeof suggestionSchema>;
type Draft = Suggestion & { id: string; source: 'manual' | 'AI'; equipmentId: string };
const presets: Suggestion[] = [
  { name: 'Bench press', category: 'strength' }, { name: 'Leg press', category: 'strength' },
  { name: 'Lat pulldown', category: 'strength' }, { name: 'Cable row', category: 'strength' },
  { name: 'Dumbbell station', category: 'strength' }, { name: 'Treadmill', category: 'cardio' },
];

export function EquipmentAssist({ session }: { session: OwnerSession }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [availability, setAvailability] = useState('Checking optional AI scan…');
  const [frame, setFrame] = useState<{ dataUrl: string; cameraId: string; mode: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const cameraId = session.config.cameras.some((camera) => camera.id === session.selectedCameraId)
    ? session.selectedCameraId! : session.config.cameras[0]?.id ?? '';
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/local/vision', { cache: 'no-store', signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error('Unavailable');
      const status = z.object({ enabled: z.boolean(), provider: z.literal('OpenAI') }).parse(await response.json());
      if (!controller.signal.aborted) {
        setEnabled(status.enabled);
        setAvailability(status.enabled ? 'Optional AI scan is enabled.' : 'AI scan is not enabled. Manual presets are ready.');
      }
    }).catch(() => { if (!controller.signal.aborted) setAvailability('AI scan is unavailable. Manual presets are ready.'); });
    return () => { controller.abort(); request.current?.abort(); };
  }, []);
  function draft(suggestion: Suggestion, source: Draft['source']): Draft {
    const matches = session.config.equipment.filter((equipment) => equipment.name.toLocaleLowerCase() === suggestion.name.toLocaleLowerCase());
    return { ...suggestion, id: crypto.randomUUID(), source, equipmentId: matches.length === 1 ? matches[0]!.id : '' };
  }
  function capture() {
    setMessage(null); setConsent(false);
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
  async function scan() {
    if (!frame || !consent || !enabled || scanning || request.current) return;
    const controller = new AbortController(); request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 25_000);
    setScanning(true); setMessage(null);
    try {
      const response = await fetch('/api/local/vision', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GymFlow-Local': '1' },
        body: JSON.stringify({ imageDataUrl: frame.dataUrl, consent: true }), signal: controller.signal });
      if (!response.ok) throw new Error(response.status === 429 ? 'Wait ten seconds between scans.' : 'AI scan failed. Use manual presets or retry explicitly.');
      const result = z.object({ suggestions: z.array(suggestionSchema).max(12), provider: z.literal('OpenAI') }).parse(await response.json());
      if (controller.signal.aborted) return;
      setDrafts(result.suggestions.map((suggestion) => draft(suggestion, 'AI')));
      session.selectedCameraId = frame.cameraId; session.notify();
      setMessage(result.suggestions.length ? 'Review every suggestion. Reuse existing equipment IDs for another view of the same machine.' : 'No equipment suggestions returned. Add only what you can verify using manual presets.');
      setFrame(null); setConsent(false);
    } catch (error) {
      if (request.current === controller) setMessage(controller.signal.aborted ? 'Scan stopped or timed out. No equipment was changed.' : error instanceof Error ? error.message : 'Scan unavailable. Use manual presets.');
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) { request.current = null; setScanning(false); }
    }
  }
  function update(id: string, next: Partial<Draft>) { setDrafts((items) => items.map((item) => item.id === id ? { ...item, ...next } : item)); }
  return <section className="gf-equipment-assist" aria-label="Assisted equipment setup">
    <h3>Quick equipment setup</h3>
    <p className="gf-hint">Confirm the equipment, then draw its usage zone. Suggestions never determine live availability.</p>
    <label>Camera for mapping<select value={cameraId} disabled={scanning} onChange={(event) => { session.selectedCameraId = event.target.value; session.notify(); setFrame(null); setConsent(false); }}>
      {!cameraId && <option value="">Start or configure a camera first</option>}
      {session.config.cameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name} · {camera.mode.toUpperCase()}</option>)}
    </select></label>
    <p className="gf-hint">Manual presets — owner selected, not AI recognition</p>
    <div className="gf-equipment-presets">{presets.map((preset) => <button key={preset.name} type="button" disabled={drafts.length >= 12 || scanning}
      onClick={() => { setDrafts((items) => [...items, draft(preset, 'manual')]); setMessage(null); }}>{preset.name}</button>)}</div>
    <details><summary>Optional AI equipment suggestions</summary>
      <p className="gf-hint">{availability} Live person detection runs locally and does not recognize gym equipment.</p>
      {enabled && <>
        <p className="gf-hint">Capture previews a single still locally. Sending it shares that image with OpenAI (api.openai.com) and may incur API charges. Continuous video is never sent. Keep people and private information out of the frame; GymFlow does not save the image. Suggestions can be wrong.</p>
        <button type="button" disabled={scanning || !cameraId} onClick={capture}>Capture still for review</button>
        {frame && <div className="gf-equipment-scan">
          <img src={frame.dataUrl} alt={`Local ${frame.mode} still awaiting explicit submission to OpenAI`} />
          <span className="gf-hint">{frame.mode.toUpperCase()} still · camera {session.config.cameras.find((camera) => camera.id === frame.cameraId)?.name ?? frame.cameraId}</span>
          <label className="gf-equipment-consent"><input type="checkbox" checked={consent} disabled={scanning} onChange={(event) => setConsent(event.target.checked)} />I have permission to send this still to OpenAI for equipment suggestions.</label>
          <div className="gf-form-row"><button type="button" disabled={!consent || scanning} onClick={() => { void scan(); }}>{scanning ? 'Analyzing this still…' : 'Send this still to OpenAI'}</button>
            <button type="button" onClick={() => { request.current?.abort(); setFrame(null); setConsent(false); }}>Discard still{scanning ? ' / stop request' : ''}</button></div>
        </div>}
      </>}
    </details>
    {message && <p role="status">{message}</p>}
    {drafts.map((item) => <form key={item.id} className="gf-equipment-suggestion" onSubmit={(event) => {
      event.preventDefault();
      if (session.confirmEquipmentSetup({ cameraId, name: item.name, category: item.category, ...(item.equipmentId ? { equipmentId: item.equipmentId } : {}) })) {
        setDrafts((items) => items.filter((candidate) => candidate.id !== item.id));
        setMessage('Equipment confirmed. Draw its usage rectangle on the selected camera preview, or use the numeric zone fields below.');
        document.getElementById('gf-cameras-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }}>
      <strong>{item.source === 'AI' ? 'AI suggestion · needs confirmation' : 'Manual preset'}: {item.name}</strong>
      <div className="gf-form-row"><label>Physical equipment<select value={item.equipmentId} onChange={(event) => update(item.id, { equipmentId: event.target.value })}>
        <option value="">Create a new physical machine</option>{session.config.equipment.map((equipment) => <option key={equipment.id} value={equipment.id}>{equipment.name} · {equipment.id}</option>)}
      </select></label>
        {!item.equipmentId && <><label>Correct equipment name<input required maxLength={120} value={item.name} onChange={(event) => update(item.id, { name: event.target.value })} /></label>
          <label>Category<select value={item.category} onChange={(event) => update(item.id, { category: event.target.value as Suggestion['category'] })}><option value="strength">Strength</option><option value="cardio">Cardio</option><option value="accessory">Accessory</option></select></label></>}
        <button type="submit" disabled={!cameraId || scanning}>Confirm & map zone</button>
        <button type="button" onClick={() => setDrafts((items) => items.filter((candidate) => candidate.id !== item.id))}>Dismiss</button>
      </div>
    </form>)}
  </section>;
}
