import { useState } from 'react';
import type { OwnerNavSection } from '../../shared/views.js';
import { useOwnerController } from '../features/owner/useOwnerController.js';
import { OwnerView } from '../ui/OwnerView.js';
import { useSnapshot } from './useSnapshot.js';
import { useGym } from './gym-client.js';
import { GymManagement } from './GymManagement.js';
import { OwnerAdvice } from '../features/owner/OwnerAdvice.js';

export default function OwnerRoute() {
  const connection = useSnapshot();
  const owner = useOwnerController(connection);
  const gym = useGym();
  const [section, setSection] = useState<OwnerNavSection>('dashboard');
  return <OwnerView {...owner} gymName={gym.gym?.name ?? owner.gymName}
    activeSection={section} onSectionChange={setSection}
    advice={<OwnerAdvice machines={owner.machines} utilization={owner.utilization} onSelectEquipment={(id) => { setSection('cameras'); owner.onSelectEquipment(id); }} />}
    setup={<><GymManagement gym={gym.gym} onSave={gym.setGym} />{owner.setup}</>}
    error={owner.error ?? connection.error ?? gym.error} />;
}
