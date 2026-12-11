import { useEffect, useState } from 'react';
import type { OwnerNavSection } from '../../shared/views.js';
import { useOwnerController } from '../features/owner/useOwnerController.js';
import { OwnerView } from '../ui/OwnerView.js';
import { useSnapshot } from './useSnapshot.js';
import { getOwnerSession, setOwnerPasscode, setOwnerSession, setSavedOwnerGym, useGym } from './gym-client.js';
import { GymManagement } from './GymManagement.js';
import { OwnerAdvice } from '../features/owner/OwnerAdvice.js';
import { OwnerAuth } from './OwnerAuth.js';

function sectionFromPath(pathname: string): OwnerNavSection {
  if (pathname === '/owner/cameras') return 'cameras';
  if (pathname === '/owner/equipment') return 'equipment';
  if (pathname === '/owner/analytics' || pathname === '/owner/insights') return 'analytics';
  if (pathname === '/owner/members') return 'members';
  if (pathname === '/owner/settings' || pathname === '/setup') return 'settings';
  return 'dashboard';
}

function pathForSection(section: OwnerNavSection): string {
  return section === 'dashboard' ? '/owner' : `/owner/${section}`;
}

export default function OwnerRoute({
  pathname = typeof window !== 'undefined' ? window.location.pathname : '/owner',
  onNavigate,
}: {
  pathname?: string;
  onNavigate?: (path: string) => void;
}) {
  const connection = useSnapshot();
  const owner = useOwnerController(connection);
  const gym = useGym(true);
  const isLocalHost = typeof window !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const signedOutKey = 'gymflow.owner.signed-out.v1';
  const [accountReady, setAccountReady] = useState(() => {
    const signedOut = typeof sessionStorage !== 'undefined' && sessionStorage.getItem(signedOutKey) === '1';
    return Boolean(getOwnerSession()) || (isLocalHost && !signedOut);
  });
  const [section, setSectionState] = useState<OwnerNavSection>(() => sectionFromPath(pathname));

  useEffect(() => {
    setSectionState(sectionFromPath(pathname));
  }, [pathname]);

  function handleSectionChange(next: OwnerNavSection) {
    setSectionState(next);
    const target = pathForSection(next);
    if (onNavigate && window.location.pathname !== target) onNavigate(target);
  }

  function clearSignedOutFlag() {
    try { sessionStorage.removeItem(signedOutKey); } catch { /* Ignore storage errors. */ }
  }

  function handleLogout() {
    setOwnerSession('');
    setSavedOwnerGym('', '');
    setOwnerPasscode('');
    try {
      sessionStorage.setItem(signedOutKey, '1');
      localStorage.removeItem('gymflow.config.v1');
      localStorage.removeItem('gymflow.local-camera-bindings.v1');
    } catch { /* Ignore storage errors. */ }
    gym.setGym(null);
    window.dispatchEvent(new CustomEvent('gymflow:owner-logout'));
    setAccountReady(false);
  }

  if (!accountReady) {
    return (
      <OwnerAuth
        onAuthenticated={() => { clearSignedOutFlag(); setAccountReady(true); window.location.reload(); }}
        onBack={() => (onNavigate ? onNavigate('/') : (window.location.href = '/'))}
        onLocalContinue={isLocalHost ? () => { clearSignedOutFlag(); setAccountReady(true); window.location.reload(); } : undefined}
      />
    );
  }

  return (
    <OwnerView
      {...owner}
      gymName={gym.gym?.name ?? owner.gymName}
      workspaceReady={Boolean(gym.gym)}
      activeSection={section}
      onSectionChange={handleSectionChange}
      onNavigateHome={() => (onNavigate ? onNavigate('/') : (window.location.href = '/'))}
      onLogout={handleLogout}
      advice={
        <OwnerAdvice
          machines={owner.machines}
          utilization={owner.utilization}
          onSelectEquipment={(id) => {
            handleSectionChange('cameras');
            owner.onSelectEquipment(id);
          }}
        />
      }
      setup={owner.setup}
      management={<GymManagement view="settings" gym={gym.gym} onSave={gym.setGym} onAuthorized={() => { /* Owner account is already active. */ }} />}
      membersManagement={<GymManagement view="members" gym={gym.gym} onSave={gym.setGym} onAuthorized={() => { /* Owner account is already active. */ }} />}
      error={owner.error ?? connection.error ?? gym.error}
    />
  );
}
