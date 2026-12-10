import { useEffect, useState } from 'react';
import type { OwnerNavSection } from '../../shared/views.js';
import { useOwnerController } from '../features/owner/useOwnerController.js';
import { OwnerView } from '../ui/OwnerView.js';
import { useSnapshot } from './useSnapshot.js';
import { getOwnerSession, useGym } from './gym-client.js';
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
  const [accountReady, setAccountReady] = useState(() => Boolean(getOwnerSession()) || ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname));
  const [section, setSectionState] = useState<OwnerNavSection>(() => sectionFromPath(pathname));

  useEffect(() => {
    setSectionState(sectionFromPath(pathname));
  }, [pathname]);

  function handleSectionChange(next: OwnerNavSection) {
    setSectionState(next);
    const target = pathForSection(next);
    if (onNavigate && window.location.pathname !== target) onNavigate(target);
  }

  if (!accountReady) return <OwnerAuth onAuthenticated={() => { setAccountReady(true); window.location.reload(); }} />;

  return (
    <OwnerView
      {...owner}
      gymName={gym.gym?.name ?? owner.gymName}
      activeSection={section}
      onSectionChange={handleSectionChange}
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
      setup={
        <>
          <div className="gf-owner-breadcrumb">
            <a href="/" onClick={(e) => { if (onNavigate) { e.preventDefault(); onNavigate('/'); } }}>GymFlow Home</a>
            <span> / Owner · {section}</span>
          </div>
          {owner.setup}
        </>
      }
      management={<GymManagement gym={gym.gym} onSave={gym.setGym} onAuthorized={() => { /* Owner account is already active. */ }} />}
      error={owner.error ?? connection.error ?? gym.error}
    />
  );
}
