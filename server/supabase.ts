import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EquipmentConfig, EquipmentEvent, WorkoutPlan } from '../shared/domain.js';
import type { Snapshot } from '../shared/api.js';
import type { FitnessProfile, Gym } from '../shared/gym.js';
import type { OwnerAccount } from './owner-auth.js';

export interface StoredMemberRow {
  id: string;
  profile: FitnessProfile;
  joinedAt: number;
  active: boolean;
  tokenHash: string;
}

export interface SupabaseBridge {
  configured: boolean;
  urlHost: string | null;
  ping(): Promise<boolean>;
  loadLatestGym(): Promise<{ gym: Gym; members: StoredMemberRow[] } | null>;
  loadGymById(gymId: string): Promise<{ gym: Gym; members: StoredMemberRow[] } | null>;
  loadGymByJoinCode(joinCode: string): Promise<{ gym: Gym; members: StoredMemberRow[] } | null>;
  upsertGym(gym: Gym): Promise<void>;
  upsertMember(gymId: string, member: StoredMemberRow): Promise<void>;
  updateMemberActive(memberId: string, active: boolean): Promise<void>;
  loadGymConfig(gymId: string): Promise<EquipmentConfig | null>;
  saveGymConfig(gymId: string, config: EquipmentConfig): Promise<void>;
  loadWorkoutSessions(memberId: string): Promise<WorkoutPlan[]>;
  upsertWorkoutSession(gymId: string | null, memberId: string | null, plan: WorkoutPlan): Promise<void>;
  recordEquipmentEvent(gymId: string, event: EquipmentEvent): Promise<void>;
  loadEquipmentEvents(gymId: string, limit?: number): Promise<EquipmentEvent[]>;
  saveRelaySnapshot(gymId: string, snapshot: Snapshot): Promise<void>;
  loadRelaySnapshot(gymId: string): Promise<Snapshot | null>;
  loadOwnerByEmail(email: string): Promise<OwnerAccount | null>;
  loadOwnerById(id: string): Promise<OwnerAccount | null>;
  upsertOwner(owner: OwnerAccount): Promise<void>;
}

/** Optional server-side Supabase Postgres bridge. Never exposes server credentials to clients. */
export function createSupabaseBridge(options: {
  url?: string;
  serviceRoleKey?: string;
  anonKey?: string;
  serverEmail?: string;
  serverPassword?: string;
} = {}): SupabaseBridge {
  const rawUrl = (options.url ?? process.env.SUPABASE_URL ?? '').trim();
  const serviceKey = (options.serviceRoleKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const anonKey = (options.anonKey ?? process.env.SUPABASE_ANON_KEY ?? '').trim();
  const serverEmail = (options.serverEmail ?? process.env.SUPABASE_SERVER_EMAIL ?? '').trim();
  const serverPassword = (options.serverPassword ?? process.env.SUPABASE_SERVER_PASSWORD ?? '').trim();
  let urlHost: string | null = null;
  let client: SupabaseClient | null = null;
  let authReady: Promise<boolean> | null = null;
  const usesScopedAuth = !serviceKey && Boolean(anonKey && serverEmail && serverPassword);

  if (rawUrl && (serviceKey || usesScopedAuth)) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        urlHost = parsed.host;
        client = createClient(rawUrl, serviceKey || anonKey, {
          auth: { persistSession: false, autoRefreshToken: usesScopedAuth },
        });
      }
    } catch {
      client = null;
    }
  }

  async function ensureClient(): Promise<SupabaseClient | null> {
    if (!client) return null;
    if (!usesScopedAuth) return client;
    if (!authReady) {
      authReady = client.auth.signInWithPassword({ email: serverEmail, password: serverPassword })
        .then(({ error }) => !error)
        .catch(() => false);
    }
    const ok = await authReady;
    if (!ok) {
      authReady = null;
      return null;
    }
    return client;
  }

  async function hydrateGymRow(active: SupabaseClient, rawRow: unknown): Promise<{ gym: Gym; members: StoredMemberRow[] }> {
    const row = rawRow as { id: string; name: string; location: string; join_code: string; created_at: string };
    const gym: Gym = {
      id: row.id,
      name: row.name,
      location: row.location ?? '',
      joinCode: row.join_code,
      createdAt: Date.parse(row.created_at) || Date.now(),
    };
    const { data: membersData } = await active.from('gym_members').select('*').eq('gym_id', gym.id).order('joined_at', { ascending: true }).limit(500);
    const members: StoredMemberRow[] = (membersData ?? []).map((item) => {
      const m = item as {
        id: string; display_name: string; goal: FitnessProfile['goal']; level: FitnessProfile['level'];
        preferred_equipment_ids: string[]; time_budget_minutes: number; active: boolean; token_hash: string; joined_at: string;
      };
      return {
        id: m.id,
        profile: {
          displayName: m.display_name,
          goal: m.goal,
          level: m.level,
          preferredEquipmentIds: Array.isArray(m.preferred_equipment_ids) ? m.preferred_equipment_ids : [],
          timeBudgetMinutes: m.time_budget_minutes,
        },
        joinedAt: Date.parse(m.joined_at) || Date.now(),
        active: Boolean(m.active),
        tokenHash: m.token_hash,
      };
    });
    return { gym, members };
  }

  return {
    configured: client !== null,
    urlHost,
    async ping() {
      const active = await ensureClient();
      if (!active) return false;
      try {
        const { error } = await active.from('gyms').select('id', { count: 'exact', head: true });
        return !error;
      } catch {
        return false;
      }
    },
    async loadLatestGym() {
      const active = await ensureClient();
      if (!active) return null;
      try {
        const { data: gyms, error } = await active.from('gyms').select('*').order('created_at', { ascending: false }).limit(1);
        if (error || !gyms?.length) return null;
        return await hydrateGymRow(active, gyms[0]!);
      } catch {
        return null;
      }
    },
    async loadGymById(gymId) {
      const active = await ensureClient();
      if (!active) return null;
      try {
        const { data: row, error } = await active.from('gyms').select('*').eq('id', gymId).maybeSingle();
        if (error || !row) return null;
        return await hydrateGymRow(active, row);
      } catch {
        return null;
      }
    },
    async loadGymByJoinCode(joinCode) {
      const active = await ensureClient();
      if (!active) return null;
      try {
        const { data: row, error } = await active.from('gyms').select('*').eq('join_code', joinCode).maybeSingle();
        if (error || !row) return null;
        return await hydrateGymRow(active, row);
      } catch {
        return null;
      }
    },
    async upsertGym(gym) {
      const active = await ensureClient();
      if (!active) return;
      try {
        await active.from('gyms').upsert({
          id: gym.id,
          name: gym.name,
          location: gym.location,
          join_code: gym.joinCode,
          created_at: new Date(gym.createdAt).toISOString(),
        });
      } catch { /* Non-fatal; local store stays authoritative during offline bursts. */ }
    },
    async upsertMember(gymId, member) {
      const active = await ensureClient();
      if (!active) return;
      try {
        await active.from('gym_members').upsert({
          id: member.id,
          gym_id: gymId,
          display_name: member.profile.displayName,
          goal: member.profile.goal,
          level: member.profile.level,
          preferred_equipment_ids: member.profile.preferredEquipmentIds,
          time_budget_minutes: member.profile.timeBudgetMinutes,
          active: member.active,
          token_hash: member.tokenHash,
          joined_at: new Date(member.joinedAt).toISOString(),
        });
      } catch { /* Local store preserves update. */ }
    },
    async updateMemberActive(memberId, activeState) {
      const active = await ensureClient();
      if (!active) return;
      try {
        await active.from('gym_members').update({ active: activeState }).eq('id', memberId);
      } catch { /* Local store preserves update. */ }
    },
    async loadGymConfig(gymId) {
      const active = await ensureClient();
      if (!active) return null;
      try {
        const { data, error } = await active.from('gym_configs').select('*').eq('gym_id', gymId).maybeSingle();
        if (error || !data) return null;
        const row = data as { equipment: unknown; zones: unknown; cameras: unknown };
        const { data: gymRow } = await active.from('gyms').select('name').eq('id', gymId).maybeSingle();
        return {
          version: 1,
          gymName: (gymRow as { name?: string } | null)?.name ?? '',
          equipment: Array.isArray(row.equipment) ? row.equipment : [],
          cameras: Array.isArray(row.cameras) ? row.cameras : [],
          zones: Array.isArray(row.zones) ? row.zones : [],
        } as EquipmentConfig;
      } catch {
        return null;
      }
    },
    async saveGymConfig(gymId, config) {
      const active = await ensureClient();
      if (!active) return;
      try {
        await active.from('gym_configs').upsert({
          gym_id: gymId,
          equipment: config.equipment,
          zones: config.zones,
          cameras: config.cameras,
          updated_at: new Date().toISOString(),
        });
      } catch { /* Ignore transient network issue. */ }
    },
    async loadWorkoutSessions(memberId) {
      const active = await ensureClient();
      if (!active) return [];
      try {
        const { data, error } = await active
          .from('workout_sessions')
          .select('*')
          .eq('member_id', memberId)
          .order('updated_at', { ascending: false })
          .limit(50);
        if (error || !data) return [];
        return data.map((item) => {
          const row = item as {
            id: string; mode: 'gym' | 'home'; plan_name: string; generation: 'curated-rules' | 'ai-selection';
            duration_budget_sec: number; exercises: WorkoutPlan['exercises']; started_at: string | null;
          };
          return {
            version: 1 as const,
            id: row.id,
            name: row.plan_name,
            mode: row.mode,
            revision: 0,
            durationBudgetSec: row.duration_budget_sec,
            generation: row.generation ?? 'curated-rules',
            ...(row.started_at ? { startedAtMs: Date.parse(row.started_at) } : {}),
            exercises: Array.isArray(row.exercises) ? row.exercises : [],
          };
        });
      } catch {
        return [];
      }
    },
    async upsertWorkoutSession(gymId, memberId, plan) {
      const active = await ensureClient();
      if (!active) return;
      try {
        const completedTimes = plan.exercises.map((ex) => ex.completedAtMs).filter((t): t is number => typeof t === 'number');
        const allDone = plan.exercises.every((ex) => ex.state === 'completed');
        await active.from('workout_sessions').upsert({
          id: plan.id,
          gym_id: gymId,
          member_id: memberId,
          mode: plan.mode,
          plan_name: plan.name,
          generation: plan.generation ?? 'curated-rules',
          duration_budget_sec: plan.durationBudgetSec,
          exercises: plan.exercises,
          started_at: plan.startedAtMs ? new Date(plan.startedAtMs).toISOString() : null,
          completed_at: allDone && completedTimes.length ? new Date(Math.max(...completedTimes)).toISOString() : null,
          updated_at: new Date().toISOString(),
        });
      } catch { /* Local history preserves session. */ }
    },
    async recordEquipmentEvent(gymId, event) {
      const active = await ensureClient();
      if (!active) return;
      try {
        await active.from('equipment_events').upsert({
          id: event.id,
          gym_id: gymId,
          equipment_id: event.equipmentId,
          previous_status: event.previous,
          status: event.status,
          reason: event.reason,
          mode: event.mode,
          occurred_at: new Date(event.atMs).toISOString(),
        });
      } catch { /* Ignore transient error. */ }
    },
    async loadEquipmentEvents(gymId, limit = 50) {
      const active = await ensureClient();
      if (!active) return [];
      try {
        const { data, error } = await active
          .from('equipment_events')
          .select('*')
          .eq('gym_id', gymId)
          .order('occurred_at', { ascending: false })
          .limit(limit);
        if (error || !data) return [];
        return data.map((item) => {
          const row = item as {
            id: string; equipment_id: string; previous_status: EquipmentEvent['previous'];
            status: EquipmentEvent['status']; reason: string; mode: EquipmentEvent['mode']; occurred_at: string;
          };
          return {
            id: row.id,
            equipmentId: row.equipment_id,
            previous: row.previous_status,
            status: row.status,
            reason: row.reason,
            mode: row.mode,
            atMs: Date.parse(row.occurred_at) || Date.now(),
          };
        });
      } catch {
        return [];
      }
    },
    async saveRelaySnapshot(gymId, snapshot) {
      const active = await ensureClient();
      if (!active) return;
      try {
        await active.from('relay_snapshots').upsert({
          gym_id: gymId,
          snapshot,
          updated_at: new Date().toISOString(),
        });
      } catch { /* Non-fatal if relay snapshot sync is temporarily unreachable. */ }
    },
    async loadRelaySnapshot(gymId) {
      const active = await ensureClient();
      if (!active) return null;
      try {
        const { data, error } = await active
          .from('relay_snapshots')
          .select('snapshot')
          .eq('gym_id', gymId)
          .maybeSingle();
        if (error || !data) return null;
        return (data as { snapshot?: Snapshot }).snapshot ?? null;
      } catch {
        return null;
      }
    },
    async loadOwnerByEmail(email) {
      const active = await ensureClient();
      if (!active) return null;
      try {
        const { data, error } = await active.from('gym_owners').select('*').eq('email', email).maybeSingle();
        if (error || !data) return null;
        const row = data as { id: string; email: string; display_name: string; password_hash: string; gym_id: string | null; created_at: string };
        return { id: row.id, email: row.email, displayName: row.display_name, passwordHash: row.password_hash,
          gymId: row.gym_id, createdAt: Date.parse(row.created_at) || Date.now() };
      } catch { return null; }
    },
    async loadOwnerById(id) {
      const active = await ensureClient();
      if (!active) return null;
      try {
        const { data, error } = await active.from('gym_owners').select('*').eq('id', id).maybeSingle();
        if (error || !data) return null;
        const row = data as { id: string; email: string; display_name: string; password_hash: string; gym_id: string | null; created_at: string };
        return { id: row.id, email: row.email, displayName: row.display_name, passwordHash: row.password_hash,
          gymId: row.gym_id, createdAt: Date.parse(row.created_at) || Date.now() };
      } catch { return null; }
    },
    async upsertOwner(owner) {
      const active = await ensureClient();
      if (!active) return;
      try {
        await active.from('gym_owners').upsert({ id: owner.id, email: owner.email, display_name: owner.displayName,
          password_hash: owner.passwordHash, gym_id: owner.gymId, created_at: new Date(owner.createdAt).toISOString() });
      } catch { /* Local fallback remains available during a transient outage. */ }
    },
  };
}
