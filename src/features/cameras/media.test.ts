import { afterEach, describe, expect, it, vi } from 'vitest';
import { enumerateCameras, openCamera } from './media.js';

class TestVideo extends EventTarget {
  muted = false; playsInline = false; autoplay = false; loop = false; src = ''; srcObject: unknown = null;
  style = { cssText: '' }; stopped = false;
  play = vi.fn(async () => undefined);
  pause = vi.fn(); load = vi.fn(); remove = vi.fn(); removeAttribute = vi.fn();
  requestVideoFrameCallback = vi.fn(() => 9); cancelVideoFrameCallback = vi.fn();
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function setup(video = new TestVideo()) {
  const track = new EventTarget() as EventTarget & { stop: ReturnType<typeof vi.fn> };
  track.stop = vi.fn();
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
});
