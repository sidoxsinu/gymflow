import { useState } from 'react';
import type { MachineStatus, PublicMachine } from '../../../shared/api.js';
import type { EquipmentEvent, ObservedUtilization } from '../../../shared/domain.js';
import type { CameraViewModel } from '../../../shared/views.js';
import type { OwnerSummary } from '../format.js';
import {
  formatAgeMs,
  formatClockTime,
  modeLabel,
  peakOccupiedHour,
  statusLabel,
} from '../format.js';
import {
  ActivityIcon,
  AlertIcon,
  BellIcon,
  CameraIcon,
  ChartIcon,
  ChevronRightIcon,
  DumbbellIcon,
  EquipmentGlyph,
  LayersIcon,
  SlidersIcon,
  SwapIcon,
  TrashIcon,
} from '../icons.js';
import { StatusPill } from '../components.js';

function friendlyReason(reason: string) {
  if (/no mapped camera zone/i.test(reason)) return 'Add a camera zone';
  if (/conflicting camera evidence/i.test(reason)) return 'Camera views disagree';
  if (/no fresh camera evidence|demo registry/i.test(reason)) return 'Waiting for camera';
  if (/stale|offline/i.test(reason)) return 'Camera is offline';
  if (/staff verified/i.test(reason)) return 'Staff update';
  return reason.replace(/\b[A-Z]-[a-f0-9-]+\b/gi, '').replace(/\s{2,}/g, ' ').trim() || 'Status updated';
}

function sourceLabel(source: PublicMachine['source']) {
  return source === 'camera' ? 'Camera' : source === 'manual' ? 'Staff' : '—';
}

export function CameraGridCard({
  cameras,
  compact = false,
  onEditZones,
  onRemoveCamera,
}: {
  cameras: CameraViewModel[];
  compact?: boolean;
  onEditZones: (cameraId: string) => void;
  onRemoveCamera: (cameraId: string) => void;
}) {
  const [filter, setFilter] = useState<string>('all');
  const effectiveFilter = cameras.some((camera) => camera.id === filter) ? filter : 'all';

  return (
    <section className={`gf-card gf-card--cameras${compact ? ' gf-card--cameras-compact' : ''}`} aria-labelledby="gf-cameras-heading">
      <div className="gf-card-head">
        <div className="gf-card-title-group">
          <span className="gf-icon-badge" aria-hidden="true">
            <CameraIcon size={18} />
          </span>
          <div>
            <div className="gf-title-row">
              <h2 id="gf-cameras-heading">Cameras</h2>
              <span className="gf-inline-tag">
                <span className="gf-dot" aria-hidden="true" />
                {cameras.filter((c) => c.health === 'online').length} active
              </span>
            </div>
            <p className="gf-card-sub">
              {compact ? 'Your camera views' : 'Connect a camera to track equipment.'}
            </p>
          </div>
        </div>
        <div className="gf-card-actions">
          {cameras.length > 1 && (
            <div className="gf-filter-pills" role="group" aria-label="Focus camera">
              <button
                type="button"
                className={`gf-pill-tab ${effectiveFilter === 'all' ? 'is-active' : ''}`}
                aria-pressed={effectiveFilter === 'all'}
                onClick={() => setFilter('all')}
              >
                All Views
              </button>
              {cameras.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  className={`gf-pill-tab ${effectiveFilter === cam.id ? 'is-active' : ''}`}
                  aria-pressed={effectiveFilter === cam.id}
                  onClick={() => setFilter(cam.id)}
                >
                  {cam.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {cameras.length === 0 ? (
        compact ? null : (
          <div className="gf-empty-box">
            <CameraIcon size={24} />
            <p className="gf-empty-title">No cameras yet</p>
            <p className="gf-empty-desc">Add a camera to get started.</p>
            <p className="gf-empty-desc">Use Add Camera above to connect a view.</p>
          </div>
        )
      ) : (
        <div
          className={`gf-camera-grid ${cameras.length === 1 ? 'gf-camera-grid--single' : ''}${effectiveFilter !== 'all' ? ' gf-camera-grid--focused' : ''}`}
        >
          {cameras.map((camera) => (
            <article key={camera.id} className={`gf-camera-panel${effectiveFilter !== 'all' ? camera.id === effectiveFilter ? ' gf-camera-panel--focused' : ' gf-camera-panel--secondary' : ''}`}>
              <div className="gf-camera-top">
                <div className="gf-camera-ident">
                  <CameraIcon size={15} />
                  <strong>{camera.name}</strong>
                  <span className="gf-source-chip">{camera.mode.toUpperCase()}</span>
                </div>
              <span className={`gf-health-tag gf-health-tag--${camera.health}`}>
                  <span className="gf-dot" aria-hidden="true" />
                  {camera.health === 'online' ? 'Ready' : camera.health === 'starting' ? 'Starting' : camera.health === 'degraded' ? 'Check camera' : 'Offline'}
                </span>
              </div>

              <div className="gf-camera-slot">{camera.preview}</div>

              {camera.error && (
                <p className="gf-inline-alert" role="alert">
                  <AlertIcon size={15} />
                  <span>{camera.error}</span>
                </p>
              )}

              <div className="gf-camera-foot">
                <div className="gf-camera-meta">
                    <span>{camera.zoneIds.length} {camera.zoneIds.length === 1 ? 'zone' : 'zones'}</span>
                    <span>{formatAgeMs(camera.lastFrameAgeMs)}</span>
                </div>
                <div className="gf-camera-btns">
                  <button
                    type="button"
                    className="gf-btn gf-btn--xs gf-btn--ghost"
                    onClick={() => onEditZones(camera.id)}
                  >
                    <SlidersIcon size={15} />
                    <span>Map zones</span>
                  </button>
                  <button
                    type="button"
                    className="gf-btn gf-btn--xs gf-btn--ghost gf-btn--danger"
                    aria-label={`Stop camera ${camera.name}`}
                    onClick={() => onRemoveCamera(camera.id)}
                  >
                    <TrashIcon size={15} />
                    <span>Stop</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function EquipmentStatusCard({
  machines,
  utilization,
  expandedAll = false,
  onViewAll,
  onSelectEquipment,
  onManualReport,
}: {
  machines: PublicMachine[];
  utilization: ObservedUtilization[];
  expandedAll?: boolean;
  onViewAll?: () => void;
  onSelectEquipment: (equipmentId: string) => void;
  onManualReport: (equipmentId: string, status: Exclude<MachineStatus, 'unknown'>) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MachineStatus>('all');
  const utilById = new Map(utilization.map((u) => [u.equipmentId, u]));
  const query = searchQuery.trim().toLowerCase();
  const visibleMachines = expandedAll
    ? machines.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!query) return true;
      return m.name.toLowerCase().includes(query) || m.id.toLowerCase().includes(query) || (m.location ?? '').toLowerCase().includes(query);
    })
    : machines;

  return (
    <section className="gf-card gf-card--equipment" aria-labelledby="gf-equipment-heading">
      <div className="gf-card-head">
        <div className="gf-card-title-group">
          <span className="gf-icon-badge" aria-hidden="true">
            <DumbbellIcon size={18} />
          </span>
          <div>
            <h2 id="gf-equipment-heading">Equipment</h2>
            <p className="gf-card-sub">
              {machines.length} {machines.length === 1 ? 'station' : 'stations'}
            </p>
          </div>
        </div>
        {onViewAll && (
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={onViewAll}>
            <span>View All</span>
            <ChevronRightIcon size={15} />
          </button>
        )}
      </div>

      {machines.length === 0 ? (
        <div className="gf-empty-box gf-empty-box--compact">
          <p className="gf-empty-title">No equipment registered</p>
          <p className="gf-empty-desc">
            Add equipment in setup to see availability.
          </p>
        </div>
      ) : expandedAll ? (
        <>
          <div className="gf-equip-filters">
            <input
              type="search"
              className="gf-input"
              aria-label="Filter equipment"
              placeholder="Search equipment…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className="gf-filter-pills" role="group" aria-label="Filter by availability">
              {(['all', 'available', 'occupied', 'unknown'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`gf-pill-tab ${statusFilter === st ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st === 'all' ? 'All' : statusLabel(st)}
                </button>
              ))}
            </div>
          </div>
          {visibleMachines.length === 0 ? (
            <div className="gf-empty-box gf-empty-box--compact">
              <p className="gf-empty-title">No matching equipment</p>
              <p className="gf-empty-desc">Adjust your search or status filter.</p>
            </div>
          ) : (
        <div className="gf-table-region" tabIndex={0} role="region" aria-label="Equipment status table">
          <table className="gf-table">
            <thead>
              <tr>
                <th scope="col">Equipment</th>
                <th scope="col">Status</th>
                <th scope="col">Usage</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleMachines.map((machine) => {
                const util = utilById.get(machine.id);
                return (
                  <tr key={machine.id}>
                    <th scope="row">
                      <div className="gf-table-machine">
                        <EquipmentGlyph name={machine.name} size={18} />
                        <div>
                          <div className="gf-machine-name">{machine.name}</div>
                          <div className="gf-machine-meta">
                            {machine.location ?? ''}
                          </div>
                        </div>
                      </div>
                    </th>
                    <td>
                      <StatusPill status={machine.status} />
                      <div className="gf-table-reason">{friendlyReason(machine.reason)}</div>
                    </td>
                    <td className="gf-num">
                      {util && util.utilization !== null
                        ? `${Math.round(util.utilization * 100)}% (${Math.round(util.knownSeconds)}s)`
                        : '—'}
                    </td>
                    <td>
                      <div className="gf-row-actions">
                        <button
                          type="button"
                          className="gf-btn gf-btn--xs"
                          onClick={() => onManualReport(machine.id, 'available')}
                        >
                          Mark Available
                        </button>
                        <button
                          type="button"
                          className="gf-btn gf-btn--xs"
                          onClick={() => onManualReport(machine.id, 'occupied')}
                        >
                          Mark Occupied
                        </button>
                        <button
                          type="button"
                          className="gf-btn gf-btn--xs gf-btn--ghost"
                          onClick={() => onSelectEquipment(machine.id)}
                        >
                          Map Zone
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
          )}
        </>
      ) : (
        <ul className="gf-equip-list">
          {machines.map((machine) => {
            const isOpen = expandedId === machine.id;
            const util = utilById.get(machine.id);
            return (
              <li key={machine.id} className="gf-equip-item">
                <button
                  type="button"
                  className="gf-equip-row"
                  aria-expanded={isOpen}
                  onClick={() => setExpandedId(isOpen ? null : machine.id)}
                >
                  <span className="gf-equip-left">
                    <span className="gf-equip-glyph">
                      <EquipmentGlyph name={machine.name} size={18} />
                    </span>
                    <span className="gf-equip-text">
                      <span className="gf-machine-name">{machine.name}</span>
                      <span className="gf-machine-meta">
                        {machine.location ?? ''}
                      </span>
                    </span>
                  </span>
                  <span className="gf-equip-right">
                    <StatusPill status={machine.status} />
                    <ChevronRightIcon
                      size={16}
                      className={`gf-chevron ${isOpen ? 'is-open' : ''}`}
                    />
                  </span>
                </button>

                {isOpen && (
                  <div className="gf-equip-detail">
                    <p className="gf-detail-reason">{friendlyReason(machine.reason)}</p>
                    <dl className="gf-detail-grid">
                      <div>
                        <dt>Source</dt>
                        <dd>{sourceLabel(machine.source)}</dd>
                      </div>
                      <div>
                        <dt>Evidence age</dt>
                        <dd>{formatAgeMs(machine.lastObservedAgeMs)}</dd>
                      </div>
                      <div>
                        <dt>Conflict</dt>
                        <dd>{machine.conflict ? 'Views disagree' : 'None'}</dd>
                      </div>
                      <div>
                        <dt>Observed usage</dt>
                        <dd>
                          {util && util.utilization !== null
                            ? `${Math.round(util.utilization * 100)}% (${Math.round(util.occupiedSeconds)}s / ${Math.round(util.knownSeconds)}s)`
                            : 'No samples'}
                        </dd>
                      </div>
                    </dl>
                    <div className="gf-row-actions">
                      <button
                        type="button"
                        className="gf-btn gf-btn--xs"
                        onClick={() => onManualReport(machine.id, 'available')}
                      >
                        Report Available
                      </button>
                      <button
                        type="button"
                        className="gf-btn gf-btn--xs"
                        onClick={() => onManualReport(machine.id, 'occupied')}
                      >
                        Report Occupied
                      </button>
                      <button
                        type="button"
                        className="gf-btn gf-btn--xs gf-btn--ghost"
                        onClick={() => onSelectEquipment(machine.id)}
                      >
                        Map Zone
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function EventsCard({
  events,
  machines,
  limit = 6,
  onViewAll,
}: {
  events: EquipmentEvent[];
  machines: PublicMachine[];
  limit?: number;
  onViewAll?: () => void;
}) {
  const machineName = new Map(machines.map((m) => [m.id, m.name]));
  const sorted = [...events].sort((a, b) => b.atMs - a.atMs).slice(0, limit);

  return (
    <section className="gf-card" aria-labelledby="gf-events-heading">
      <div className="gf-card-head">
        <div className="gf-card-title-group">
          <span className="gf-icon-badge" aria-hidden="true">
            <SwapIcon size={18} />
          </span>
          <div>
            <h2 id="gf-events-heading">Equipment Transitions</h2>
            <p className="gf-card-sub">
              Measured status changes logged locally this session.
            </p>
          </div>
        </div>
        {onViewAll && events.length > 0 && (
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={onViewAll}>
            <span>View All</span>
            <ChevronRightIcon size={15} />
          </button>
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="gf-empty-box gf-empty-box--compact">
          <p className="gf-empty-title">No status transitions yet</p>
          <p className="gf-empty-desc">
            Member workout routing runs locally on each member device; equipment state changes
            appear here as camera or manual evidence updates.
          </p>
        </div>
      ) : (
        <ul className="gf-event-list">
          {sorted.map((event) => (
            <li key={event.id} className="gf-event-row">
              <div className="gf-event-main">
                <div className="gf-event-machine">
                  <ActivityIcon size={15} />
                  <strong>{machineName.get(event.equipmentId) ?? 'Equipment'}</strong>
                </div>
                <div className="gf-event-transition">
                  <span className={`gf-mini-status gf-mini-status--${event.previous}`}>
                    {statusLabel(event.previous)}
                  </span>
                  <span aria-hidden="true">→</span>
                  <span className={`gf-mini-status gf-mini-status--${event.status}`}>
                    {statusLabel(event.status)}
                  </span>
                </div>
                <p className="gf-event-reason">{event.reason}</p>
              </div>
              <div className="gf-event-time">
                <span className="gf-num">{formatClockTime(event.atMs)}</span>
                <span className="gf-machine-meta">{modeLabel(event.mode)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AnalyticsCard({
  machines,
  utilization,
  summary,
  events,
}: {
  machines: PublicMachine[];
  utilization: ObservedUtilization[];
  summary: OwnerSummary;
  events: EquipmentEvent[];
}) {
  const machineMap = new Map(machines.map((m) => [m.id, m]));
  const hasSamples = utilization.some((u) => u.knownSeconds > 0 || u.unknownSeconds > 0);
  const peakHour = peakOccupiedHour(events);
  const fullNow = machines.length > 0 && summary.occupiedCount === machines.length;

  return (
    <section className="gf-card" aria-labelledby="gf-analytics-heading">
      <div className="gf-card-head">
        <div className="gf-card-title-group">
          <span className="gf-icon-badge" aria-hidden="true">
            <ChartIcon size={18} />
          </span>
          <div>
            <h2 id="gf-analytics-heading">Analytics</h2>
            <p className="gf-card-sub">Usage measured from camera updates.</p>
          </div>
        </div>
        <span className="gf-inline-tag">Session Measured</span>
      </div>

      <div className="gf-manager-insights" aria-label="Manager live summary">
        <article><span>Live now</span><strong>{summary.occupiedCount} / {summary.totalMachines}</strong><small>occupied</small></article>
        <article><span>Full right now</span><strong>{fullNow ? 'Yes' : 'No'}</strong><small>{fullNow ? 'every station occupied' : `${summary.availableCount} available · ${summary.unknownCount} unknown`}</small></article>
        <article><span>Peak session hour</span><strong>{peakHour?.label ?? '—'}</strong><small>{peakHour ? `${peakHour.transitions} occupied transitions` : 'More live events needed'}</small></article>
        <article><span>Observed coverage</span><strong>{summary.overallCoveragePct === null ? '—' : `${summary.overallCoveragePct}%`}</strong><small>fresh, usable camera evidence</small></article>
      </div>
      {!hasSamples ? (
        <div className="gf-empty-box gf-empty-box--compact">
          <p className="gf-empty-title">Awaiting observation samples</p>
          <p className="gf-empty-desc">
            Start a camera to see usage here.
          </p>
        </div>
      ) : (
        <div className="gf-analytics-split">
          <div className="gf-analytics-bars">
            <div className="gf-analytics-summary-line">
              <span>Observed Utilization</span>
              <strong className="gf-num">
                {summary.overallUtilizationPct !== null
                  ? `${summary.overallUtilizationPct}%`
                  : '—'}
              </strong>
              <span className="gf-machine-meta">
                Coverage{' '}
                {summary.overallCoveragePct !== null ? `${summary.overallCoveragePct}%` : '—'}
              </span>
            </div>
            <ul className="gf-util-list">
              {utilization.map((row) => {
                const machine = machineMap.get(row.equipmentId);
                const total = row.knownSeconds + row.unknownSeconds;
                const occPct = total > 0 ? (row.occupiedSeconds / total) * 100 : 0;
                const availSec = Math.max(0, row.knownSeconds - row.occupiedSeconds);
                const availPct = total > 0 ? (availSec / total) * 100 : 0;
                const unkPct = total > 0 ? (row.unknownSeconds / total) * 100 : 0;
                return (
                  <li key={row.equipmentId} className="gf-util-item">
                    <div className="gf-util-top">
                      <span>
                        <strong>{machine?.name ?? 'Equipment'}</strong>
                      </span>
                      <span className="gf-num">
                        {row.utilization !== null
                          ? `${Math.round(row.utilization * 100)}% util`
                          : 'No known'}
                        {' · '}
                        {row.coverage !== null
                          ? `${Math.round(row.coverage * 100)}% cov`
                          : '0% cov'}
                      </span>
                    </div>
                    <div
                      className="gf-stacked-bar"
                      role="img"
                      aria-label={`${machine?.name ?? 'Equipment'}: ${Math.round(row.occupiedSeconds)}s occupied, ${Math.round(availSec)}s available, ${Math.round(row.unknownSeconds)}s unknown`}
                    >
                      <span className="gf-seg-occ" style={{ width: `${occPct}%` }} />
                      <span className="gf-seg-avail" style={{ width: `${availPct}%` }} />
                      <span className="gf-seg-unk" style={{ width: `${unkPct}%` }} />
                    </div>
                    <div className="gf-util-meta">
                      <span>
                        {Math.round(row.occupiedSeconds)}s occupied /{' '}
                        {Math.round(row.knownSeconds)}s known
                      </span>
                      <span>{Math.round(row.unknownSeconds)}s unknown</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <aside className="gf-bottlenecks" aria-label="Bottleneck insights">
            <h3>Observed Insights</h3>
            {summary.busiestMachine ? (
              <div className="gf-insight-item">
                <span className="gf-dot gf-dot--occupied" aria-hidden="true" />
                <div>
                  <strong>
                    Busiest: {summary.busiestMachine.machine.name} (
                    {Math.round((summary.busiestMachine.utilization.utilization ?? 0) * 100)}%)
                  </strong>
                  <p>
                    {Math.round(summary.busiestMachine.utilization.occupiedSeconds)}s occupied
                    of {Math.round(summary.busiestMachine.utilization.knownSeconds)}s known.
                  </p>
                </div>
              </div>
            ) : (
              <p className="gf-machine-meta">
                No occupied intervals recorded yet to identify a busiest machine.
              </p>
            )}

            {summary.lowestCoverageMachine && (
              <div className="gf-insight-item">
                <span className="gf-dot gf-dot--unknown" aria-hidden="true" />
                <div>
                  <strong>
                    Lowest coverage: {summary.lowestCoverageMachine.machine.name} (
                    {Math.round((summary.lowestCoverageMachine.utilization.coverage ?? 0) * 100)}%)
                  </strong>
                  <p>
                    {Math.round(summary.lowestCoverageMachine.utilization.unknownSeconds)}s
                    unobserved or conflicted.
                  </p>
                </div>
              </div>
            )}

            <p className="gf-p0-note">
              Active member counts and wait-time savings are omitted in P0 because phone
              plans stay local and camera counts do not measure unique people.
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}

export function ZoneCoverageCard({
  machines,
  cameras,
  onManageZones,
  onSelectEquipment,
}: {
  machines: PublicMachine[];
  cameras: CameraViewModel[];
  onManageZones: () => void;
  onSelectEquipment: (equipmentId: string) => void;
}) {
  return (
    <section className="gf-card" aria-labelledby="gf-zones-heading">
      <div className="gf-card-head">
        <div className="gf-card-title-group">
          <span className="gf-icon-badge" aria-hidden="true">
            <LayersIcon size={18} />
          </span>
          <div>
            <h2 id="gf-zones-heading">Zones</h2>
            <p className="gf-card-sub">Where each station is seen.</p>
          </div>
        </div>
        <button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={onManageZones}>
          <span>Manage Zones</span>
          <ChevronRightIcon size={15} />
        </button>
      </div>

      {machines.length === 0 ? (
        <div className="gf-empty-box gf-empty-box--compact">
          <p className="gf-empty-title">No equipment zones configured</p>
          <p className="gf-empty-desc">
            Add machines and draw zone rectangles in setup to review coverage here.
          </p>
        </div>
      ) : (
        <div className="gf-floor-schematic">
          <div className="gf-floor-grid">
            {machines.map((machine) => {
              const noSource = machine.source === 'none';
              return (
                <button
                  key={machine.id}
                  type="button"
                  className={`gf-floor-zone gf-floor-zone--${machine.status}`}
                  onClick={() => onSelectEquipment(machine.id)}
                >
                  <span className="gf-floor-zone-top">
                    <span className="gf-floor-id">{machine.location ?? machine.category}</span>
                    <span className="gf-floor-cam-tag">
                      <CameraIcon size={13} />
                      <span>
                        {noSource
                          ? 'Waiting for camera'
                          : machine.source === 'manual'
                            ? 'Manual'
                            : 'Mapped'}
                      </span>
                    </span>
                  </span>
                  <strong className="gf-floor-name">{machine.name}</strong>
                  <span className="gf-floor-meta">
                    {machine.location ?? machine.category} · {statusLabel(machine.status)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="gf-floor-caption">
            {cameras.length} camera source{cameras.length === 1 ? '' : 's'} active ·{' '}
            {cameras.reduce((sum, cam) => sum + cam.zoneIds.length, 0)} mapped zone
            rectangles. Select any block to edit its zone mapping.
          </p>
        </div>
      )}
    </section>
  );
}

export function AlertsCard({
  summary,
  onAddCamera,
  onEditZones,
  onSelectEquipment,
}: {
  summary: OwnerSummary;
  onAddCamera: () => void;
  onEditZones: (cameraId: string) => void;
  onSelectEquipment: (equipmentId: string) => void;
}) {
  function runAction(alert: OwnerSummary['alerts'][number]) {
    if (alert.actionType === 'add-camera') onAddCamera();
    else if (alert.actionType === 'edit-zones' && alert.targetId) onEditZones(alert.targetId);
    else if (alert.actionType === 'select-equipment' && alert.targetId) {
      onSelectEquipment(alert.targetId);
    }
  }

  return (
    <section className="gf-card" aria-labelledby="gf-alerts-heading">
      <div className="gf-card-head">
        <div className="gf-card-title-group">
          <span className="gf-icon-badge" aria-hidden="true">
            <BellIcon size={18} />
          </span>
          <div>
            <h2 id="gf-alerts-heading">Alerts & Coverage Actions</h2>
            <p className="gf-card-sub">
              Quick actions from the latest camera updates.
            </p>
          </div>
        </div>
      </div>

      {summary.alerts.length === 0 ? (
        <div className="gf-empty-box gf-empty-box--compact">
          <p className="gf-empty-title">All monitored equipment healthy</p>
          <p className="gf-empty-desc">
            Every registered machine has fresh, non-conflicting observation coverage.
          </p>
        </div>
      ) : (
        <ul className="gf-alert-list">
          {summary.alerts.map((alert) => (
            <li key={alert.id} className={`gf-alert-row gf-alert-row--${alert.severity}`}>
              <div className="gf-alert-icon" aria-hidden="true">
                <AlertIcon size={17} />
              </div>
              <div className="gf-alert-body">
                <strong>{alert.title}</strong>
                <p>{alert.description}</p>
              </div>
              {alert.actionLabel && (
                <button
                  type="button"
                  className="gf-btn gf-btn--secondary"
                  onClick={() => runAction(alert)}
                >
                  {alert.actionLabel}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
