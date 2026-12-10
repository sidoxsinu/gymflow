import { useEffect, useState } from 'react';
import type { OwnerNavSection } from '../../shared/views.js';
import { useOwnerController } from '../features/owner/useOwnerController.js';
import { OwnerView } from '../ui/OwnerView.js';
import { useSnapshot } from './useSnapshot.js';
import { useGym } from './gym-client.js';
import { GymManagement } from './GymManagement.js';
import { OwnerAdvice } from '../features/owner/OwnerAdvice.js';

function sectionFromPath(pathname: string): OwnerNavSection {
  if (pathname === '/owner/cameras') return 'cameras';
  if (pathname === '/owner/equipment') return 'equipment';
  if (pathname === '/owner/analytics' || pathname === '/owner/insights') return 'analytics';
  if (pathname === '/owner/members') return 'settings';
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
  const [section, setSectionState] = useState<OwnerNavSection>(() => sectionFromPath(pathname));

  useEffect(() => {
    setSectionState(sectionFromPath(pathname));
  }, [pathname]);

  function handleSectionChange(next: OwnerNavSection) {
    setSectionState(next);
    const target = pathForSection(next);
    if (onNavigate && window.location.pathname !== target) onNavigate(target);
  }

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
            <span> / </span>
            <a href="/demo" onClick={(e) => { if (onNavigate) { e.preventDefault(); onNavigate('/demo'); } }}>Interactive Demo</a>
            <span> / Owner · {section}</span>
          </div>
          <GymManagement gym={gym.gym} onSave={gym.setGym} onAuthorized={() => { /* Refresh owner session once gym token is saved */ }} />
          {owner.setup}
        </>
      }
      error={owner.error ?? connection.error ?? gym.error}
    />
  );
}
