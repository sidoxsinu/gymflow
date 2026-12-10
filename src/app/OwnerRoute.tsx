import { useOwnerController } from '../features/owner/useOwnerController.js';
import { OwnerView } from '../ui/OwnerView.js';
import { useSnapshot } from './useSnapshot.js';

export default function OwnerRoute() {
  const connection = useSnapshot();
  const owner = useOwnerController(connection);
  return <OwnerView {...owner} error={owner.error ?? connection.error} />;
}
