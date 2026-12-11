import type { CameraHealth, SourceMode } from '../../../shared/domain.js';
import type { PersonBox } from '../occupancy/engine.js';

export interface CameraRuntime {
  id: string; name: string; mode: SourceMode; deviceId?: string; video: HTMLVideoElement;
  health: CameraHealth; error: string | null; obstructed: boolean; stopped: boolean;
  frameAt: number | null; processedTime: number; boxes: PersonBox[]; inferenceFps: number | null;
  sampleFrame(now: number): boolean;
  stop(): void;
}
export function cameraError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError') return 'Camera permission denied. Allow camera access in browser settings and retry.';
  if (name === 'NotFoundError') return 'No camera found. Connect a webcam or import a consented recording.';
  if (name === 'NotReadableError') return 'Camera is busy or disconnected. Close other camera apps and retry.';
  if (name === 'OverconstrainedError') return 'Selected camera is unavailable. Refresh devices and select another.';
  return error instanceof Error ? error.message : 'Camera could not start';
}
const CAMERA_REQUEST_TIMEOUT_MS = 12_000;
async function requestMedia(constraints: MediaStreamConstraints): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost.');
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const request = navigator.mediaDevices.getUserMedia(constraints).then((stream) => {
    // A browser may resolve a permission prompt after our timeout. Do not leave
    // that late stream running in the background.
    if (timedOut) stream.getTracks().forEach((track) => track.stop());
    return stream;
  });
  try {
    return await Promise.race([
      request,
      new Promise<MediaStream>((_, reject) => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          reject(new Error('Camera permission request timed out. Allow camera access, then retry.'));
        }, CAMERA_REQUEST_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}
export async function enumerateCameras(): Promise<MediaDeviceInfo[]> {
  const temporary = await requestMedia({ video: true, audio: false });
  try { return (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput'); }
  finally { temporary.getTracks().forEach((track) => track.stop()); }
}
export async function openCamera(id: string, name: string, input: { deviceId: string } | { file: File }, onInvalidated: () => void): Promise<CameraRuntime> {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.autoplay = true;
  video.style.cssText = 'display:block;width:100%;max-width:100%;height:auto;background:#181818';
  let stream: MediaStream | null = null; let url: string | null = null; let frameHandle: number | null = null;
  let lastTotalFrames: number | null = null;
  let frameCountHighWater: number | null = null;
  function frameCount(): { total: number; usable: number } | null {
    try {
      const quality = video.getVideoPlaybackQuality?.();
      if (!quality) return null;
      // Total includes predecode drops; those cannot establish usable image progress.
      const count = quality.totalVideoFrames - quality.droppedVideoFrames;
      return Number.isFinite(count) && count >= 0 && Number.isFinite(quality.totalVideoFrames)
        ? { total: quality.totalVideoFrames, usable: count } : null;
    } catch { return null; }
  }
  function usable() {
    return !runtime.stopped && !runtime.obstructed && !video.paused && !video.ended && !video.seeking
      && !video.error && video.readyState >= 2
      && (!stream || stream.getVideoTracks().some((track) => track.readyState === 'live' && track.enabled && !track.muted));
  }
  const runtime: CameraRuntime = { id, name, mode: 'file' in input ? 'recorded' : 'live',
    ...('deviceId' in input ? { deviceId: input.deviceId } : {}), video,
    health: 'starting', error: null, obstructed: false, stopped: false,
    frameAt: null, processedTime: -1, boxes: [], inferenceFps: null,
    sampleFrame(now) {
      const count = frameCount();
      const available = usable();
      const reset = count !== null && lastTotalFrames !== null && count.total < lastTotalFrames;
      if (!available || reset) runtime.frameAt = null;
      else if (count !== null && frameCountHighWater !== null && count.usable > frameCountHighWater) runtime.frameAt = now;
      if (count) {
        // Delayed drop accounting can lower the net count without a reload. Neither
        // invalidate a genuinely fresh frame nor count recovery below its high-water mark.
        frameCountHighWater = !available || reset || frameCountHighWater === null
          ? count.usable : Math.max(frameCountHighWater, count.usable);
        lastTotalFrames = count.total;
      }
      return available;
    },
    stop() {
      runtime.stopped = true; runtime.health = 'offline'; runtime.frameAt = null; runtime.boxes = [];
      if (frameHandle !== null) video.cancelVideoFrameCallback?.(frameHandle);
      stream?.getTracks().forEach((track) => track.stop());
      video.pause(); video.srcObject = null; video.removeAttribute('src'); video.load();
      if (url) URL.revokeObjectURL(url);
      video.remove();
    },
  };
  function invalid(reason: string) {
    if (runtime.stopped) return;
    runtime.health = 'degraded'; runtime.error = reason; runtime.boxes = []; runtime.frameAt = null;
    const count = frameCount();
    lastTotalFrames = count?.total ?? null; frameCountHighWater = count?.usable ?? null;
    onInvalidated();
  }
  try {
    if ('deviceId' in input) {
      stream = await requestMedia({ video: { ...(input.deviceId ? { deviceId: { exact: input.deviceId } } : {}), width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } }, audio: false });
      video.srcObject = stream;
      runtime.deviceId = stream.getVideoTracks()[0]?.getSettings?.().deviceId || input.deviceId;
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => invalid('Camera disconnected; remove and reconnect it'));
        track.addEventListener('mute', () => invalid('Camera frame stream interrupted'));
        track.addEventListener('unmute', () => {
          if (runtime.stopped || runtime.obstructed) return;
          runtime.health = 'online';
          runtime.error = null;
          void video.play().catch(() => undefined);
          onInvalidated();
        });
      });
    } else {
      if (!input.file.type.startsWith('video/')) throw new Error('Select a local video file');
      url = URL.createObjectURL(input.file); video.src = url; video.loop = true;
      video.addEventListener('seeking', () => { runtime.processedTime = -1; invalid('Recording seek/loop; rebuilding fresh evidence'); });
      video.addEventListener('pause', () => invalid('Recording paused; equipment unknown'));
    }
    video.addEventListener('error', () => invalid('Video could not be decoded; select another source'));
    await video.play();
    const count = frameCount();
    lastTotalFrames = count?.total ?? null; frameCountHighWater = count?.usable ?? null;
    runtime.health = 'online';
    if (video.requestVideoFrameCallback) {
      const frame: VideoFrameRequestCallback = (now) => {
        if (runtime.stopped) return;
        if (usable()) runtime.frameAt = now;
        frameHandle = video.requestVideoFrameCallback(frame);
      };
      frameHandle = video.requestVideoFrameCallback(frame);
    }
    return runtime;
  } catch (error) { runtime.stop(); throw error; }
}
