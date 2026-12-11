import { afterEach, describe, expect, it, vi } from 'vitest';
import { enumerateCameras, openCamera } from './media.js';
import { OwnerSession } from '../owner/session.js';
import { demoConfig } from '../equipment/config.js';

class TestVideo extends EventTarget {
  muted = false; playsInline = false; autoplay = false; loop = false; src = ''; srcObject: unknown = null;
  style = { cssText: '' }; stopped = false;
  paused = false; ended = false; seeking = false; readyState = 4; currentTime = 0;
  totalVideoFrames = 0; droppedVideoFrames = 0;
  getVideoPlaybackQuality = () => ({ totalVideoFrames: this.totalVideoFrames, droppedVideoFrames: this.droppedVideoFrames });
  play = vi.fn(async () => undefined);
  pause = vi.fn(); load = vi.fn(); remove = vi.fn(); removeAttribute = vi.fn();
  requestVideoFrameCallback = vi.fn<(callback: VideoFrameRequestCallback) => number>(() => 9); cancelVideoFrameCallback = vi.fn();
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
function setup(video = new TestVideo()) {
  const track = Object.assign(new EventTarget(), { stop: vi.fn(), readyState: 'live', enabled: true, muted: false });
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const getUserMedia = vi.fn(async () => stream);
  vi.stubGlobal('document', { createElement: () => video });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices: async () => [] } });
  return { video, track, stream, getUserMedia };
}
describe('camera lifecycle without hardware', () => {
  it('requests video only, selected device, and releases tracks/frame callbacks on stop', async () => {
    const { video, track, getUserMedia } = setup();
    const camera = await openCamera('C1', 'Synthetic camera', { deviceId: 'synthetic-device' }, () => undefined);
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false, video: expect.objectContaining({ deviceId: { exact: 'synthetic-device' } }) }));
    camera.stop();
    expect(track.stop).toHaveBeenCalled(); expect(video.cancelVideoFrameCallback).toHaveBeenCalledWith(9);
    expect(video.srcObject).toBeNull(); expect(camera.stopped).toBe(true);
  });
  it('releases acquired stream if playback fails', async () => {
    const { video, track } = setup(); video.play.mockRejectedValue(new Error('Synthetic decode failure'));
    await expect(openCamera('C1', 'Synthetic', { deviceId: 'synthetic-device' }, () => undefined)).rejects.toThrow('Synthetic decode failure');
    expect(track.stop).toHaveBeenCalled(); expect(video.srcObject).toBeNull();
  });
  it('opens the browser default in one request and records the actual track device ID', async () => {
    const { track, getUserMedia } = setup();
    Object.assign(track, { getSettings: () => ({ deviceId: 'actual-default-device' }) });
    const camera = await openCamera('C1', 'Default camera', { deviceId: '' }, () => undefined);
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ video: expect.not.objectContaining({ deviceId: expect.anything() }) }));
    expect(camera.deviceId).toBe('actual-default-device');
    camera.stop();
  });
  it('does not leave the connect action spinning when browser permission never resolves', async () => {
    vi.useFakeTimers();
    const { getUserMedia } = setup();
    getUserMedia.mockImplementation(() => new Promise<never>(() => undefined));
    const pending = openCamera('C1', 'Waiting camera', { deviceId: 'synthetic-device' }, () => undefined);
    const assertion = expect(pending).rejects.toThrow('Camera permission request timed out');
    await vi.advanceTimersByTimeAsync(12_000);
    await assertion;
  });
  it('invalidates evidence on device interruption', async () => {
    const { track } = setup(); const invalidate = vi.fn();
    const camera = await openCamera('C1', 'Synthetic', { deviceId: 'synthetic-device' }, invalidate);
    track.dispatchEvent(new Event('ended'));
    expect(camera.health).toBe('degraded'); expect(camera.frameAt).toBeNull(); expect(invalidate).toHaveBeenCalled();
    camera.stop();
  });
  it('marks recordings, invalidates seek/pause and revokes local object URLs', async () => {
    const { video } = setup(); const invalidate = vi.fn();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:synthetic-local-recording');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const camera = await openCamera('C2', 'Synthetic recording', { file: new File([], 'synthetic.mp4', { type: 'video/mp4' }) }, invalidate);
    expect(camera.mode).toBe('recorded');
    video.dispatchEvent(new Event('seeking')); video.dispatchEvent(new Event('pause'));
    expect(invalidate).toHaveBeenCalledTimes(2);
    camera.stop(); expect(revoke).toHaveBeenCalledWith('blob:synthetic-local-recording');
  });
  it('permission enumeration releases its temporary stream', async () => {
    const { track } = setup();
    await enumerateCameras(); expect(track.stop).toHaveBeenCalled();
  });
  it('uses real frame progress without preview callbacks and ignores clock-only or dropped-frame progress', async () => {
    const { video } = setup();
    const camera = await openCamera('C1', 'Synthetic', { deviceId: 'synthetic-device' }, () => undefined);
    video.totalVideoFrames = 1;
    expect(camera.sampleFrame(100)).toBe(true); expect(camera.frameAt).toBe(100);
    video.currentTime = 20;
    camera.sampleFrame(20_000); expect(camera.frameAt).toBe(100);
    video.totalVideoFrames = 11; video.droppedVideoFrames = 10;
    camera.sampleFrame(21_000); expect(camera.frameAt).toBe(100);
    video.totalVideoFrames = 12;
    camera.sampleFrame(22_000); expect(camera.frameAt).toBe(22_000);
    video.totalVideoFrames = 0; video.droppedVideoFrames = 0;
    camera.sampleFrame(23_000); expect(camera.frameAt).toBeNull();
    camera.stop();
  });
  it.each(['muted', 'disabled', 'ended', 'paused', 'seeking'])('rejects %s sources even with advancing frame counters or callbacks', async (blocked) => {
    const { video, track } = setup();
    const camera = await openCamera('C1', 'Synthetic', { deviceId: 'synthetic-device' }, () => undefined);
    video.totalVideoFrames = 1; camera.sampleFrame(100);
    if (blocked === 'muted') track.muted = true;
    if (blocked === 'disabled') track.enabled = false;
    if (blocked === 'ended') track.readyState = 'ended';
    if (blocked === 'paused') video.paused = true;
    if (blocked === 'seeking') video.seeking = true;
    video.totalVideoFrames = 2;
    expect(camera.sampleFrame(200)).toBe(false);
    video.requestVideoFrameCallback.mock.calls[0]?.[0](300, {} as VideoFrameCallbackMetadata);
    expect(camera.frameAt).toBeNull();
    camera.stop();
  });
  it('does not invalidate recent frames or renew freshness when delayed drop accounting lowers then recovers the net count', async () => {
    const { video } = setup();
    const camera = await openCamera('C1', 'Synthetic', { deviceId: 'synthetic-device' }, () => undefined);
    video.totalVideoFrames = 10; camera.sampleFrame(100);
    expect(camera.frameAt).toBe(100);
    video.droppedVideoFrames = 4; camera.sampleFrame(200);
    expect(camera.frameAt).toBe(100);
    video.totalVideoFrames = 14; camera.sampleFrame(6_000);
    expect(camera.frameAt).toBe(100);
    video.totalVideoFrames = 15; camera.sampleFrame(6_100);
    expect(camera.frameAt).toBe(6_100);
    camera.stop();
  });
  it('falls back to real presented-frame callbacks when quality counters are unavailable', async () => {
    const { video } = setup();
    Object.defineProperty(video, 'getVideoPlaybackQuality', { value: undefined });
    const camera = await openCamera('C1', 'Synthetic', { deviceId: 'synthetic-device' }, () => undefined);
    video.currentTime = 10; camera.sampleFrame(100);
    expect(camera.frameAt).toBeNull();
    video.requestVideoFrameCallback.mock.calls[0]?.[0](200, {} as VideoFrameCallbackMetadata);
    expect(camera.frameAt).toBe(200);
    video.currentTime = 20; camera.sampleFrame(20_000);
    expect(camera.frameAt).toBe(200);
    camera.stop();
  });
  it('keeps analyzing a detached preview and turns frozen clock-only footage UNKNOWN', async () => {
    vi.useFakeTimers();
    const { video } = setup();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    const session = new OwnerSession();
    session.updateConfig(demoConfig());
    const camera = await openCamera('C1', 'Synthetic', { deviceId: 'synthetic-device' }, () => session.invalidateCamera('C1'));
    session.cameras.set('C1', camera);
    session.config.zones = [{ id: 'Z1', cameraId: 'C1', equipmentId: 'M001', rect: { x: 0, y: 0, w: 1, h: 1 }, enabled: true }];
    const detect = vi.fn(async () => []);
    Object.assign(session, { detector: { detect, dispose: vi.fn() } });
    session.mount();
    try {
      // No DOM mount and no compositor frame callbacks, as on Analytics/Settings.
      for (let frame = 0; frame < 60; frame++) {
        video.totalVideoFrames++; video.currentTime += 0.2;
        await vi.advanceTimersByTimeAsync(200);
      }
      expect(detect).toHaveBeenCalled();
      expect(session.machines.find((item) => item.id === 'M001')?.status).toBe('available');
      for (let step = 0; step < 30; step++) {
        video.currentTime += 0.2;
        await vi.advanceTimersByTimeAsync(200);
      }
      expect(session.machines.find((item) => item.id === 'M001')?.status).toBe('unknown');
      expect(camera.health).toBe('degraded');
    } finally { session.dispose(); }
  });
});
