import { useEffect, useState } from 'react';
import { useGym } from '../../app/gym-client.js';
import { CopyIcon, QrCodeIcon } from '../../ui/icons.js';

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
    <div>
      <div className="gf-card-title-group" style={{ marginBottom: 6 }}>
        <span className="gf-icon-badge" aria-hidden="true"><QrCodeIcon size={17} /></span>
        <div>
          <h2>{gym ? `Join ${gym.name}` : 'Invite members'}</h2>
          <p className="gf-card-sub">Scan to join with live station updates.</p>
        </div>
      </div>
      {url ? <>
        {activeUrls.length > 1 && <label className="gf-card-sub">Address<select className="gf-input" style={{ marginTop: 4 }} value={baseUrl} onChange={(event) => { setSelected(event.target.value); setMessage(''); }}>{activeUrls.map((item) => <option key={item}>{item}</option>)}</select></label>}
        <p style={{ marginTop: 8 }}><a href={url} target="_blank" rel="noreferrer">{url}</a></p>
        <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" style={{ marginTop: 8 }} onClick={() => { void navigator.clipboard.writeText(url).then(() => setMessage('Link copied.')).catch(() => setMessage('Copy the link above.')); }}>
          <CopyIcon size={14} />
          <span>Copy link</span>
        </button>
        {message && <p role="status" className="gf-card-sub" style={{ marginTop: 6 }}>{message}</p>}
      </> : <p role="status">Create your gym in Settings first.</p>}
    </div>
    {url && <img width="176" height="176" src={`/api/local/member-qr.svg?url=${encodeURIComponent(url)}`} alt="Scan to join GymFlow" />}
  </section>;
}
