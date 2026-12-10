import { useEffect, useState } from 'react';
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
import { ModalDialog, ToastStack, useToasts } from './feedback.js';
import { SpotlightTour, useSpotlightTour } from './SpotlightTour.js';
import type { TourStep } from './SpotlightTour.js';
import './ui.css';

const OWNER_TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="owner-add-camera"]',
    title: '1. Connect Any Camera',
    description: 'Use a webcam, USB camera, recorded clip, or pair a smartphone over HTTPS. Video stays local on your device.',
  },
  {
    selector: '[data-tour="owner-share-qr"]',
    title: '2. Share Member QR Code',
    description: 'Open your gym QR code right here so members scan once and join with live equipment updates.',
  },
  {
    selector: '.gf-card--cameras',
    title: '3. Live Camera Analysis',
    description: 'Watch local person detection and zone occupancy update in real time.',
  },
  {
    selector: '.gf-card--equipment',
    title: '4. Equipment Status',
    description: 'Track Available, Occupied, and Unknown stations or override availability manually.',
  },
  {
    selector: '.gf-sidebar-nav',
    title: '5. Manage Everything',
    description: 'Switch between Dashboard, Cameras, Equipment, Analytics, Members, and Settings.',
  },
];

/** Presentational owner console matching approved desktop design & frozen OwnerViewProps. */
export function OwnerView(props: OwnerViewProps) {
  const [internalSection, setInternalSection] = useState<OwnerNavSection>('dashboard');
  const section = props.activeSection ?? internalSection;
  const setSection = (next: OwnerNavSection) => {
    setInternalSection(next);
    props.onSectionChange?.(next);
  };
  const { toasts, pushToast, dismissToast } = useToasts();
  const tour = useSpotlightTour('gymflow.tour.owner.v1', true);
  const [qrOpen, setQrOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  useEffect(() => {
    if (!qrOpen || typeof fetch !== 'function') return;
    let active = true;
    Promise.all([
      fetch('/api/local/member-urls').then((r) => (r.ok ? r.json() as Promise<{ memberUrls?: string[] }> : null)).catch(() => null),
      fetch('/api/gym').then((r) => (r.ok ? r.json() as Promise<{ gym?: { joinCode?: string } }> : null)).catch(() => null),
    ]).then(([urlsData, gymData]) => {
      if (!active) return;
      const base = urlsData?.memberUrls?.[0] ?? `${window.location.origin}/workout`;
      const code = gymData?.gym?.joinCode;
      setQrUrl(code ? `${base}?join=${code}` : base);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [qrOpen]);
  useEffect(() => {
    const openSection = (event: Event) => {
      const next = (event as CustomEvent<unknown>).detail;
      if (next === 'members' || next === 'cameras' || next === 'settings') setSection(next);
    };
    window.addEventListener('gymflow:owner-section', openSection);
    return () => window.removeEventListener('gymflow:owner-section', openSection);
  }, [props.onSectionChange]);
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
          <BrandWordmark />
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
            <button type="button" className="gf-btn gf-btn--secondary" onClick={tour.start}>
              Tour
            </button>
            <button type="button" className="gf-btn gf-btn--secondary" onClick={() => setGuideOpen(true)}>
              Guide
            </button>
            <button type="button" data-tour="owner-share-qr" className="gf-btn gf-btn--secondary" onClick={() => setQrOpen(true)}>
              Share QR
            </button>
            <button
              type="button"
              data-tour="owner-add-camera"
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
              <span role="status">Reset this workspace?</span>
              <button type="button" className="gf-btn gf-btn--secondary" onClick={() => { setConfirmReset(false); props.onReset(); pushToast('Workspace reset', 'info'); }}>Confirm reset</button>
              <button type="button" className="gf-btn gf-btn--secondary" onClick={() => setConfirmReset(false)}>Cancel</button>
            </div>}
          </div>
        </header>

        <main id="gf-owner-main" className="gf-owner-main" tabIndex={-1}>
          <div className="gf-page-title-row">
            <h1 className="gf-owner-title">
              {section === 'dashboard'
                ? 'Dashboard'
                : section === 'cameras'
                  ? 'Cameras'
                  : section === 'equipment'
                    ? 'Equipment'
                    : section === 'analytics'
                      ? 'Analytics'
                      : section === 'members'
                        ? 'Members'
                      : 'Settings'}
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
              <section className="gf-kpi-strip" aria-label="Gym summary">
                <article className="gf-kpi-card">
                  <div className="gf-kpi-icon">
                    <DumbbellIcon size={18} />
                  </div>
                  <div className="gf-kpi-content">
                        <span className="gf-kpi-label">Equipment</span>
                    <div className="gf-kpi-value-row">
                      <strong className="gf-kpi-value gf-num">{summary.totalMachines}</strong>
                      <span className="gf-kpi-breakdown gf-num">
                        {summary.availableCount} available · {summary.occupiedCount} occupied ·{' '}
                        {summary.unknownCount} unknown
                      </span>
                    </div>
                  </div>
                </article>

                <article className="gf-kpi-card">
                  <div className="gf-kpi-icon">
                    <ChartIcon size={18} />
                  </div>
                  <div className="gf-kpi-content">
                        <span className="gf-kpi-label">Utilization</span>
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
                        <span className="gf-kpi-label">Coverage</span>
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
                        <span className="gf-kpi-label">Cameras</span>
                    <div className="gf-kpi-value-row">
                      <strong className="gf-kpi-value gf-num">
                        {summary.onlineCameraCount} / {summary.totalCameraCount}
                      </strong>
                      <span className="gf-kpi-breakdown gf-num">
                        {props.events.length} updates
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
                  <h2>Set up your gym</h2>
                </div>
              </div>
              <div className="gf-onboarding-steps">
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => jumpToSetupCard('gf-gym-management')}>
                  1. {props.gymName ? 'Gym' : 'Create gym'}
                </button>
                <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={openSetup}>
                  2. Camera + equipment
                </button>
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => setSection('members')}>
                  3. Invite members
                </button>
              </div>
            </section>
          )}

              {(section === 'dashboard' || section === 'cameras' || props.cameras.length > 0) && (
                <div
                  className={section === 'dashboard' ? 'gf-owner-grid gf-owner-grid--primary' : `gf-owner-camera-row${compactCameras ? ' gf-owner-camera-row--compact' : ''}`}
                  style={compactCameras ? { position: 'fixed', left: '-9999px', top: 0, width: 320, opacity: 0.001, pointerEvents: 'none' } : undefined}
                  aria-hidden={compactCameras || undefined}
                >
                <CameraGridCard
                  cameras={props.cameras}
                  compact={compactCameras}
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
                </div>
              )}

          {section === 'dashboard' && (
            <div className="gf-owner-grid gf-owner-grid--even">
              <AnalyticsCard
                machines={props.machines}
                utilization={props.utilization}
                summary={summary}
                events={props.events}
              />
              <AlertsCard
                summary={summary}
                onAddCamera={openSetup}
                onEditZones={editZones}
                onSelectEquipment={selectEquipment}
              />
            </div>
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
                events={props.events}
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
              aria-label="Setup"
              hidden={section === 'equipment' || section === 'analytics' || section === 'members'}
            >
              {section === 'settings' && props.management}
              {props.setup}
            </section>
          )}
        </main>
      </div>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <ModalDialog
        open={qrOpen}
        title={`Invite Members to ${props.gymName}`}
        subtitle="Members scan this QR code or open the link to see live station availability and auto-reroute workouts."
        onClose={() => setQrOpen(false)}
      >
        {qrUrl ? (
          <div className="gf-qr-modal-body">
            <img width="200" height="200" src={`/api/local/member-qr.svg?url=${encodeURIComponent(qrUrl)}`} alt={`Member join QR for ${props.gymName}`} />
            <p className="gf-card-sub" style={{ wordBreak: 'break-all' }}><a href={qrUrl} target="_blank" rel="noreferrer">{qrUrl}</a></p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="gf-btn gf-btn--primary" onClick={() => {
                void navigator.clipboard.writeText(qrUrl).then(() => pushToast('Member join link copied!')).catch(() => pushToast('Copy the link above', 'info'));
              }}>Copy join link</button>
              <button type="button" className="gf-btn gf-btn--secondary" onClick={() => { setQrOpen(false); setSection('members'); }}>
                Manage members
              </button>
            </div>
          </div>
        ) : <p className="gf-card-sub">Generating QR code…</p>}
      </ModalDialog>
      <ModalDialog
        open={guideOpen}
        title="Owner Console Guide"
        subtitle="Set up your gym floor in 3 simple steps."
        onClose={() => setGuideOpen(false)}
      >
        <div className="gf-tour-list">
          <div className="gf-tour-item"><span className="gf-tour-num">1</span><div><strong>Create gym &amp; equipment</strong><p>Add machines manually or upload a gym photo for AI recognition.</p></div></div>
          <div className="gf-tour-item"><span className="gf-tour-num">2</span><div><strong>Connect any camera</strong><p>Use a webcam, USB camera, recorded video, or pair a phone over HTTPS—video never leaves your device.</p></div></div>
          <div className="gf-tour-item"><span className="gf-tour-num">3</span><div><strong>Share your QR code</strong><p>Members scan once to get live occupancy and one-tap workout rerouting.</p></div></div>
        </div>
      </ModalDialog>
      <SpotlightTour open={tour.open} steps={OWNER_TOUR_STEPS} onClose={tour.finish} />
    </div>
  );
}
