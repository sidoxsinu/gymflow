import { useEffect, useRef, useState } from 'react';
import { PROTOCOL_VERSION } from '../../shared/api.js';
import type { PublicMachine } from '../../shared/api.js';
import { loadDetector } from '../features/detection/detector.js';
import type { PersonDetector } from '../features/detection/detector.js';
import type { PersonBox } from '../features/occupancy/engine.js';
import { defaultConfig } from '../features/equipment/config.js';
import { BrandWordmark, StatusPill } from '../ui/components.js';
import { AnimatedContent } from '../ui/motion.js';
import { CameraIcon, ChevronLeftIcon, PlayIcon } from '../ui/icons.js';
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
  const [boxes, setBoxes] = useState<PersonBox[]>([]);
  const [running, setRunning] = useState(false);
  const [statusText, setStatusText] = useState(
    pairToken
      ? 'Ready to stream station status.'
      : 'Local preview mode. Pair from Owner → Cameras to publish.',
  );
  const [error, setError] = useState<string | null>(null);
  const [detections, setDetections] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<PersonDetector | null>(null);
  const machinesRef = useRef(machines);
  const selectedMachineRef = useRef(selectedMachineId);
  const sessionIdRef = useRef(`cam-node-${crypto.randomUUID()}`);
  const seqRef = useRef(0);

  machinesRef.current = machines;
  selectedMachineRef.current = selectedMachineId;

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
    if (!running) {
      setBoxes([]);
      setDetections(0);
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    let inFlight = false;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && videoRef.current?.paused) {
        void videoRef.current.play().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    async function acquireStream() {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
    }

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
          acquireStream(),
          detectorRef.current ? Promise.resolve(detectorRef.current) : loadDetector(),
        ]);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        detectorRef.current = detector;
        for (const track of stream.getVideoTracks()) {
          track.addEventListener('ended', () => {
            if (active) {
              setError('Camera stream ended. Tap Start camera node to reconnect.');
              setRunning(false);
            }
          });
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setStatusText(
          pairToken
            ? 'Live · local detection active (video stays on this device)'
            : 'Local preview active · scan Owner QR to publish live status',
        );
        timer = setInterval(() => {
          if (inFlight || document.visibilityState === 'hidden') return;
          void (async () => {
            const video = videoRef.current;
            const det = detectorRef.current;
            if (!active || !video || !det || video.readyState < 2 || video.paused) return;
            inFlight = true;
            try {
              const detectedBoxes = await det.detect(video);
              if (!active) return;
              setBoxes(detectedBoxes);
              const personCount = detectedBoxes.length;
              setDetections(personCount);
              const occupied = personCount > 0;
              const targetId = selectedMachineRef.current;
              const updated: PublicMachine[] = machinesRef.current.map((m) =>
                m.id === targetId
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
            } finally {
              inFlight = false;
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
      document.removeEventListener('visibilitychange', handleVisibility);
      if (timer) clearInterval(timer);
      if (videoRef.current) videoRef.current.srcObject = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [running, facingMode, pairToken, gymId]);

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
        <AnimatedContent as="section" className="gf-card" distance={16} duration={0.4}>
          <div className="gf-card-head">
            <div className="gf-card-title-group">
              <span className="gf-icon-badge" aria-hidden="true"><CameraIcon size={18} /></span>
              <div>
                <h1 id="gf-cam-node-title" style={{ fontSize: 21 }}>Camera Node</h1>
                <p className="gf-card-sub">
                  Local person detection · video stays on device.
                </p>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginTop: 14 }}>
            <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 500 }}>
              <span>Station</span>
              <select className="gf-input" value={selectedMachineId} onChange={(e) => setSelectedMachineId(e.target.value)}>
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>{m.location ? `${m.name} · ${m.location}` : m.name}</option>
                ))}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 500 }}>
              <span>Lens</span>
              <select className="gf-input" value={facingMode} onChange={(e) => setFacingMode(e.target.value as 'environment' | 'user')}>
                <option value="environment">Rear camera</option>
                <option value="user">Front camera</option>
              </select>
            </label>
          </div>

          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              className="gf-btn gf-btn--primary"
              onClick={() => setRunning((prev) => !prev)}
            >
              <PlayIcon size={15} />
              <span>{running ? 'Stop camera' : 'Start camera'}</span>
            </button>
            <StatusPill status={machines.find((m) => m.id === selectedMachineId)?.status ?? 'unknown'} />
            <span className="gf-inline-tag gf-num">{detections} detected</span>
          </div>

          <p role="status" className="gf-card-sub" style={{ marginTop: 10 }}>{statusText}</p>
          {error && <p role="alert" className="gf-error-banner" style={{ marginTop: 10 }}>{error}</p>}

          {!running && (
            <div className="gf-cam-placeholder" aria-hidden="true">
              <span className="gf-icon-badge"><CameraIcon size={20} /></span>
              <strong>Preview off</strong>
              <span>Tap Start camera to stream locally</span>
            </div>
          )}

          <div style={{ position: 'relative', marginTop: 12, display: running ? 'block' : 'none' }}>
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              style={{ width: '100%', display: 'block', borderRadius: 12, background: '#181818' }}
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
            >
              {boxes.map((box, index) => (
                <rect
                  key={index}
                  x={box.rect.x}
                  y={box.rect.y}
                  width={box.rect.w}
                  height={box.rect.h}
                  fill="none"
                  stroke="#d4f19b"
                  strokeWidth="0.008"
                />
              ))}
            </svg>
          </div>
        </AnimatedContent>
      </main>
    </div>
  );
}
