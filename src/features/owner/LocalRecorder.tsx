import { useEffect, useRef, useState } from 'react';

/** Explicit, silent local capture for a consented demo fallback. Never uploads footage. */
export function LocalRecorder({ video, onRecorded }: { video: HTMLVideoElement; onRecorded: (file: File) => void }) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [download, setDownload] = useState<{ url: string; name: string } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedUrl = useRef<string | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (recorder.current) {
      recorder.current.onstop = null;
      recorder.current.ondataavailable = null;
      if (recorder.current.state !== 'inactive') recorder.current.stop();
    }
    if (savedUrl.current) URL.revokeObjectURL(savedUrl.current);
  }, []);
  function start() {
    try {
      if (!(video.srcObject instanceof MediaStream)) throw new Error('Start a live camera first.');
      if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot record; import a consented video instead.');
      const stream = new MediaStream(video.srcObject.getVideoTracks());
      if (!stream.active) throw new Error('Camera is disconnected.');
      const capture = new MediaRecorder(stream, { videoBitsPerSecond: 1_000_000 });
      recorder.current = capture;
      const chunks: Blob[] = [];
      let failed = false;
      capture.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      capture.onerror = () => { failed = true; setError('Recording failed. Retry or import a consented video.'); };
      capture.onstop = () => {
        if (timer.current) clearTimeout(timer.current);
        recorder.current = null; setRecording(false);
        if (failed || chunks.length === 0) return;
        const extension = capture.mimeType.includes('mp4') ? 'mp4' : 'webm';
        const file = new File(chunks, `gymflow-consented-fallback.${extension}`, { type: capture.mimeType });
        if (savedUrl.current) URL.revokeObjectURL(savedUrl.current);
        savedUrl.current = URL.createObjectURL(file);
        setDownload({ url: savedUrl.current, name: file.name });
        onRecorded(file);
      };
      capture.start(1000); setRecording(true); setError(null);
      timer.current = setTimeout(() => { if (capture.state !== 'inactive') capture.stop(); }, 20_000);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Recording unavailable.'); }
  }
  return <div className="gf-form-row">
    {recording ? <><strong role="status">RECORDING locally · stops after 20 seconds · no audio</strong><button type="button" onClick={() => recorder.current?.stop()}>Stop recording</button></>
      : <button type="button" onClick={start}>I consent — record 20-second local fallback</button>}
    {download && <a href={download.url} download={download.name}>Save fallback outside the repository</a>}
    {download && <span role="status">Recording selected for RECORDED fallback. Save it in Downloads or Movies for reuse.</span>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
