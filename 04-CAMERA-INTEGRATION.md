# 04 — Camera Integration & Setup

## A. Tonight: MacBook + iPhone

**First 30–45 minutes: validate camera inputs AND iPhone member network sync before building UI.** Reserve the primary iPhone for the member app. Continuity Camera normally needs the phone locked/mounted, so do not plan to use that same iPhone as a camera and interactive member screen simultaneously. Prefer a teammate’s spare phone via Continuity if compatible, a USB webcam, or a second recorded feed; use Mac built-in camera as the default live input.

1. Enable iPhone Continuity Camera in Settings > General > AirPlay & Continuity (label may vary by iOS version). Check Apple's compatibility requirements, same Apple Account with two-factor authentication, Wi-Fi/Bluetooth and proximity; use USB and accept Trust for wired connection.
2. Lock and mount the iPhone stably in landscape, rear cameras facing the demo chairs. MacBook built-in camera faces the same chairs from a different angle. Avoid blocking pathways.
3. Close FaceTime, meeting apps and other camera consumers. Open Chrome on Mac at `http://localhost:8787/owner` (localhost is normally treated as a secure context).
4. Request video permission, enumerate `videoinput` devices; select built-in and iPhone by distinct device IDs. Open two streams and verify both show fresh frames concurrently for at least 2 minutes. Physically wave in each view separately. Do not assume Continuity Camera supports concurrent access in this particular setup.
5. Test disconnect/reconnect, phone lock/orientation, source switches and performance. If concurrency fails, use one live stream plus an imported recording of the same chair from another angle. Do not spend more than 45 minutes debugging pairing. Optional spare USB webcam if available.

### Suggested local API usage

```ts
const permission = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
let cameras: MediaDeviceInfo[];
try {
  cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
} finally {
  permission.getTracks().forEach(t => t.stop());
}
async function openCamera(id: string, video: HTMLVideoElement) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {deviceId: {exact: id}, width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 15}},
    audio: false
  });
  try {
    video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play();
    return stream;
  } catch (err) {
    stream.getTracks().forEach(t => t.stop()); video.srcObject = null; throw err;
  }
}
```

Handle `NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`, `devicechange`, track `ended`/`mute` and frozen frames. Stop tracks on remove/restart and use retry controls. Never request audio. File input via object URL; revoke it on removal. Recorded playback is not live; a paused video becomes stale. Do not synchronize a prerecorded view with live evidence as if they are simultaneous observations of a real machine; use mixed-source fusion only as an explicitly labeled demonstration of ID merging, or use two synchronized consented recorded views for a realistic replay.

## B. Real gym CCTV onboarding (production/optional stretch)

1. Gym owner grants permission and confirms camera/network details with installer. Identify IP cameras or NVR/DVR channels, manufacturer, model, available stream protocols and compatible codecs. Some cloud-only/proprietary systems cannot expose standard streams.
2. Install local connector on authorized gym LAN (small PC/server). Prefer read-only video account. Discover supported ONVIF devices on the same network if available; otherwise enter manufacturer-provided RTSP stream URL or recorder channel URL manually. Do not assume one URL format fits all vendors.
3. Test connection and preview, select lower-resolution substream for inference. Assign internal camera ID and location. Store credentials encrypted on local connector only; redact from logs and browser config. Do not expose the gateway unauthenticated to internet.
4. Convert compatible RTSP into a browser-compatible stream via a local gateway such as go2rtc (WebRTC/MSE/HLS where supported), or run inference entirely at the edge and transmit metadata only. Codec compatibility, CORS, authentication, network and latency must be verified.
5. Register physical machines with stable IDs. Draw separate camera usage zones for each machine in every view where it appears. Same machine = same ID. Validate with staff entering/leaving zones. Mark unmapped/poorly covered equipment unknown.
6. Publish occupancy events with freshness and source health; if a camera fails, drop its stale evidence. Gym member clients never need access to the actual feeds.

### Gateway concept, not an MVP implementation

```yaml
# illustrative go2rtc config; do not commit real credentials
streams:
  gym_cam_01: rtsp://USER:PASSWORD@CAMERA_HOST:554/VENDOR_STREAM_PATH
  gym_cam_02: rtsp://USER:PASSWORD@NVR_HOST:554/VENDOR_CHANNEL_PATH
```

Use vendor docs for paths. Keep configuration private and restrict listener/network access; apply authentication, TLS or a trusted local reverse proxy as appropriate. Verify stream probe and codec compatibility. Do not ship the gateway's management interface publicly.

## C. Phone as network camera (stretch only)

QR-based pairing with WebRTC, short-lived pairing token and authenticated signaling. Phone camera requires HTTPS (a plain LAN HTTP page is generally not sufficient); network isolation, ICE/TURN and iOS browser behavior can complicate a live event. Do not build this until core demo passes. A spare phone can be a Continuity webcam without implementing a mobile app; primary iPhone stays available for the member app.

## D. Blind spots

Prioritize overlapping coverage and calibrated zones; never claim coverage without evidence. Staff can manually report status with a short TTL (default 120s); QR check-in/out is future optional, vulnerable to forgotten checkouts. A manual report cannot erase a reliable camera-present observation. New cameras/sensors are optional deployment decisions, not required by demo.
