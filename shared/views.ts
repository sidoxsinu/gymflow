import type { ReactNode } from 'react';
import type { MachineStatus, PublicMachine, Snapshot } from './api.js';
import type { CameraHealth, EquipmentEvent, ObservedUtilization, PlanInput, RerouteProposal, SourceMode, WorkoutPlan, WorkoutTemplate } from './domain.js';

export type ConnectionState = 'live' | 'stale' | 'offline';
export interface CameraViewModel {
  id: string; name: string; mode: SourceMode; health: CameraHealth;
  zoneIds: string[]; lastFrameAgeMs: number | null; inferenceFps: number | null;
  error: string | null; preview: ReactNode;
}
export interface OwnerViewProps {
  gymName: string; mode: Snapshot['mode']; connection: ConnectionState;
  machines: PublicMachine[]; cameras: CameraViewModel[];
  utilization: ObservedUtilization[]; events: EquipmentEvent[];
  setup: ReactNode; error: string | null;
  onAddCamera: () => void; onRemoveCamera: (cameraId: string) => void;
  onEditZones: (cameraId: string) => void; onSelectEquipment: (equipmentId: string) => void;
  onManualReport: (equipmentId: string, status: Exclude<MachineStatus, 'unknown'>) => void;
  onReset: () => void;
}
export interface MemberViewProps {
  gymName: string; connection: ConnectionState; mode: Snapshot['mode'];
  machines: PublicMachine[]; plan: WorkoutPlan | null; templates: WorkoutTemplate[];
  recommendation: RerouteProposal | null; error: string | null; nowMs: number;
  onCreatePlan: (input: PlanInput) => void; onApplyReroute: (proposalId: string) => void;
  onStart: (exerciseId: string) => void; onComplete: (exerciseId: string) => void;
  onLock: (exerciseId: string, locked: boolean) => void;
}
