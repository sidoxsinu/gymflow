import { useEffect, useState } from 'react';
import { gymSchema } from '../../shared/gym.js';
import type { Gym } from '../../shared/gym.js';

export async function gymRequest(path: string, options: RequestInit = {}) {
  const response = await fetch(`/api${path}`, options);
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not save this change. Try again.');
  return data;
}
export const localHeaders = { 'Content-Type': 'application/json', 'X-GymFlow-Local': '1' };
export function useGym() {
  const [gym, setGym] = useState<Gym | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const data = await gymRequest('/gym');
        const next = data.gym === null ? null : gymSchema.parse(data.gym);
        if (active) { setGym(next); setError(null); setLoaded(true); }
      } catch { if (active) { setError('Reconnecting to your gym…'); setLoaded(true); } }
    }
    void refresh(); const timer = setInterval(() => { void refresh(); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  return { gym, setGym, loaded, error };
}
