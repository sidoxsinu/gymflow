import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OwnerSession } from './session.js';
import { openCamera } from '../cameras/media.js';
import type { CameraRuntime } from '../cameras/media.js';
import { CAMERA_BINDINGS_KEY } from '../cameras/bindings.js';
import { CONFIG_KEY, defaultConfig } from '../equipment/config.js';

vi.mock('../cameras/media.js', () => ({
  openCamera: vi.fn(), enumerateCameras: vi.fn(), cameraError: () => 'Synthetic camera failure',
}));
const sessions: OwnerSession[] = [];
const syntheticToken = 'S'.repeat(40);
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(OwnerSession.prototype, 'ensureDetector').mockResolvedValue();
});
afterEach(() => {
  for (const session of sessions.splice(0)) session.dispose();
  vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.clearAllMocks();
});
function setup(permission: PermissionState = 'granted', saved = true) {
  const stored = new Map<string, string>();
  const config = defaultConfig();
  if (saved) {
    config.cameras = [{ id: 'C1', name: 'Saved source', mode: 'live' }];
    stored.set(CONFIG_KEY, JSON.stringify(config));
    stored.set(CAMERA_BINDINGS_KEY, JSON.stringify([['C1', 'private-device-id']]));
  }
  vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) });
  vi.stubGlobal('location', { hostname: 'localhost' });
  const query = vi.fn(async () => ({ state: permission }));
  const enumerateDevices = vi.fn(async () => [{ kind: 'videoinput', deviceId: 'private-device-id', label: 'Synthetic webcam' }]);
  const mediaDevices = { enumerateDevices, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('navigator', { permissions: { query }, mediaDevices });
  const requests: { path: string; init?: RequestInit }[] = [];
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    requests.push({ path, ...(init ? { init } : {}) });
    return path === '/api/local/session'
      ? Response.json({ token: syntheticToken, memberUrls: ['http://192.168.1.2:8787/workout'] })
      : new Response(null, { status: 204 });
  });
  vi.stubGlobal('fetch', fetcher);
  vi.mocked(openCamera).mockImplementation(async (id, name) => ({
    id, name, deviceId: 'private-device-id', mode: 'live', health: 'starting', error: null,
    stopped: false, obstructed: false, frameAt: null, processedTime: -1, boxes: [], inferenceFps: null,
    video: { currentTime: 0 } as HTMLVideoElement, sampleFrame: () => false, stop: vi.fn(),
  }));
  const session = new OwnerSession(); sessions.push(session);
  return { session, stored, query, enumerateDevices, requests, fetcher, mediaDevices };
}
describe('automatic local owner session', () => {
  it('authorizes locally, restores only the saved granted camera, and never stores or publishes credentials/device IDs', async () => {
    const { session, stored, requests } = setup(); session.mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(session.publishing).toBe(true);
    expect(session.memberUrls).toEqual(['http://192.168.1.2:8787/workout']);
    expect(requests[0]).toMatchObject({ path: '/api/local/session', init: { method: 'POST', headers: { 'X-GymFlow-Local': '1' }, cache: 'no-store' } });
    expect(openCamera).toHaveBeenCalledWith('C1', 'Saved source', { deviceId: 'private-device-id' }, expect.any(Function));
    expect([...stored.values()].join()).not.toContain(syntheticToken);
    expect(JSON.stringify(session.config)).not.toContain('private-device-id');
    expect(requests.filter((item) => item.path === '/api/analyzer/snapshot').every((item) => !String(item.init?.body).includes('private-device-id'))).toBe(true);
    expect(requests.every((item) => !item.path.includes(syntheticToken))).toBe(true);
  });
  it.each(['prompt', 'denied'] as const)('does not prompt or restore when camera permission is %s', async (permission) => {
    const { session, enumerateDevices } = setup(permission); session.mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(openCamera).not.toHaveBeenCalled(); expect(enumerateDevices).not.toHaveBeenCalled();
  });
  it('requires explicit Start when the camera permission query is unsupported', async () => {
    const { session, query } = setup(); query.mockRejectedValue(new TypeError('Unsupported descriptor'));
    session.mount(); await vi.advanceTimersByTimeAsync(0);
    expect(openCamera).not.toHaveBeenCalled();
    await session.startLiveCamera('C1', 'Saved source');
    expect(openCamera).toHaveBeenCalledOnce();
  });
  it('starts the default camera with one explicit action without a preliminary permission capture', async () => {
    const { session } = setup('prompt', false); session.mount(); await vi.advanceTimersByTimeAsync(0);
    await session.startLiveCamera();
    expect(openCamera).toHaveBeenCalledWith(expect.any(String), expect.any(String), { deviceId: 'private-device-id' }, expect.any(Function));
    expect(openCamera).toHaveBeenCalledOnce();
  });
  it('does not autoauthorize or restore on a LAN owner URL', async () => {
    const { session, fetcher } = setup(); vi.stubGlobal('location', { hostname: '192.168.1.2' });
    session.mount(); await vi.advanceTimersByTimeAsync(0);
    expect(fetcher).not.toHaveBeenCalled(); expect(openCamera).not.toHaveBeenCalled();
  });
  it('bounds authorization retries and permits explicit recovery', async () => {
    const { session, fetcher } = setup('prompt');
    fetcher.mockRejectedValue(new Error('Synthetic offline'));
    session.mount(); await vi.advanceTimersByTimeAsync(100_000);
    expect(fetcher).toHaveBeenCalledTimes(6);
    expect(session.localAuthorizationState).toContain('Retry');
    fetcher.mockResolvedValue(Response.json({ token: syntheticToken, memberUrls: [] }));
    await session.authorizeLocal();
    expect(session.publishing).toBe(true);
  });
  it('keeps manual disconnect through pending authorization, timers, and remount', async () => {
    const { session, fetcher } = setup('prompt');
    let resolve!: (response: Response) => void;
    fetcher.mockImplementation(() => new Promise<Response>((done) => { resolve = done; }));
    session.mount(); session.disconnect();
    resolve(Response.json({ token: syntheticToken, memberUrls: [] }));
    await vi.advanceTimersByTimeAsync(60_000);
    session.dispose(); session.mount(); await vi.advanceTimersByTimeAsync(60_000);
    expect(fetcher).toHaveBeenCalledOnce(); expect(session.publishing).toBe(false);
    expect(session.localAuthorizationState).toBe('Disconnected by you');
  });
  it('reauthorizes after a relay 401 without another camera start or saved secret', async () => {
    const { session, fetcher } = setup('prompt');
    let snapshots = 0; let sessionsFetched = 0;
    fetcher.mockImplementation(async (path) => {
      if (path === '/api/local/session') { sessionsFetched++; return Response.json({ token: syntheticToken, memberUrls: [] }); }
      return new Response(null, { status: ++snapshots === 1 ? 401 : 204 });
    });
    session.mount(); await vi.advanceTimersByTimeAsync(1_100);
    expect(sessionsFetched).toBe(2); expect(session.publishing).toBe(true);
    expect(session.publisherState).toBe('Publishing occupancy metadata');
    expect(openCamera).not.toHaveBeenCalled();
  });
  it('waits six seconds on a competing relay lease instead of flooding writes', async () => {
    const { session, fetcher } = setup('prompt');
    fetcher.mockImplementation(async (path) => path === '/api/local/session'
      ? Response.json({ token: syntheticToken, memberUrls: [] }) : new Response(null, { status: 409 }));
    session.mount(); await vi.advanceTimersByTimeAsync(5_999);
    expect(fetcher.mock.calls.filter(([path]) => path === '/api/analyzer/snapshot')).toHaveLength(1);
    expect(session.publisherState).toContain('Waiting');
    await vi.advanceTimersByTimeAsync(251);
    expect(fetcher.mock.calls.filter(([path]) => path === '/api/analyzer/snapshot')).toHaveLength(2);
  });
  it('leaves a secondary tab read-only until its Web Lock is acquired', async () => {
    const { session, fetcher, mediaDevices } = setup('prompt');
    const request = vi.fn<(name: string, options: { signal: AbortSignal }, callback: () => Promise<void>) => Promise<void>>(() => new Promise(() => undefined));
    vi.stubGlobal('navigator', { locks: { request }, mediaDevices });
    session.mount(); await vi.advanceTimersByTimeAsync(0);
    await session.startLiveCamera();
    expect(fetcher).not.toHaveBeenCalled(); expect(openCamera).not.toHaveBeenCalled();
    expect(session.localAuthorizationState).toContain('Waiting');
    const held = request.mock.calls[0]![2]();
    await vi.advanceTimersByTimeAsync(0);
    expect(session.publishing).toBe(true);
    session.dispose(); await held;
    expect(request.mock.calls[0]![1].signal.aborted).toBe(true);
  });
  it.each(['stop', 'reset'] as const)('does not restore saved sources after intentional %s, including after reload', async (action) => {
    const { session, stored, query } = setup();
    let resolve!: (value: { state: PermissionState }) => void;
    query.mockImplementation(() => new Promise((done) => { resolve = done; }));
    session.mount(); await vi.advanceTimersByTimeAsync(0);
    if (action === 'stop') session.stopCamera('C1'); else session.reset();
    resolve({ state: 'granted' }); await vi.advanceTimersByTimeAsync(0);
    expect(openCamera).not.toHaveBeenCalled();
    expect(JSON.parse(stored.get(CAMERA_BINDINGS_KEY)!)).toEqual([]);
    session.dispose(); query.mockResolvedValue({ state: 'granted' });
    const next = new OwnerSession(); sessions.push(next); next.mount(); await vi.advanceTimersByTimeAsync(0);
    expect(openCamera).not.toHaveBeenCalled();
  });
  it('releases a camera whose async open completes after Stop', async () => {
    const { session } = setup();
    let resolve!: (runtime: CameraRuntime) => void;
    vi.mocked(openCamera).mockImplementation(() => new Promise((done) => { resolve = done; }));
    session.mount(); await vi.advanceTimersByTimeAsync(0);
    session.stopCamera('C1');
    const stop = vi.fn(); resolve({ stop } as unknown as CameraRuntime);
    await vi.advanceTimersByTimeAsync(0);
    expect(stop).toHaveBeenCalledOnce(); expect(session.cameras.size).toBe(0);
  });
  it('reuses the sole inactive legacy live slot instead of creating an unmapped replacement', async () => {
    const { session, stored } = setup(); stored.delete(CAMERA_BINDINGS_KEY);
    const legacy = new OwnerSession(); sessions.push(legacy); legacy.mount(); await vi.advanceTimersByTimeAsync(0);
    await legacy.startLiveCamera();
    expect(openCamera).toHaveBeenCalledWith('C1', 'Saved source', { deviceId: 'private-device-id' }, expect.any(Function));
    expect(legacy.config.cameras).toHaveLength(1);
    expect(session.cameras.size).toBe(0);
  });
  it('requires explicit slot selection when legacy mappings are ambiguous', async () => {
    const { session } = setup('prompt');
    session.config.cameras.push({ id: 'C2', name: 'Other view', mode: 'live' });
    // Neither visible device has a known saved binding to disambiguate the slots.
    Object.assign(session, { cameraBindings: new Map() });
    session.mount(); await vi.advanceTimersByTimeAsync(0);
    await session.startLiveCamera();
    expect(openCamera).not.toHaveBeenCalled(); expect(session.error).toContain('Choose a saved camera slot');
    await session.startLiveCamera('C2'); expect(openCamera).toHaveBeenCalledWith('C2', 'Other view', expect.any(Object), expect.any(Function));
  });
  it('restores an unplugged saved camera on device change but never restarts an intentionally stopped source', async () => {
    const { session, stored, enumerateDevices, mediaDevices } = setup();
    session.mount(); await vi.advanceTimersByTimeAsync(0);
    const deviceChange = mediaDevices.addEventListener.mock.calls[0]![1] as () => void;
    const stop = session.cameras.get('C1')!.stop;
    enumerateDevices.mockResolvedValue([]); deviceChange(); await vi.advanceTimersByTimeAsync(0);
    expect(stop).toHaveBeenCalled(); expect(session.cameras.size).toBe(0);
    expect(stored.get(CAMERA_BINDINGS_KEY)).toContain('private-device-id');
    enumerateDevices.mockResolvedValue([{ kind: 'videoinput', deviceId: 'private-device-id', label: 'Synthetic webcam' }]);
    deviceChange(); await vi.advanceTimersByTimeAsync(0);
    expect(openCamera).toHaveBeenCalledTimes(2);
    session.stopCamera('C1'); deviceChange(); await vi.advanceTimersByTimeAsync(0);
    expect(openCamera).toHaveBeenCalledTimes(2);
  });
  it('refreshes authorization and LAN URLs on online/resume after bounded retries, respecting manual disconnect', async () => {
    const { session, fetcher } = setup('prompt');
    const browserEvents = new EventTarget(); const visibilityEvents = new EventTarget();
    vi.stubGlobal('addEventListener', browserEvents.addEventListener.bind(browserEvents));
    vi.stubGlobal('removeEventListener', browserEvents.removeEventListener.bind(browserEvents));
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: visibilityEvents.addEventListener.bind(visibilityEvents), removeEventListener: visibilityEvents.removeEventListener.bind(visibilityEvents) });
    fetcher.mockRejectedValue(new Error('Synthetic offline')); session.mount();
    await vi.advanceTimersByTimeAsync(100_000); expect(fetcher).toHaveBeenCalledTimes(6);
    fetcher.mockImplementation(async (path) => path === '/api/local/session'
      ? Response.json({ token: syntheticToken, memberUrls: ['http://192.168.1.9:8787/workout'] }) : new Response(null, { status: 204 }));
    browserEvents.dispatchEvent(new Event('online')); await vi.advanceTimersByTimeAsync(0);
    expect(session.memberUrls).toEqual(['http://192.168.1.9:8787/workout']);
    fetcher.mockImplementation(async (path) => path === '/api/local/session'
      ? Response.json({ token: syntheticToken, memberUrls: ['http://192.168.2.9:8787/workout'] }) : new Response(null, { status: 204 }));
    visibilityEvents.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0);
    expect(session.memberUrls).toEqual(['http://192.168.2.9:8787/workout']);
    session.disconnect(); const count = fetcher.mock.calls.length;
    browserEvents.dispatchEvent(new Event('online')); visibilityEvents.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(60_000); expect(fetcher).toHaveBeenCalledTimes(count);
  });
});
