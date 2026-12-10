import type { CameraHealth, SourceMode } from '../../../shared/domain.js';
import type { PersonBox } from '../occupancy/engine.js';

export interface CameraRuntime {
  id: string; name: string; mode: SourceMode; deviceId?: string; video: HTMLVideoElement;
  health: CameraHealth; error: string | null; obstructed: boolean; stopped: boolean;
  frameAt: number | null; processedTime: number; boxes: PersonBox[]; inferenceFps: number | null;
  stop(): void;
}
export function cameraError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError') return 'Camera permission denied. Allow video for localhost in browser settings and retry.';
  if (name === 'NotFoundError') return 'No camera found. Connect a webcam or import a consented recording.';
  if (name === 'NotReadableError') return 'Camera is busy or disconnected. Close other camera apps and retry.';
  if (name === 'OverconstrainedError') return 'Selected camera is unavailable. Refresh devices and select another.';
  return error instanceof Error ? error.message : 'Camera could not start';
}
export async function enumerateCameras(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices) throw new Error('Camera access requires Mac localhost or a secure origin');
  const temporary = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  try { return (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput'); }
  finally { temporary.getTracks().forEach((track) => track.stop()); }
}
export async function openCamera(id: string, name: string, input: { deviceId: string } | { file: File }, onInvalidated: () => void): Promise<CameraRuntime> {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.autoplay = true;
  video.style.cssText = 'display:block;width:100%;height:auto;background:#181818';
  let stream: MediaStream | null = null; let url: string | null = null; let frameHandle: number | null = null;
  const runtime: CameraRuntime = { id, name, mode: 'file' in input ? 'recorded' : 'live',
    ...('deviceId' in input ? { deviceId: input.deviceId } : {}), video,
    health: 'starting', error: null, obstructed: false, stopped: false,
    frameAt: null, processedTime: -1, boxes: [], inferenceFps: null,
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
    onInvalidated();
  }
  try {
    if ('deviceId' in input) {
      stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: input.deviceId }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } }, audio: false });
      video.srcObject = stream;
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => invalid('Camera disconnected; remove and reconnect it'));
        track.addEventListener('mute', () => invalid('Camera frame stream interrupted'));
      });
    } else {
      if (!input.file.type.startsWith('video/')) throw new Error('Select a local video file');
      url = URL.createObjectURL(input.file); video.src = url; video.loop = true;
      video.addEventListener('seeking', () => { runtime.processedTime = -1; invalid('Recording seek/loop; rebuilding fresh evidence'); });
      video.addEventListener('pause', () => invalid('Recording paused; equipment unknown'));
    }
    video.addEventListener('error', () => invalid('Video could not be decoded; select another source'));
    await video.play();
    runtime.health = 'online';
    if (video.requestVideoFrameCallback) {
      const frame: VideoFrameRequestCallback = (now) => {
        if (runtime.stopped) return;
        runtime.frameAt = now;
        frameHandle = video.requestVideoFrameCallback(frame);
      };
      frameHandle = video.requestVideoFrameCallback(frame);
    }
    return runtime;
  } catch (error) { runtime.stop(); throw error; }
}
