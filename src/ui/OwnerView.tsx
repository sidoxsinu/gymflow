import { useState } from 'react';
import type { OwnerNavSection, OwnerViewProps } from '../../shared/views.js';
import { computeOwnerSummary, formatHeaderDate } from './format.js';
import {
  CalendarIcon,
  CameraIcon,
  ChartIcon,
  DashboardIcon,
  DumbbellIcon,
  MapPinIcon,
  PlusIcon,
  RefreshIcon,
  SettingsIcon,
} from './icons.js';
import {
  BrandWordmark,
  ConnectionPill,
  ModeNotice,
  SemicircleGauge,
} from './components.js';
import {
  AlertsCard,
  AnalyticsCard,
  CameraGridCard,
  EquipmentStatusCard,
  EventsCard,
  ZoneCoverageCard,
} from './owner/OwnerSections.js';
import './ui.css';

/** Presentational owner console matching approved desktop design & frozen OwnerViewProps. */
export function OwnerView(props: OwnerViewProps) {
  const [internalSection, setInternalSection] = useState<OwnerNavSection>('dashboard');
  const section = props.activeSection ?? internalSection;
  const setSection = (next: OwnerNavSection) => {
    setInternalSection(next);
    props.onSectionChange?.(next);
  };
  const [confirmReset, setConfirmReset] = useState(false);
  const summary = computeOwnerSummary({
    machines: props.machines,
    cameras: props.cameras,
    utilization: props.utilization,
    connection: props.connection,
    events: props.events,
  });

  const navItems: { id: OwnerNavSection; label: string; icon: typeof DashboardIcon }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: DashboardIcon },
    { id: 'cameras', label: 'Cameras', icon: CameraIcon },
    { id: 'equipment', label: 'Equipment', icon: DumbbellIcon },
    { id: 'analytics', label: 'Analytics', icon: ChartIcon },
    { id: 'members', label: 'Members', icon: DashboardIcon },
  ];

  const todayLabel = formatHeaderDate(Date.now());
  const utilRatio =
    summary.overallUtilizationPct !== null ? summary.overallUtilizationPct / 100 : 0;
  const firstCameraId = props.cameras[0]?.id;
  const compactCameras = section !== 'dashboard' && section !== 'cameras';
  const openSetup = () => { setSection('cameras'); props.onAddCamera(); };
  const editZones = (id: string) => { setSection('cameras'); props.onEditZones(id); };
  const selectEquipment = (id: string) => { setSection('cameras'); props.onSelectEquipment(id); };
  const jumpToSetupCard = (targetId: string) => {
    setSection('settings');
    requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <div className="gf-owner">
      <a className="gf-skip-link" href="#gf-owner-main">
        Skip to owner content
      </a>

      <aside className="gf-sidebar" aria-label="Owner sections">
        <div className="gf-sidebar-top">
          <BrandWordmark subtitle="Owner Console" />
        </div>

        <nav className="gf-sidebar-nav" aria-label="Owner primary navigation">
          {navItems.map((item) => {
            const IconComp = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`gf-sidebar-btn ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setSection(item.id)}
              >
                <IconComp size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="gf-sidebar-bottom">
          <button
            type="button"
            className={`gf-sidebar-btn ${section === 'settings' ? 'is-active' : ''}`}
            aria-current={section === 'settings' ? 'page' : undefined}
            onClick={() => setSection('settings')}
          >
            <SettingsIcon size={18} />
            <span>Settings</span>
          </button>
        </div>
      </aside>

      <div className="gf-owner-body">
        <header className="gf-owner-header">
          <div className="gf-owner-pills">
            <div className="gf-info-pill">
              <MapPinIcon size={16} />
              <span>{props.gymName}</span>
            </div>
            <div className="gf-info-pill">
              <CalendarIcon size={16} />
              <span className="gf-num">{todayLabel}</span>
            </div>
            <ConnectionPill connection={props.connection} mode={props.mode} />
          </div>

          <div className="gf-owner-actions">
            <button type="button" className="gf-btn gf-btn--secondary" onClick={() => jumpToSetupCard('gf-gym-management')}>Manage gym</button>
            <button type="button" className="gf-btn gf-btn--secondary" onClick={() => jumpToSetupCard('gf-member-connect')}>Connect phone</button>
            <button
              type="button"
              className="gf-btn gf-btn--primary"
              onClick={openSetup}
            >
              <PlusIcon size={16} />
              <span>Add Camera</span>
            </button>
            <button
              type="button"
              className="gf-btn gf-btn--secondary"
              onClick={() => setConfirmReset(true)}
            >
              <RefreshIcon size={16} />
              <span>Reset</span>
            </button>
            {confirmReset && <div role="group" aria-label="Confirm demo reset" className="gf-card-actions">
              <span role="status">Stop cameras and reset equipment, zones and session metrics?</span>
              <button type="button" className="gf-btn gf-btn--secondary" onClick={() => { setConfirmReset(false); props.onReset(); }}>Confirm reset</button>
              <button type="button" className="gf-btn gf-btn--secondary" onClick={() => setConfirmReset(false)}>Cancel</button>
            </div>}
          </div>
        </header>

        <main id="gf-owner-main" className="gf-owner-main" tabIndex={-1}>
          <div className="gf-page-title-row">
            <h1 className="gf-owner-title">
              {section === 'dashboard'
                ? 'Operations Overview'
                : section === 'cameras'
                  ? 'Cameras & Zone Mapping'
                  : section === 'equipment'
                    ? 'Equipment Registry & Status'
                    : section === 'analytics'
                      ? 'Measured Utilization & Events'
                      : section === 'members'
                        ? 'Members & Invite'
                      : 'Analyzer Settings & Setup'}
            </h1>
            {section !== 'dashboard' && (
              <button
                type="button"
                className="gf-btn gf-btn--secondary"
                onClick={() => setSection('dashboard')}
              >
                Back to Overview
              </button>
            )}
          </div>

          <ModeNotice mode={props.mode} />

          {props.error && (
            <div className="gf-error-banner" role="alert">
              {props.error}
            </div>
          )}

          {section === 'dashboard' && (
              <section className="gf-kpi-strip" aria-label="Measured summary metrics">
                <article className="gf-kpi-card">
                  <div className="gf-kpi-icon">
                    <DumbbellIcon size={18} />
                  </div>
                  <div className="gf-kpi-content">
                    <span className="gf-kpi-label">Unique Machines</span>
                    <div className="gf-kpi-value-row">
                      <strong className="gf-kpi-value gf-num">{summary.totalMachines}</strong>
                      <span className="gf-kpi-breakdown gf-num">
                        {summary.availableCount} avail · {summary.occupiedCount} occ ·{' '}
                        {summary.unknownCount} unk
                      </span>
                    </div>
                  </div>
                </article>

                <article className="gf-kpi-card">
                  <div className="gf-kpi-icon">
                    <ChartIcon size={18} />
                  </div>
                  <div className="gf-kpi-content">
                    <span className="gf-kpi-label">Observed Utilization</span>
                    <div className="gf-kpi-value-row">
                      <strong className="gf-kpi-value gf-num">
                        {summary.overallUtilizationPct !== null
                          ? `${summary.overallUtilizationPct}%`
                          : '—'}
                      </strong>
                      <SemicircleGauge
                        size="mini"
                        ratio={utilRatio}
                        centerValue={
                          summary.overallUtilizationPct !== null
                            ? `${summary.overallUtilizationPct}%`
                            : '—'
                        }
                      />
                    </div>
                  </div>
                </article>

                <article className="gf-kpi-card">
                  <div className="gf-kpi-icon">
                    <DashboardIcon size={18} />
                  </div>
                  <div className="gf-kpi-content">
                    <span className="gf-kpi-label">Observation Coverage</span>
                    <div className="gf-kpi-value-row">
                      <strong className="gf-kpi-value gf-num">
                        {summary.overallCoveragePct !== null
                          ? `${summary.overallCoveragePct}%`
                          : '—'}
                      </strong>
                      <span className="gf-kpi-breakdown gf-num">
                        {summary.totalKnownSeconds > 0
                          ? `${Math.round(summary.totalKnownSeconds)}s known`
                          : 'No samples yet'}
                      </span>
                    </div>
                  </div>
                </article>

                <article className="gf-kpi-card">
                  <div className="gf-kpi-icon gf-kpi-icon--accent">
                    <CameraIcon size={18} />
                  </div>
                  <div className="gf-kpi-content">
                    <span className="gf-kpi-label">Camera Sources</span>
                    <div className="gf-kpi-value-row">
                      <strong className="gf-kpi-value gf-num">
                        {summary.onlineCameraCount} / {summary.totalCameraCount}
                      </strong>
                      <span className="gf-kpi-breakdown gf-num">
                        {props.events.length} logged transitions
                      </span>
                    </div>
                  </div>
                </article>
              </section>
          )}

          {section === 'dashboard' && props.cameras.length === 0 && (
            <section className="gf-card gf-onboarding-strip" aria-label="Quick setup checklist">
              <div className="gf-card-head">
                <div>
                  <h2>Quick Setup</h2>
                  <p className="gf-card-sub">Follow these steps to configure your gym and share live availability with members.</p>
                </div>
              </div>
              <div className="gf-onboarding-steps">
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => jumpToSetupCard('gf-gym-management')}>
                  1. {props.gymName ? `Gym: ${props.gymName}` : 'Create Gym'}
                </button>
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => setSection('equipment')}>
                  2. Equipment ({props.machines.length})
                </button>
                <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={openSetup}>
                  3. Add Camera &amp; Zones
                </button>
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => jumpToSetupCard('gf-member-connect')}>
                  4. Share Member QR
                </button>
              </div>
            </section>
          )}

              {(section === 'dashboard' || section === 'cameras') && <div className={section === 'dashboard' ? 'gf-owner-grid gf-owner-grid--primary' : `gf-owner-camera-row${compactCameras ? ' gf-owner-camera-row--compact' : ''}`}>
                <CameraGridCard
                  cameras={props.cameras}
                  compact={compactCameras}
                  onAddCamera={openSetup}
                  onEditZones={editZones}
                  onRemoveCamera={props.onRemoveCamera}
                />
                {section === 'dashboard' && <EquipmentStatusCard
                  machines={props.machines}
                  utilization={props.utilization}
                  onViewAll={() => setSection('equipment')}
                  onSelectEquipment={selectEquipment}
                  onManualReport={props.onManualReport}
                />}
              </div>}

          {section === 'dashboard' && (
            <>
              <div className="gf-owner-grid gf-owner-grid--even">
                <EventsCard
                  events={props.events}
                  machines={props.machines}
                  onViewAll={() => setSection('analytics')}
                />
                <AnalyticsCard
                  machines={props.machines}
                  utilization={props.utilization}
                  summary={summary}
                />
              </div>

              <div className="gf-owner-grid gf-owner-grid--even">
                <ZoneCoverageCard
                  machines={props.machines}
                  cameras={props.cameras}
                  onManageZones={() =>
                    firstCameraId ? editZones(firstCameraId) : openSetup()
                  }
                  onSelectEquipment={selectEquipment}
                />
                <AlertsCard
                  summary={summary}
                  onAddCamera={openSetup}
                  onEditZones={editZones}
                  onSelectEquipment={selectEquipment}
                />
              </div>
            </>
          )}

          {section === 'cameras' && (
            <div className="gf-owner-stack">
              <ZoneCoverageCard
                machines={props.machines}
                cameras={props.cameras}
                onManageZones={() =>
                  firstCameraId ? editZones(firstCameraId) : openSetup()
                }
                onSelectEquipment={selectEquipment}
              />
            </div>
          )}

          {section === 'equipment' && (
            <div className="gf-owner-stack">
              <EquipmentStatusCard
                machines={props.machines}
                utilization={props.utilization}
                expandedAll
                onSelectEquipment={selectEquipment}
                onManualReport={props.onManualReport}
              />
              <AlertsCard
                summary={summary}
                onAddCamera={openSetup}
                onEditZones={editZones}
                onSelectEquipment={selectEquipment}
              />
            </div>
          )}

          {section === 'analytics' && (
            <div className="gf-owner-stack">
              <AlertsCard summary={summary} onAddCamera={openSetup} onEditZones={editZones} onSelectEquipment={selectEquipment} />
              <AnalyticsCard
                machines={props.machines}
                utilization={props.utilization}
                summary={summary}
              />
              <EventsCard
                events={props.events}
                machines={props.machines}
                limit={50}
              />
            </div>
          )}

          {section === 'members' && (
            <div className="gf-owner-stack">
              {props.management ?? <div className="gf-card"><p>Member management is not available until an owner workspace is connected.</p></div>}
              {props.memberInvite}
            </div>
          )}

          {(section === 'dashboard' || section === 'analytics') && props.advice}
          {props.setup !== null && (
            <section
              className="gf-card gf-setup-card"
              aria-label="Analyzer setup"
              hidden={section === 'equipment' || section === 'analytics' || section === 'members'}
            >
              {section === 'settings' && props.management}
              {props.setup}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
