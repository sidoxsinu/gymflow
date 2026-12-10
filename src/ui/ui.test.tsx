import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { machine } from '../../shared/test-fixtures.js';
import type { MemberViewProps, OwnerViewProps } from '../../shared/views.js';
import { buildWeekStrip, computeOwnerSummary, formatAgeMs, peakOccupiedHour } from './format.js';
import { MemberView } from './MemberView.js';
import { OwnerView } from './OwnerView.js';

function baseOwnerProps(overrides: Partial<OwnerViewProps> = {}): OwnerViewProps {
  return {
    gymName: 'Demo Gym',
    mode: 'simulated',
    connection: 'offline',
    machines: [],
    cameras: [],
    utilization: [],
    events: [],
    setup: <div>Setup slot</div>,
    error: null,
    onAddCamera: () => {},
    onRemoveCamera: () => {},
    onEditZones: () => {},
    onSelectEquipment: () => {},
    onManualReport: () => {},
    onReset: () => {},
    ...overrides,
  };
}

function baseMemberProps(overrides: Partial<MemberViewProps> = {}): MemberViewProps {
  return {
    gymName: 'Demo Gym',
    connection: 'live',
    mode: 'live',
    machines: [
      machine({ id: 'M001', name: 'Bench Press', status: 'occupied' }),
      machine({ id: 'M003', name: 'Cable Row', status: 'available' }),
      machine({ id: 'M004', name: 'Dumbbells', status: 'unknown', source: 'none', lastObservedAgeMs: null }),
    ],
    plan: null,
    templates: [
      {
        id: 'upper',
        name: 'Upper Body',
        exercises: [
          {
            id: 'bench',
            name: 'Bench Press',
            originalIndex: 0,
            eligibleEquipmentIds: ['M001'],
            durationSec: 300,
            sets: 3,
            reps: 10,
            restSec: 45,
            prerequisites: [],
            locked: false,
            state: 'pending',
            approvedAlternativeIds: [],
          },
          {
            id: 'row',
            name: 'Cable Row',
            originalIndex: 1,
            eligibleEquipmentIds: ['M003'],
            durationSec: 300,
            sets: 3,
            reps: 12,
            restSec: 45,
            prerequisites: [],
            locked: false,
            state: 'pending',
            approvedAlternativeIds: [],
          },
        ],
      },
    ],
    recommendation: null,
    error: null,
    nowMs: Date.UTC(2026, 11, 10, 12, 0, 0),
    onCreatePlan: () => {},
    onApplyReroute: () => {},
    onStart: () => {},
    onComplete: () => {},
    onLock: () => {},
    ...overrides,
  };
}

describe('UI formatting and pure summary derivation', () => {
  it('derives measured utilization, coverage, busiest machine, and alerts without inventing fake numbers', () => {
    const summary = computeOwnerSummary({
      machines: [
        machine({ id: 'M001', name: 'Bench Press', status: 'occupied' }),
        machine({ id: 'M002', name: 'Leg Press', status: 'available' }),
        machine({ id: 'M004', name: 'Dumbbells', status: 'unknown', source: 'none', lastObservedAgeMs: null }),
      ],
      cameras: [
        {
          id: 'C1',
          name: 'Front Cam',
          mode: 'live',
          health: 'online',
          zoneIds: ['Z1'],
          lastFrameAgeMs: 250,
          inferenceFps: 5,
          error: null,
          preview: null,
        },
      ],
      utilization: [
        {
          equipmentId: 'M001',
          mode: 'live',
          knownSeconds: 60,
          occupiedSeconds: 48,
          unknownSeconds: 0,
          utilization: 0.8,
          coverage: 1,
        },
        {
          equipmentId: 'M002',
          mode: 'live',
          knownSeconds: 60,
          occupiedSeconds: 12,
          unknownSeconds: 0,
          utilization: 0.2,
          coverage: 1,
        },
        {
          equipmentId: 'M004',
          mode: 'live',
          knownSeconds: 0,
          occupiedSeconds: 0,
          unknownSeconds: 60,
          utilization: null,
          coverage: 0,
        },
      ],
      connection: 'live',
      events: [],
    });

    expect(summary.totalMachines).toBe(3);
    expect(summary.availableCount).toBe(1);
    expect(summary.occupiedCount).toBe(1);
    expect(summary.unknownCount).toBe(1);
    expect(summary.overallUtilizationPct).toBe(50); // (48 + 12) / (60 + 60)
    expect(summary.overallCoveragePct).toBe(67); // 120 / 180
    expect(summary.busiestMachine?.machine.id).toBe('M001');
    expect(summary.lowestCoverageMachine?.machine.id).toBe('M004');
    expect(summary.alerts.some((a) => a.id === 'blind-M004')).toBe(true);
    expect(summary.alerts.some((a) => a.id === 'demand-M001')).toBe(true);
  });

  it('builds a real 7-day week strip anchored to nowMs and formats evidence ages', () => {
    const thursday = new Date(2026, 11, 10, 12, 0, 0).getTime();
    const week = buildWeekStrip(thursday);
    expect(week).toHaveLength(7);
    expect(week.filter((d) => d.isToday)).toHaveLength(1);
    expect(week.find((d) => d.isToday)?.dayNumber).toBe(10);
    expect(formatAgeMs(null)).toBe('None');
    expect(formatAgeMs(400)).toBe('<1s ago');
    expect(formatAgeMs(65_000)).toBe('1m 5s ago');
  });

  it('derives the peak occupied hour only from live occupancy transitions', () => {
    const peak = peakOccupiedHour([
      { id: '1', equipmentId: 'M001', previous: 'available', status: 'occupied', atMs: new Date(2026, 11, 10, 18, 5).getTime(), mode: 'live', reason: 'camera' },
      { id: '2', equipmentId: 'M002', previous: 'available', status: 'occupied', atMs: new Date(2026, 11, 10, 18, 20).getTime(), mode: 'live', reason: 'camera' },
      { id: '3', equipmentId: 'M003', previous: 'available', status: 'occupied', atMs: new Date(2026, 11, 10, 17, 20).getTime(), mode: 'recorded', reason: 'recording' },
    ]);
    expect(peak?.transitions).toBe(2);
    expect(peak?.label).toMatch(/18:00/);
  });
});

describe('OwnerView rendering and contract compliance', () => {
  it('renders honest empty states, simulated mode notice, and setup slot without fake metrics', () => {
    const html = renderToStaticMarkup(<OwnerView {...baseOwnerProps()} />);
    expect(html).toContain('Dashboard');
    expect(html).toContain('SIMULATED · sample data');
    expect(html).toContain('No cameras yet');
    expect(html).toContain('Awaiting observation samples');
    expect(html).toContain('Setup slot');
    expect(html).not.toContain('Active Members');
    expect(html).not.toContain('Avg Wait Time');
    expect(html).not.toContain('Alex Carter');
  });

  it('renders available/occupied/unknown equipment statuses, camera slot, and measured stats', () => {
    const html = renderToStaticMarkup(
      <OwnerView
        {...baseOwnerProps({
          mode: 'live',
          connection: 'live',
          machines: [
            machine({ id: 'M001', name: 'Bench Press', status: 'available' }),
            machine({ id: 'M002', name: 'Leg Press', status: 'occupied' }),
            machine({ id: 'M003', name: 'Cable Row', status: 'unknown', conflict: true }),
          ],
          cameras: [
            {
              id: 'C1',
              name: 'Main Floor',
              mode: 'live',
              health: 'online',
              zoneIds: ['Z1', 'Z2'],
              lastFrameAgeMs: 200,
              inferenceFps: 5.2,
              error: null,
              preview: <div data-testid="cam-slot">Camera surface</div>,
            },
          ],
          utilization: [
            {
              equipmentId: 'M001',
              mode: 'live',
              knownSeconds: 100,
              occupiedSeconds: 40,
              unknownSeconds: 0,
              utilization: 0.4,
              coverage: 1,
            },
          ],
        })}
      />,
    );

    expect(html).toContain('Available');
    expect(html).toContain('Occupied');
    expect(html).toContain('Unknown');
    expect(html).toContain('Camera surface');
    expect(html).toContain('40%');
    expect(html).toContain('Conflicting views: Cable Row');
  });
});

describe('MemberView rendering and contract compliance', () => {
  it('renders Today home view with real week strip, semicircle gauge, and live equipment list', () => {
    const html = renderToStaticMarkup(<MemberView {...baseMemberProps()} />);
    expect(html).toContain('GymFlow');
    expect(html).toContain('Today');
    expect(html).toContain('Progress');
    expect(html).toContain('Live Equipment');
    expect(html).toContain('Bench Press');
    expect(html).toContain('Occupied');
    expect(html).toContain('Cable Row');
    expect(html).toContain('Available');
    expect(html).toContain('Unknown');
    expect(html).not.toContain('9:41');
  });

  it('surfaces inline reroute hint, mode notice, and alert error when present', () => {
    const html = renderToStaticMarkup(
      <MemberView
        {...baseMemberProps({
          mode: 'mixed-demo',
          connection: 'stale',
          error: 'That recommendation changed. Review the current suggestion.',
          plan: {
            version: 1,
            id: 'plan-1',
            name: 'Upper Body',
            mode: 'gym',
            revision: 1,
            durationBudgetSec: 2700,
            exercises: [
              {
                id: 'bench',
                name: 'Bench Press',
                originalIndex: 0,
                eligibleEquipmentIds: ['M001'],
                durationSec: 300,
                sets: 3,
                reps: 10,
                restSec: 45,
                prerequisites: [],
                locked: false,
                state: 'pending',
                approvedAlternativeIds: [],
              },
              {
                id: 'row',
                name: 'Cable Row',
                originalIndex: 1,
                eligibleEquipmentIds: ['M003'],
                durationSec: 300,
                sets: 3,
                reps: 12,
                restSec: 45,
                prerequisites: [],
                locked: false,
                state: 'pending',
                approvedAlternativeIds: [],
              },
            ],
          },
          recommendation: {
            id: 'prop-1',
            planId: 'plan-1',
            planRevision: 1,
            snapshotSessionId: 's1',
            snapshotRevision: 2,
            oldRemainingOrder: ['bench', 'row'],
            newRemainingOrder: ['row', 'bench'],
            reason: 'Do Cable Row next and return to Bench Press later.',
            nextExerciseId: 'row',
            equipmentId: 'M003',
            blocked: false,
            timeBudgetWarning: null,
          },
        })}
      />,
    );

    expect(html).toContain('MIXED DEMO');
    expect(html).toContain('Stale');
    expect(html).toContain('That recommendation changed.');
    expect(html).toContain('Reroute suggested: Do Cable Row next');
  });

  it('omits duplicate Live mode text in ConnectionPill when both connection and mode are live', () => {
    const html = renderToStaticMarkup(<OwnerView {...baseOwnerProps({ connection: 'live', mode: 'live' })} />);
    expect(html).not.toContain('>Live</span><span class="gf-conn-mode">Live</span>');
    const recordedHtml = renderToStaticMarkup(<OwnerView {...baseOwnerProps({ connection: 'live', mode: 'recorded' })} />);
    expect(recordedHtml).toContain('Recorded');
  });
});
