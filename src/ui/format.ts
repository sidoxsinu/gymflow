import type { MachineStatus, Mode, PublicMachine } from '../../shared/api.js';
import type { EquipmentEvent, ObservedUtilization } from '../../shared/domain.js';
import type { CameraViewModel, ConnectionState } from '../../shared/views.js';

export function statusLabel(status: MachineStatus): string {
  if (status === 'available') return 'Available';
  if (status === 'occupied') return 'Occupied';
  return 'Unknown';
}

export function connectionLabel(connection: ConnectionState): string {
  if (connection === 'live') return 'Live';
  if (connection === 'stale') return 'Stale';
  return 'Offline';
}

export function modeLabel(mode: Mode): string {
  if (mode === 'live') return 'Live';
  if (mode === 'recorded') return 'Recorded';
  if (mode === 'mixed-demo') return 'Mixed demo';
  return 'Simulated';
}

export function formatAgeMs(ageMs: number | null): string {
  if (ageMs === null || !Number.isFinite(ageMs)) return 'None';
  const totalSec = Math.max(0, Math.floor(ageMs / 1000));
  if (totalSec < 1) return '<1s ago';
  if (totalSec < 60) return `${totalSec}s ago`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `${mins}m ${secs}s ago` : `${mins}m ago`;
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.round(safe / 60);
  if (safe > 0 && mins === 0) return '<1 min';
  return `${mins} min`;
}

export function formatClockTime(ms: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(ms));
}

export function peakOccupiedHour(events: EquipmentEvent[]): { label: string; transitions: number } | null {
  const occupied = events.filter((event) => event.mode === 'live' && event.status === 'occupied');
  if (occupied.length === 0) return null;
  const byHour = new Map<string, number>();
  for (const event of occupied) {
    const start = new Date(event.atMs);
    start.setMinutes(0, 0, 0);
    const key = start.toISOString();
    byHour.set(key, (byHour.get(key) ?? 0) + 1);
  }
  const [peakKey, transitions] = [...byHour.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0] ?? [];
  if (!peakKey || !transitions) return null;
  const start = new Date(peakKey);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const formatHour = (value: Date) => new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }).format(value);
  return { label: `${formatHour(start)}–${formatHour(end)}`, transitions };
}

export function formatHeaderDate(ms: number): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}

export interface WeekDay {
  key: string;
  weekday: string;
  dayNumber: number;
  isToday: boolean;
}

export function buildWeekStrip(nowMs: number): WeekDay[] {
  const anchor = new Date(nowMs);
  const start = new Date(anchor);
  start.setHours(0, 0, 0, 0);
  start.setDate(anchor.getDate() - anchor.getDay());
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayYear = anchor.getFullYear();
  const todayMonth = anchor.getMonth();
  const todayDate = anchor.getDate();

  return Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(start);
    day.setDate(start.getDate() + offset);
    const isToday =
      day.getFullYear() === todayYear &&
      day.getMonth() === todayMonth &&
      day.getDate() === todayDate;
    return {
      key: `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`,
      weekday: weekdays[day.getDay()] ?? 'Day',
      dayNumber: day.getDate(),
      isToday,
    };
  });
}

export interface OwnerAlert {
  id: string;
  severity: 'warning' | 'info' | 'critical';
  title: string;
  description: string;
  actionLabel?: string;
  actionType?: 'add-camera' | 'edit-zones' | 'select-equipment';
  targetId?: string;
}

export interface OwnerSummary {
  totalMachines: number;
  availableCount: number;
  occupiedCount: number;
  unknownCount: number;
  onlineCameraCount: number;
  totalCameraCount: number;
  totalKnownSeconds: number;
  totalOccupiedSeconds: number;
  totalUnknownSeconds: number;
  overallUtilizationPct: number | null;
  overallCoveragePct: number | null;
  busiestMachine: { machine: PublicMachine; utilization: ObservedUtilization } | null;
  lowestCoverageMachine: { machine: PublicMachine; utilization: ObservedUtilization } | null;
  alerts: OwnerAlert[];
}

export function computeOwnerSummary(input: {
  machines: PublicMachine[];
  cameras: CameraViewModel[];
  utilization: ObservedUtilization[];
  connection: ConnectionState;
  events: EquipmentEvent[];
}): OwnerSummary {
  const { machines, cameras, utilization, connection } = input;
  const availableCount = machines.filter((m) => m.status === 'available').length;
  const occupiedCount = machines.filter((m) => m.status === 'occupied').length;
  const unknownCount = machines.filter((m) => m.status === 'unknown').length;
  const onlineCameraCount = cameras.filter((c) => c.health === 'online').length;

  let totalKnownSeconds = 0;
  let totalOccupiedSeconds = 0;
  let totalUnknownSeconds = 0;
  for (const row of utilization) {
    totalKnownSeconds += Math.max(0, row.knownSeconds);
    totalOccupiedSeconds += Math.max(0, row.occupiedSeconds);
    totalUnknownSeconds += Math.max(0, row.unknownSeconds);
  }
  const totalMonitored = totalKnownSeconds + totalUnknownSeconds;
  const overallUtilizationPct =
    totalKnownSeconds > 0 ? Math.round((totalOccupiedSeconds / totalKnownSeconds) * 100) : null;
  const overallCoveragePct =
    totalMonitored > 0 ? Math.round((totalKnownSeconds / totalMonitored) * 100) : null;

  const machineMap = new Map(machines.map((m) => [m.id, m]));
  let busiestMachine: OwnerSummary['busiestMachine'] = null;
  let lowestCoverageMachine: OwnerSummary['lowestCoverageMachine'] = null;

  for (const row of utilization) {
    const machine = machineMap.get(row.equipmentId);
    if (!machine) continue;
    if (row.utilization !== null && row.knownSeconds > 0 && row.occupiedSeconds > 0) {
      if (
        !busiestMachine ||
        row.utilization > (busiestMachine.utilization.utilization ?? 0) ||
        (row.utilization === busiestMachine.utilization.utilization &&
          row.occupiedSeconds > busiestMachine.utilization.occupiedSeconds)
      ) {
        busiestMachine = { machine, utilization: row };
      }
    }
    const rowTotal = row.knownSeconds + row.unknownSeconds;
    if (rowTotal > 0 && row.coverage !== null && row.unknownSeconds > 0) {
      if (
        !lowestCoverageMachine ||
        row.coverage < (lowestCoverageMachine.utilization.coverage ?? 1)
      ) {
        lowestCoverageMachine = { machine, utilization: row };
      }
    }
  }

  const alerts: OwnerAlert[] = [];

  if (connection !== 'live') {
    alerts.push({
      id: 'relay-connection',
      severity: 'warning',
      title: connection === 'stale' ? 'Camera updates are stale' : 'Connection is offline',
      description:
        connection === 'stale'
          ? 'Equipment is marked Unknown until a fresh camera update arrives.'
          : 'Connection will retry automatically. Open setup to check the camera.',
      actionLabel: 'Open Setup',
      actionType: 'add-camera',
    });
  }

  for (const camera of cameras) {
    if (camera.error || camera.health === 'degraded' || camera.health === 'offline') {
      alerts.push({
        id: `cam-${camera.id}`,
        severity: 'critical',
        title: `${camera.name}: ${camera.health}`,
        description: camera.error ?? 'Camera source is degraded or offline. Check device permission or zones.',
        actionLabel: 'Inspect',
        actionType: 'edit-zones',
        targetId: camera.id,
      });
    } else if (camera.zoneIds.length === 0) {
      alerts.push({
        id: `cam-unmapped-${camera.id}`,
        severity: 'info',
        title: `${camera.name} has no mapped zones`,
        description: 'Draw at least one equipment zone rectangle over the camera feed.',
        actionLabel: 'Map Zones',
        actionType: 'edit-zones',
        targetId: camera.id,
      });
    }
  }

  for (const machine of machines) {
    if (machine.conflict) {
      alerts.push({
        id: `conflict-${machine.id}`,
        severity: 'critical',
        title: `Conflicting views: ${machine.name}`,
        description: 'Overlapping cameras disagree. Status is safely held as Unknown.',
        actionLabel: 'Verify',
        actionType: 'select-equipment',
        targetId: machine.id,
      });
    } else if (machine.status === 'unknown' && machine.source === 'none') {
      alerts.push({
        id: `blind-${machine.id}`,
        severity: 'info',
        title: `No fresh evidence: ${machine.name}`,
        description: `${machine.name} has no reliable current observation. Check the camera or add a staff update.`,
        actionLabel: 'Configure',
        actionType: 'select-equipment',
        targetId: machine.id,
      });
    }
  }

  if (
    busiestMachine &&
    busiestMachine.utilization.utilization !== null &&
    busiestMachine.utilization.utilization >= 0.75 &&
    busiestMachine.utilization.knownSeconds >= 30
  ) {
    const pct = Math.round(busiestMachine.utilization.utilization * 100);
    alerts.push({
      id: `demand-${busiestMachine.machine.id}`,
      severity: 'info',
      title: `High observed demand: ${busiestMachine.machine.name}`,
      description: `Occupied ${pct}% of ${Math.round(busiestMachine.utilization.knownSeconds)}s known observation time. Offer members another suitable station and check whether a duplicate station would help. This is a session observation, not a demand forecast.`,
      actionLabel: 'Inspect',
      actionType: 'select-equipment',
      targetId: busiestMachine.machine.id,
    });
  }

  return {
    totalMachines: machines.length,
    availableCount,
    occupiedCount,
    unknownCount,
    onlineCameraCount,
    totalCameraCount: cameras.length,
    totalKnownSeconds,
    totalOccupiedSeconds,
    totalUnknownSeconds,
    overallUtilizationPct,
    overallCoveragePct,
    busiestMachine,
    lowestCoverageMachine,
    alerts,
  };
}
