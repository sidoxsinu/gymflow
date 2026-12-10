import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;
export const PRODUCER_TTL_MS = 6_000;
export const OBSERVATION_TTL_MS = 5_000;
export const SSE_HEARTBEAT_MS = 5_000;
export const CLIENT_TIMEOUT_MS = 10_000;
export const PUBLISH_INTERVAL_MS = 2_000;
export const idSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const isPlainText = (value: string) => !/[<>]/.test(value) && [...value].every((char) => char.charCodeAt(0) >= 32);
const label = z.string().trim().min(1).max(120).refine(isPlainText, 'Expected plain text');
const reason = z.string().trim().min(1).max(300).refine(isPlainText, 'Expected plain text');
const age = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const statusSchema = z.enum(['available', 'occupied', 'unknown']);
export const modeSchema = z.enum(['live', 'recorded', 'mixed-demo', 'simulated']);

export const publicMachineSchema = z.strictObject({
  id: idSchema, name: label, category: label, location: label.optional(),
  status: statusSchema, conflict: z.boolean(), reason,
  source: z.enum(['camera', 'manual', 'none', 'mixed']),
  lastObservedAgeMs: age.nullable(),
}).superRefine((machine, ctx) => {
  if (machine.status !== 'unknown' && (machine.source === 'none' || machine.lastObservedAgeMs === null)) {
    ctx.addIssue({ code: 'custom', message: 'Known status requires a source and evidence age' });
  }
});
export const machinesSchema = z.array(publicMachineSchema).max(100).superRefine((machines, ctx) => {
  if (new Set(machines.map((machine) => machine.id)).size !== machines.length) {
    ctx.addIssue({ code: 'custom', message: 'Duplicate physical equipment ID' });
  }
});
export const analyzerSnapshotSchema = z.strictObject({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  producerSessionId: idSchema,
  sequence: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  mode: modeSchema,
  machines: machinesSchema,
});
export const snapshotSchema = z.strictObject({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  sessionId: idSchema,
  revision: age,
  serverTime: age,
  analyzerOnline: z.boolean(),
  producerAgeMs: age.nullable(),
  mode: modeSchema,
  machines: machinesSchema,
});
export const heartbeatSchema = snapshotSchema.omit({ machines: true, mode: true });
export const healthSchema = heartbeatSchema;
export type MachineStatus = z.infer<typeof statusSchema>;
export type Mode = z.infer<typeof modeSchema>;
export type PublicMachine = z.infer<typeof publicMachineSchema>;
export type AnalyzerSnapshot = z.infer<typeof analyzerSnapshotSchema>;
export type Snapshot = z.infer<typeof snapshotSchema>;
export type Heartbeat = z.infer<typeof heartbeatSchema>;
export type Health = z.infer<typeof healthSchema>;
export interface PublishReceipt { sessionId: string; revision: number; serverTime: number }
export interface ApiError { error: string }

/** Ages are relative to receipt, never to another device's wall clock. */
export function ageMachines(machines: PublicMachine[], elapsedMs: number, producerOnline: boolean): PublicMachine[] {
  return machines.map((machine) => {
    const lastObservedAgeMs = machine.lastObservedAgeMs === null ? null
      : Math.min(Number.MAX_SAFE_INTEGER, machine.lastObservedAgeMs + Math.max(0, elapsedMs));
    const expired = !producerOnline || (lastObservedAgeMs !== null && lastObservedAgeMs >= OBSERVATION_TTL_MS);
    const uncertain = expired || machine.conflict;
    return { ...machine, lastObservedAgeMs,
      ...(uncertain ? { status: 'unknown' as const,
        reason: expired ? (producerOnline ? 'Evidence expired; awaiting a fresh observation' : 'Analyzer offline; current status unknown')
          : 'Conflicting evidence; current status unknown' } : {}),
    };
  });
}
