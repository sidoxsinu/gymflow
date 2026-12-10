import { z } from 'zod';
import { idSchema, statusSchema } from './api.js';
import type { MachineStatus, Mode } from './api.js';

export type SourceMode = 'live' | 'recorded' | 'simulated';
export type CameraHealth = 'starting' | 'online' | 'offline' | 'degraded';
export type ZoneEvidence = 'present' | 'empty' | 'unknown';
export const rectSchema = z.strictObject({
  x: z.number().min(0).max(1), y: z.number().min(0).max(1),
  w: z.number().positive().max(1), h: z.number().positive().max(1),
}).refine((rect) => rect.x + rect.w <= 1 && rect.y + rect.h <= 1, 'Rectangle must fit within the frame');
export type Rect = z.infer<typeof rectSchema>;
export interface Equipment { id: string; name: string; category: string; location?: string }
export interface Camera { id: string; name: string; mode: SourceMode; deviceId?: string }
export interface Zone { id: string; cameraId: string; equipmentId: string; rect: Rect; enabled: boolean }
export interface Observation {
  zoneId: string; cameraId: string; equipmentId: string; evidence: ZoneEvidence;
  observedAtMs: number; mode: SourceMode; score?: number; reason: string;
}
export interface EquipmentState {
  equipmentId: string; status: MachineStatus; sinceMs: number; updatedAtMs: number;
  lastKnown?: { status: 'available' | 'occupied'; atMs: number };
  sourceModes: (SourceMode | 'manual')[]; conflict: boolean; reason: string; activeZoneIds: string[];
}
export interface ManualReport {
  equipmentId: string; status: 'available' | 'occupied'; createdAtMs: number; expiresAtMs: number; reason: string;
}
export interface OccupancyThresholds { entryMs: number; exitMs: number; observationTtlMs: number; manualTtlMs: number }
export interface EquipmentEvent {
  id: string; equipmentId: string; previous: MachineStatus; status: MachineStatus;
  atMs: number; reason: string; mode: Mode;
}
export interface ObservedUtilization {
  equipmentId: string; mode: Mode; knownSeconds: number; occupiedSeconds: number;
  unknownSeconds: number; utilization: number | null; coverage: number | null;
}
export type HomeEquipment = 'bodyweight' | 'mat' | 'dumbbells' | 'resistance-band';
export type HomeSpace = 'standing' | 'mat' | 'large';
export const exerciseSchema = z.strictObject({
  id: idSchema, name: z.string().trim().min(1).max(120),
  originalIndex: z.number().int().nonnegative(),
  eligibleEquipmentIds: z.array(idSchema).max(100),
  durationSec: z.number().int().positive().max(86_400),
  sets: z.number().int().positive().max(100), reps: z.number().int().positive().max(1_000).optional(),
  restSec: z.number().int().nonnegative().max(3_600), prerequisites: z.array(idSchema).max(100),
  locked: z.boolean(), state: z.enum(['pending', 'in-progress', 'completed']),
  earliestStartMs: z.number().int().nonnegative().optional(),
  startedAtMs: z.number().int().nonnegative().optional(), completedAtMs: z.number().int().nonnegative().optional(),
  approvedAlternativeIds: z.array(idSchema).max(100),
  loggedSets: z.array(z.strictObject({ reps: z.number().int().min(1).max(1000).optional(), durationSec: z.number().int().positive().max(86_400).optional(), completedAtMs: z.number().int().nonnegative() }).refine((set) => (set.reps !== undefined) !== (set.durationSec !== undefined), 'Log repetitions or interval seconds')).max(100).optional(),
  substitutedFrom: z.string().trim().min(1).max(120).optional(),
  homeRequirements: z.array(z.enum(['bodyweight', 'mat', 'dumbbells', 'resistance-band'])).optional(),
  minimumSpace: z.enum(['standing', 'mat', 'large']).optional(),
});
export const workoutPlanSchema = z.strictObject({
  version: z.literal(1), id: idSchema, name: z.string().trim().min(1).max(120),
  mode: z.enum(['gym', 'home']), revision: z.number().int().nonnegative(),
  durationBudgetSec: z.number().int().positive().max(86_400),
  generation: z.enum(['curated-rules', 'ai-selection']).optional(),
  startedAtMs: z.number().int().nonnegative().optional(),
  exercises: z.array(exerciseSchema).min(1).max(100),
}).superRefine((plan, ctx) => {
  const ids = new Set(plan.exercises.map((exercise) => exercise.id));
  if (ids.size !== plan.exercises.length) ctx.addIssue({ code: 'custom', message: 'Exercise IDs must be unique' });
  if (new Set(plan.exercises.map((exercise) => exercise.originalIndex)).size !== plan.exercises.length) {
    ctx.addIssue({ code: 'custom', message: 'Original indices must be unique' });
  }
  if (plan.exercises.filter((exercise) => exercise.state === 'in-progress').length > 1) {
    ctx.addIssue({ code: 'custom', message: 'Only one exercise may be in progress' });
  }
  for (const exercise of plan.exercises) {
    const logs = exercise.loggedSets ?? [];
    if (logs.length > exercise.sets || (logs.length > 0 && exercise.state === 'pending')) ctx.addIssue({ code: 'custom', message: 'Invalid logged set count or state' });
    if (logs.some((log, index) => exercise.startedAtMs === undefined || log.completedAtMs < exercise.startedAtMs || (index > 0 && log.completedAtMs < logs[index - 1]!.completedAtMs) || (exercise.completedAtMs !== undefined && log.completedAtMs > exercise.completedAtMs))) ctx.addIssue({ code: 'custom', message: 'Invalid logged set timestamps' });
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const byId = new Map(plan.exercises.map((exercise) => [exercise.id, exercise]));
  function visit(id: string): boolean {
    if (visiting.has(id) || !ids.has(id)) return false;
    if (visited.has(id)) return true;
    visiting.add(id);
    for (const prerequisite of byId.get(id)?.prerequisites ?? []) if (!visit(prerequisite)) return false;
    visiting.delete(id);
    visited.add(id);
    return true;
  }
  if (![...ids].every(visit)) ctx.addIssue({ code: 'custom', message: 'Prerequisites must reference an acyclic exercise graph' });
});
export type Exercise = z.infer<typeof exerciseSchema>;
export type WorkoutPlan = z.infer<typeof workoutPlanSchema>;
export interface PlanInput {
  templateId: string; durationBudgetSec: number; mode: 'gym' | 'home'; lockedExerciseIds: string[];
  homeInventory?: HomeEquipment[]; homeSpace?: HomeSpace; aiPrompt?: string;
}
export interface WorkoutTemplate { id: string; name: string; exercises: Exercise[] }
export interface RerouteProposal {
  id: string; planId: string; planRevision: number; snapshotSessionId: string; snapshotRevision: number;
  oldRemainingOrder: string[]; newRemainingOrder: string[]; reason: string;
  nextExerciseId: string | null; equipmentId: string | null;
  /** Blocks starting another exercise; a pending-only reorder can still be applied while active. */
  blocked: boolean; timeBudgetWarning: string | null;
}
export const equipmentConfigSchema = z.strictObject({
  version: z.literal(1), gymName: z.string().trim().min(1).max(120),
  equipment: z.array(z.strictObject({ id: idSchema, name: z.string().min(1).max(120),
    category: z.string().min(1).max(120), location: z.string().max(120).optional() })).max(100),
  cameras: z.array(z.strictObject({ id: idSchema, name: z.string().min(1).max(120),
    mode: z.enum(['live', 'recorded', 'simulated']) })).max(16),
  zones: z.array(z.strictObject({ id: idSchema, cameraId: idSchema, equipmentId: idSchema,
    rect: rectSchema, enabled: z.boolean() })).max(500),
}).superRefine((config, ctx) => {
  for (const list of [config.equipment, config.cameras, config.zones]) {
    if (new Set(list.map((item) => item.id)).size !== list.length) ctx.addIssue({ code: 'custom', message: 'Duplicate configuration ID' });
  }
  for (const zone of config.zones) {
    if (!config.equipment.some((item) => item.id === zone.equipmentId) || !config.cameras.some((item) => item.id === zone.cameraId)) {
      ctx.addIssue({ code: 'custom', message: 'Zone references missing equipment or camera' });
    }
  }
});
export type EquipmentConfig = z.infer<typeof equipmentConfigSchema>;
export const manualReportSchema = z.strictObject({
  equipmentId: idSchema, status: statusSchema.exclude(['unknown']),
  createdAtMs: z.number().nonnegative(), expiresAtMs: z.number().nonnegative(),
  reason: z.string().trim().min(1).max(300),
}).refine((report) => report.expiresAtMs > report.createdAtMs && report.expiresAtMs - report.createdAtMs <= 120_000,
  'Manual reports must expire within 120 seconds');
