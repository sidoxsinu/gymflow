import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { machine } from '../../shared/test-fixtures.js';
import type { MemberViewProps, OwnerViewProps } from '../../shared/views.js';
import { buildWeekStrip, computeOwnerSummary, formatAgeMs, peakOccupiedHour } from './format.js';
import { MemberView } from './MemberView.js';
import { OwnerView } from './OwnerView.js';
import { CameraSurface } from '../features/cameras/CameraSurface.js';
import type { CameraRuntime } from '../features/cameras/media.js';
import { OwnerSetup } from '../features/owner/OwnerSetup.js';
import { OwnerSession } from '../features/owner/session.js';
import { OwnerAuth } from '../app/OwnerAuth.js';
import DemoSandboxRoute from '../app/DemoSandboxRoute.js';
import { ClickSpark, CountUp, Magnet, SplitText } from './motion.js';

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

  it('renders camera add-equipment trigger, selected station hint, and setup modal dialog', () => {
    const fakeCamera: CameraRuntime = {
      id: 'C1',
      name: 'Main Floor',
      mode: 'live',
      video: {} as HTMLVideoElement,
      health: 'online',
      error: null,
      obstructed: false,
      stopped: false,
      frameAt: null,
      processedTime: -1,
      boxes: [],
      inferenceFps: null,
      sampleFrame: () => false,
      stop: () => {},
    };
    const surfaceHtml = renderToStaticMarkup(
      <CameraSurface
        camera={fakeCamera}
        zones={[]}
        equipment={[{ id: 'M001', name: 'Bench Press', category: 'strength' }]}
        editing
        selectedEquipmentId="M001"
        onDraw={() => {}}
        onRequestAddEquipment={() => {}}
      />,
    );
    expect(surfaceHtml).toContain('Add equipment');
    expect(surfaceHtml).toContain('Selected: Bench Press. Drag over its position on the live view.');

    const setupHtml = renderToStaticMarkup(<OwnerSetup session={new OwnerSession()} />);
    expect(setupHtml).toContain('gf-equipment-dialog');
    expect(setupHtml).toContain('Add and draw zone');
  });

  it('locks owner navigation until a gym is created', () => {
    const html = renderToStaticMarkup(<OwnerView {...baseOwnerProps({ workspaceReady: false, management: <form><button type="submit">Create gym</button></form> })} />);
    expect(html).toContain('Create your gym');
    expect(html).not.toContain('>Cameras</span>');
    expect(html).not.toContain('>Members</span>');
    expect(html).not.toContain('Share QR');
    expect(html).toContain('Create gym');
  });

  it('places red logout at the end of OwnerView sidebar and settings, top breadcrumb, and member profile end', () => {
    const ownerHtml = renderToStaticMarkup(
      <OwnerView
        {...baseOwnerProps({
          activeSection: 'settings',
          onNavigateHome: () => {},
          onLogout: () => {},
        })}
      />,
    );
    expect(ownerHtml.indexOf('gf-owner-breadcrumb')).toBeLessThan(ownerHtml.indexOf('gf-page-title-row'));
    const settingsIdx = ownerHtml.indexOf('<span>Settings</span>');
    const sidebarLogoutIdx = ownerHtml.indexOf('gf-sidebar-btn--danger');
    expect(sidebarLogoutIdx).toBeGreaterThan(settingsIdx);
    const setupIdx = ownerHtml.indexOf('Setup slot');
    const accountEndIdx = ownerHtml.indexOf('gf-session-end-card');
    expect(accountEndIdx).toBeGreaterThan(setupIdx);
    expect(ownerHtml).toContain('gf-btn--danger-outline');

    const memberHtml = renderToStaticMarkup(
      <MemberView
        {...baseMemberProps()}
        initialTab="profile"
        profileSlot={<div data-testid="profile-form">Profile form</div>}
        onLogout={() => {}}
        logoutLabel="Log out &amp; leave gym"
      />,
    );
    const formIdx = memberHtml.indexOf('Profile form');
    const privacyIdx = memberHtml.indexOf('<summary>Privacy</summary>');
    const memberLogoutIdx = memberHtml.indexOf('gf-btn--danger-outline');
    expect(formIdx).toBeGreaterThan(memberHtml.indexOf('Active Local Plan'));
    expect(privacyIdx).toBeGreaterThan(formIdx);
    expect(memberLogoutIdx).toBeGreaterThan(privacyIdx);

    const authHtml = renderToStaticMarkup(<OwnerAuth onAuthenticated={() => {}} onBack={() => {}} />);
    expect(authHtml).toContain('Back to GymFlow');
    expect(authHtml).toMatch(/autocomplete="username"/i);
    expect(authHtml).toMatch(/autocomplete="(current-password|new-password)"/i);
    expect(authHtml).toContain('Show');

    const demoHtml = renderToStaticMarkup(<DemoSandboxRoute onNavigate={() => {}} />);
    expect(demoHtml).toContain('Interactive Demo Gym');
    expect(demoHtml).toContain('Busy Bench Press');
    expect(demoHtml).toContain('Bench press');
    expect(demoHtml).toContain('Reroute suggested');

    const motionHtml = renderToStaticMarkup(
      <ClickSpark>
        <SplitText text="Live Gym Routing" as="h1" />
        <CountUp value={75} suffix="%" />
        <Magnet>
          <button type="button">Start</button>
        </Magnet>
      </ClickSpark>,
    );
    expect(motionHtml).toContain('aria-label="Live Gym Routing"');
    expect(motionHtml).toContain('75%');
    expect(motionHtml).toContain('gf-click-spark-canvas');
    expect(motionHtml).toContain('gf-magnet');
  });
});
