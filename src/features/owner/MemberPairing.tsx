import { useState } from 'react';
import { useGym } from '../../app/gym-client.js';

export function MemberPairing({ urls }: { urls: string[] }) {
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const { gym } = useGym();
  const baseUrl = urls.includes(selected) ? selected : urls[0];
  const url = baseUrl && gym ? `${baseUrl}?join=${gym.joinCode}` : baseUrl;
  return <section id="gf-member-connect" className="gf-member-pairing" aria-label="Connect your iPhone">
    <div><h2>{gym ? `Join ${gym.name}` : 'Connect your iPhone'}</h2><p>Use the same Wi-Fi, then scan with your iPhone camera. A short fitness profile is all you need.</p>
      {url ? <>
        {urls.length > 1 && <label>Wi-Fi address<select value={baseUrl} onChange={(event) => { setSelected(event.target.value); setMessage(''); }}>{urls.map((item) => <option key={item}>{item}</option>)}</select></label>}
        <p><a href={url} target="_blank" rel="noreferrer">{url}</a></p>
        <button type="button" onClick={() => { void navigator.clipboard.writeText(url).then(() => setMessage('Address copied.')).catch(() => setMessage('Select and copy the address above.')); }}>Copy member address</button>
        <p role="status">{message}</p>
      </> : <p role="status">Connect this Mac to private Wi-Fi. The member address will appear automatically.</p>}
    </div>
    {url && <img width="176" height="176" src={`/api/local/member-qr.svg?url=${encodeURIComponent(url)}`} alt={`Scan to open GymFlow at ${url}`} />}
  </section>;
}
