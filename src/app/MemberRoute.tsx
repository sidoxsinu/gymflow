import { useMemberController } from '../features/workout/useMemberController.js';
import { MemberView } from '../ui/MemberView.js';
import { useSnapshot } from './useSnapshot.js';

export default function MemberRoute() {
  const connection = useSnapshot();
  const member = useMemberController(connection);
  return <MemberView {...member} error={member.error ?? connection.error} />;
}
