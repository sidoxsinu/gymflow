import { useEffect, useRef, useState } from 'react';
import { PROTOCOL_VERSION } from '../../shared/api.js';
import type { PublicMachine } from '../../shared/api.js';
import { loadDetector } from '../features/detection/detector.js';
import type { PersonDetector } from '../features/detection/detector.js';
import { defaultConfig } from '../features/equipment/config.js';
import { BrandWordmark, StatusPill } from '../ui/components.js';
import { CameraIcon, ChevronLeftIcon } from '../ui/icons.js';
import '../ui/ui.css';

export default function CameraNodeRoute({ onNavigate }: { onNavigate: (path: string) => void }) {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const gymId = params.get('gym') ?? '';
  const pairToken = params.get('pair') ?? '';

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [selectedMachineId, setSelectedMachineId] = useState('M001');
  const [machines, setMachines] = useState<PublicMachine[]>(() =>
    defaultConfig().equipment.map((eq) => ({
      ...eq, status: 'unknown', conflict: false, source: 'none', reason: 'Awaiting camera frame', lastObservedAgeMs: null,
    })),
  );
  const [running, setRunning] = useState(false);
  const [statusText, setStatusText] = useState(pairToken ? 'Ready to start camera node.' : 'Open this page from the Owner Console QR code to pair a camera.');
  const [error, setError] = useState<string | null>(null);
  const [detections, setDetections] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<PersonDetector | null>(null);
  const sessionIdRef = useRef(`cam-node-${crypto.randomUUID()}`);
  const seqRef = useRef(0);

  useEffect(() => {
    fetch('/api/snapshot')
      .then((res) => (res.ok ? res.json() as Promise<{ machines?: PublicMachine[] }> : null))
      .then((snap) => {
        if (snap?.machines?.length) {
          setMachines(snap.machines);
          setSelectedMachineId(snap.machines[0]!.id);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!running) return;
    let active = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function boot() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera access requires HTTPS or localhost in this browser.');
        setRunning(false);
        return;
      }
      try {
        setError(null);
        setStatusText('Starting camera and loading person detector…');
        const [stream, detector] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: { facingMode }, audio: false }),
          detectorRef.current ? Promise.resolve(detectorRef.current) : loadDetector(),
        ]);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        detectorRef.current = detector;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setStatusText('Live · local detection active (video never leaves this device)');
        timer = setInterval(() => {
          void (async () => {
            const video = videoRef.current;
            const det = detectorRef.current;
            if (!active || !video || !det || video.readyState < 2) return;
            const boxes = await det.detect(video);
            if (!active) return;
            const personCount = boxes.length;
            setDetections(personCount);
            const occupied = personCount > 0;
            const updated: PublicMachine[] = machines.map((m) =>
              m.id === selectedMachineId
                ? {
                  ...m,
                  status: occupied ? 'occupied' : 'available',
                  conflict: false,
                  source: 'camera',
                  reason: occupied ? `${personCount} person detected in frame` : 'Station clear',
                  lastObservedAgeMs: 50,
                }
                : m,
            );
            setMachines(updated);
            if (pairToken) {
              seqRef.current += 1;
              await fetch('/api/analyzer/snapshot', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${pairToken}`,
                  ...(gymId ? { 'X-Gym-Id': gymId } : {}),
                },
                body: JSON.stringify({
                  protocolVersion: PROTOCOL_VERSION,
                  producerSessionId: sessionIdRef.current,
                  sequence: seqRef.current,
                  mode: 'live',
                  machines: updated,
                }),
              }).catch(() => undefined);
            }
          })();
        }, 1200);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to start camera.');
          setRunning(false);
        }
      }
    }
    void boot();

    return () => {
      active = false;
      if (timer) clearInterval(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [running, facingMode, selectedMachineId, pairToken, gymId, machines]);

  return (
    <div className="gf-demo-page">
      <header className="gf-subpage-header">
        <div className="gf-subpage-left">
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/')}>
            <ChevronLeftIcon size={16} />
            <span>Home</span>
          </button>
          <BrandWordmark subtitle="Remote Camera Node" />
        </div>
        <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/owner/cameras')}>
          Owner Cameras
        </button>
      </header>

      <main className="gf-library-main" style={{ maxWidth: 680 }}>
        <section className="gf-card" aria-labelledby="gf-cam-node-title">
          <div className="gf-card-head">
            <div>
              <h1 id="gf-cam-node-title" style={{ fontSize: 22 }}>Smartphone / External Camera Node</h1>
              <p className="gf-card-sub">
                Works on Android, iOS, tablets, and laptops over HTTPS. Person detection runs locally in your browser; raw video is never uploaded.
              </p>
            </div>
            <CameraIcon size={20} />
          </div>

          <div className="gf-form-row" style={{ marginTop: 12 }}>
            <label>
              Monitored station
              <select value={selectedMachineId} onChange={(e) => setSelectedMachineId(e.target.value)} disabled={running}>
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.id})</option>
                ))}
              </select>
            </label>
            <label>
              Camera lens
              <select value={facingMode} onChange={(e) => setFacingMode(e.target.value as 'environment' | 'user')} disabled={running}>
                <option value="environment">Rear camera</option>
                <option value="user">Front camera</option>
              </select>
            </label>
          </div>

          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              className="gf-btn gf-btn--primary"
              disabled={!pairToken}
              onClick={() => setRunning(!running)}
            >
              {running ? 'Stop camera node' : 'Start camera node'}
            </button>
            <StatusPill status={machines.find((m) => m.id === selectedMachineId)?.status ?? 'unknown'} />
            <span className="gf-card-sub">{detections} people detected</span>
          </div>

          <p role="status" className="gf-card-sub" style={{ marginTop: 10 }}>{statusText}</p>
          {error && <p role="alert" className="gf-error-banner" style={{ marginTop: 10 }}>{error}</p>}

          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            style={{ width: '100%', borderRadius: 12, marginTop: 12, background: '#181818', display: running ? 'block' : 'none' }}
          />
        </section>
      </main>
    </div>
  );
}
