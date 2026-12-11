import type { ReactNode } from 'react';
import type { FitnessProfile } from './gym.js';
import type { MachineStatus, PublicMachine, Snapshot } from './api.js';
import type { CameraHealth, EquipmentEvent, HomeEquipment, HomeSpace, ObservedUtilization, PlanInput, RerouteProposal, SourceMode, WorkoutPlan, WorkoutTemplate } from './domain.js';

export type ConnectionState = 'live' | 'stale' | 'offline';
export interface CameraViewModel {
  id: string; name: string; mode: SourceMode; health: CameraHealth;
  zoneIds: string[]; lastFrameAgeMs: number | null; inferenceFps: number | null;
  error: string | null; preview: ReactNode;
}
export type OwnerNavSection = 'dashboard' | 'cameras' | 'equipment' | 'analytics' | 'members' | 'settings';
export interface OwnerViewProps {
  advice?: ReactNode;
  /** Camera, equipment, analytics and member sections unlock after a gym exists. */
  workspaceReady?: boolean;
  activeSection?: OwnerNavSection;
  onSectionChange?: (section: OwnerNavSection) => void;
  gymName: string; mode: Snapshot['mode']; connection: ConnectionState;
  machines: PublicMachine[]; cameras: CameraViewModel[];
  utilization: ObservedUtilization[]; events: EquipmentEvent[];
  setup: ReactNode; management?: ReactNode; membersManagement?: ReactNode; memberInvite?: ReactNode; error: string | null;
  onAddCamera: () => void; onRemoveCamera: (cameraId: string) => void;
  onEditZones: (cameraId: string) => void; onSelectEquipment: (equipmentId: string) => void;
  onManualReport: (equipmentId: string, status: Exclude<MachineStatus, 'unknown'>) => void;
  onReset: () => void;
  onLogout?: () => void;
  onNavigateHome?: () => void;
}
export interface MemberViewProps {
  onRankAlternatives?: () => void;
  alternativeAdvice?: { busy: boolean; message: string | null; ids: string[] };
  profile?: FitnessProfile; profileSlot?: ReactNode; profileLinks?: ReactNode; preferredMode?: 'gym' | 'home';
  onLogout?: () => void; logoutLabel?: string;
  history?: WorkoutPlan[];
  onLogSet?: (exerciseId: string, reps: number) => void;
  onLogInterval?: (exerciseId: string) => void;
  onPreviewBudgetChange?: (durationBudgetSec: number) => void;
  aiGeneration?: { enabled: boolean; busy: boolean; message: string | null };
  onGenerateAiPlan?: (input: PlanInput) => void;
  homeAlternatives?: { exerciseId: string; alternativeId: string; name: string; reason: string }[];
  onSubstitute?: (exerciseId: string, alternativeId: string, planRevision: number) => void;
  homeSetup?: { inventory: HomeEquipment[]; space: HomeSpace };
  gymName: string; connection: ConnectionState; mode: Snapshot['mode'];
  machines: PublicMachine[]; plan: WorkoutPlan | null; templates: WorkoutTemplate[];
  recommendation: RerouteProposal | null; error: string | null; nowMs: number;
  onCreatePlan: (input: PlanInput) => void; onClearPlan?: () => void; onApplyReroute: (proposalId: string) => void;
  onStart: (exerciseId: string) => void; onComplete: (exerciseId: string) => void;
  onLock: (exerciseId: string, locked: boolean) => void;
}
