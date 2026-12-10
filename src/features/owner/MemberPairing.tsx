import { useEffect, useState } from 'react';
import { useGym } from '../../app/gym-client.js';

export function MemberPairing({ urls }: { urls: string[] }) {
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const [fallbackUrls, setFallbackUrls] = useState<string[]>([]);
  const { gym } = useGym(true);
  useEffect(() => {
    if (urls.length > 0) return;
    let active = true;
    fetch('/api/local/member-urls')
      .then((res) => (res.ok ? res.json() as Promise<{ memberUrls?: string[] }> : null))
      .then((data) => { if (active && Array.isArray(data?.memberUrls)) setFallbackUrls(data.memberUrls); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [urls.length]);
  const activeUrls = urls.length > 0 ? urls : fallbackUrls;
  const baseUrl = activeUrls.includes(selected) ? selected : activeUrls[0];
  const url = baseUrl && gym ? `${baseUrl}?join=${gym.joinCode}` : baseUrl;
  return <section id="gf-member-connect" className="gf-member-pairing" aria-label="Invite members">
    <div><h2>{gym ? `Join ${gym.name}` : 'Invite members'}</h2><p>Scan the QR code to join.</p>
      {url ? <>
        {activeUrls.length > 1 && <label>Address<select value={baseUrl} onChange={(event) => { setSelected(event.target.value); setMessage(''); }}>{activeUrls.map((item) => <option key={item}>{item}</option>)}</select></label>}
        <p><a href={url} target="_blank" rel="noreferrer">{url}</a></p>
        <button type="button" onClick={() => { void navigator.clipboard.writeText(url).then(() => setMessage('Link copied.')).catch(() => setMessage('Copy the link above.')); }}>Copy link</button>
        <p role="status">{message}</p>
      </> : <p role="status">Set up your gym first.</p>}
    </div>
    {url && <img width="176" height="176" src={`/api/local/member-qr.svg?url=${encodeURIComponent(url)}`} alt="Scan to join GymFlow" />}
  </section>;
}
