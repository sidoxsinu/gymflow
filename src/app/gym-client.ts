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
const ownerPasscodeKey = 'gymflow.owner.passcode.v1';
const ownerGymIdKey = 'gymflow.owner.gymId.v1';
const ownerTokenKey = 'gymflow.owner.token.v1';
const ownerSessionKey = 'gymflow.owner.session.v1';

export function getOwnerSession(): string {
  try { return localStorage.getItem(ownerSessionKey) ?? ''; } catch { return ''; }
}
export function setOwnerSession(token: string) {
  try {
    if (token) localStorage.setItem(ownerSessionKey, token);
    else localStorage.removeItem(ownerSessionKey);
  } catch { /* Ignore storage errors. */ }
}

export function getOwnerPasscode(): string {
  try { return sessionStorage.getItem(ownerPasscodeKey) ?? ''; } catch { return ''; }
}
export function setOwnerPasscode(passcode: string) {
  try {
    if (passcode) sessionStorage.setItem(ownerPasscodeKey, passcode);
    else sessionStorage.removeItem(ownerPasscodeKey);
  } catch { /* Ignore storage errors. */ }
}
export function getSavedOwnerGym(): { gymId: string; ownerToken: string } | null {
  try {
    const gymId = localStorage.getItem(ownerGymIdKey) ?? '';
    const ownerToken = localStorage.getItem(ownerTokenKey) ?? '';
    return gymId && ownerToken ? { gymId, ownerToken } : null;
  } catch { return null; }
}
export function setSavedOwnerGym(gymId: string, ownerToken: string) {
  try {
    if (gymId && ownerToken) {
      localStorage.setItem(ownerGymIdKey, gymId);
      localStorage.setItem(ownerTokenKey, ownerToken);
    } else {
      localStorage.removeItem(ownerGymIdKey);
      localStorage.removeItem(ownerTokenKey);
    }
  } catch { /* Ignore storage errors. */ }
}
export function ownerHeaders(jsonContent = true): Record<string, string> {
  const passcode = getOwnerPasscode();
  const saved = getSavedOwnerGym();
  return {
    ...(jsonContent ? { 'Content-Type': 'application/json' } : {}),
    'X-GymFlow-Local': '1',
    ...(passcode ? { 'X-Owner-Passcode': passcode } : {}),
    ...(saved ? { 'X-Gym-Id': saved.gymId, 'X-Owner-Token': saved.ownerToken } : {}),
    ...(getOwnerSession() ? { Authorization: `Bearer ${getOwnerSession()}` } : {}),
  };
}

export function useGym(preferSavedOwner = false) {
  const [gym, setGym] = useState<Gym | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const join = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('join') : null;
        const savedOwner = preferSavedOwner ? getSavedOwnerGym() : null;
        if (preferSavedOwner && !savedOwner) {
          const isLocal = typeof window !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
          if (!isLocal) {
            if (active) { setGym(null); setError(null); setLoaded(true); }
            return;
          }
        }
        const savedMemberGymId = !preferSavedOwner && typeof localStorage !== 'undefined'
          ? localStorage.getItem('gymflow.membership.gymId.v1')
          : null;
        const query = join
          ? `/gym?join=${encodeURIComponent(join)}`
          : savedOwner
            ? `/gym?id=${encodeURIComponent(savedOwner.gymId)}`
            : savedMemberGymId
              ? `/gym?id=${encodeURIComponent(savedMemberGymId)}`
              : '/gym';
        const data = await gymRequest(query, savedOwner ? { headers: ownerHeaders(false) } : {});
        const next = data.gym === null ? null : gymSchema.parse(data.gym);
        if (active) { setGym(next); setError(null); setLoaded(true); }
      } catch { if (active) { setError('Reconnecting to your gym…'); setLoaded(true); } }
    }
    void refresh(); const timer = setInterval(() => { void refresh(); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [preferSavedOwner]);
  return { gym, setGym, loaded, error };
}
