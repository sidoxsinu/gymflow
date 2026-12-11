import { useEffect, useState } from 'react';
import type { OwnerNavSection, OwnerViewProps } from '../../shared/views.js';
import { computeOwnerSummary, formatHeaderDate } from './format.js';
import {
  BookIcon,
  CalendarIcon,
  CameraIcon,
  ChartIcon,
  CompassIcon,
  CopyIcon,
  DashboardIcon,
  DumbbellIcon,
  LogOutIcon,
  MapPinIcon,
  PlusIcon,
  QrCodeIcon,
  RefreshIcon,
  SettingsIcon,
  UsersIcon,
} from './icons.js';
import { AnimatedContent, CountUp } from './motion.js';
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
  const workspaceReady = props.workspaceReady !== false;
  const requestedSection = props.activeSection ?? internalSection;
  const section = !workspaceReady && requestedSection !== 'settings' ? 'dashboard' : requestedSection;
  const setSection = (next: OwnerNavSection) => {
    if (!workspaceReady && next !== 'dashboard' && next !== 'settings') return;
    setInternalSection(next);
    props.onSectionChange?.(next);
  };
  const { toasts, pushToast, dismissToast } = useToasts();
  const tour = useSpotlightTour('gymflow.tour.owner.v1', false);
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

  const allNavItems: { id: OwnerNavSection; label: string; icon: typeof DashboardIcon }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: DashboardIcon },
    { id: 'cameras', label: 'Cameras', icon: CameraIcon },
    { id: 'equipment', label: 'Equipment', icon: DumbbellIcon },
    { id: 'analytics', label: 'Analytics', icon: ChartIcon },
    { id: 'members', label: 'Members', icon: UsersIcon },
  ];
  const navItems = workspaceReady ? allNavItems : allNavItems.filter((item) => item.id === 'dashboard');

  const todayLabel = formatHeaderDate(Date.now());
  const utilRatio =
    summary.overallUtilizationPct !== null ? summary.overallUtilizationPct / 100 : 0;
  const firstCameraId = props.cameras[0]?.id;
  const compactCameras = section !== 'dashboard' && section !== 'cameras';
  const openSetup = () => { setSection('cameras'); props.onAddCamera(); };
  const editZones = (id: string) => { setSection('cameras'); props.onEditZones(id); };
  const selectEquipment = (id: string) => { setSection('cameras'); props.onSelectEquipment(id); };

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
          {props.onLogout && (
            <button
              type="button"
              className="gf-sidebar-btn gf-sidebar-btn--danger"
              onClick={props.onLogout}
            >
              <LogOutIcon size={18} />
              <span>Log out</span>
            </button>
          )}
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
            <button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={tour.start}>
              <CompassIcon size={15} />
              <span>Tour</span>
            </button>
            <button type="button" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={() => setGuideOpen(true)}>
              <BookIcon size={15} />
              <span>Guide</span>
            </button>
            {workspaceReady && <>
              <button type="button" data-tour="owner-share-qr" className="gf-btn gf-btn--secondary gf-btn--compact" onClick={() => setQrOpen(true)}>
                <QrCodeIcon size={15} />
                <span>Share QR</span>
              </button>
              <button
                type="button"
                data-tour="owner-add-camera"
                className="gf-btn gf-btn--primary gf-btn--compact"
                onClick={openSetup}
              >
                <PlusIcon size={15} />
                <span>Add Camera</span>
              </button>
              <button
                type="button"
                className="gf-btn gf-btn--secondary gf-btn--compact"
                onClick={() => setConfirmReset(true)}
              >
                <RefreshIcon size={15} />
                <span>Reset</span>
              </button>
            </>}
          </div>
        </header>

        <main id="gf-owner-main" className="gf-owner-main" tabIndex={-1}>
          {props.onNavigateHome && (
            <nav className="gf-owner-breadcrumb" aria-label="Breadcrumb">
              <a href="/" onClick={(e) => { e.preventDefault(); props.onNavigateHome?.(); }}>GymFlow Home</a>
              <span>/</span>
              <span>Owner · {section}</span>
            </nav>
          )}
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

          {workspaceReady && <ModeNotice mode={props.mode} />}

          {props.error && (
            <div className="gf-error-banner" role="alert">
              {props.error}
            </div>
          )}

          <div className="gf-owner-stack">
          {!workspaceReady ? (
            <AnimatedContent className="gf-card gf-first-run-card" distance={10} duration={0.3}>
              <div className="gf-card-head">
                <div>
                  <span className="gf-eyebrow">START HERE</span>
                  <h2>Create your gym</h2>
                  <p className="gf-card-sub">Add your gym name. Cameras, stations and member QR unlock next.</p>
                </div>
              </div>
              {props.management}
            </AnimatedContent>
          ) : <>
          {section === 'dashboard' && (
              <section className="gf-kpi-strip" aria-label="Gym summary">
                <article className="gf-kpi-card">
                  <div className="gf-kpi-icon">
                    <DumbbellIcon size={18} />
                  </div>
                  <div className="gf-kpi-content">
                        <span className="gf-kpi-label">Equipment</span>
                    <div className="gf-kpi-value-row">
                      <strong className="gf-kpi-value gf-num"><CountUp value={summary.totalMachines} /></strong>
                      <span className="gf-kpi-breakdown gf-num">
                        <span>{summary.availableCount} free</span>
                        <span>·</span>
                        <span>{summary.occupiedCount} busy</span>
                        <span>·</span>
                        <span>{summary.unknownCount} unknown</span>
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
                        <CountUp value={summary.overallUtilizationPct} suffix="%" />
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
                        <CountUp value={summary.overallCoveragePct} suffix="%" />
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
                        <CountUp value={summary.onlineCameraCount} /> / {summary.totalCameraCount}
                      </strong>
                      <span className="gf-kpi-breakdown gf-num">
                        {props.events.length} updates
                      </span>
                    </div>
                  </div>
                </article>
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

          {section !== 'dashboard' && section !== 'cameras' && (
            <AnimatedContent triggerKey={section} distance={8} duration={0.22}>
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
                  {props.memberInvite}
                  {props.membersManagement ?? props.management ?? <div className="gf-card"><p>Member management is not available until an owner workspace is connected.</p></div>}
                </div>
              )}
            </AnimatedContent>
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
          {section === 'settings' && props.onLogout && (
            <section className="gf-card gf-session-end-card" aria-label="Account session">
              <div className="gf-card-head">
                <div>
                  <h2>Account &amp; session</h2>
                  <p className="gf-card-sub">Sign out of this owner console and stop active local camera streams.</p>
                </div>
                <button
                  type="button"
                  className="gf-btn gf-btn--danger-outline"
                  onClick={props.onLogout}
                >
                  <LogOutIcon size={16} />
                  <span>Log out</span>
                </button>
              </div>
            </section>
          )}
          </>}
          </div>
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
              }}>
                <CopyIcon size={15} />
                <span>Copy join link</span>
              </button>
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
      <ModalDialog
        open={confirmReset}
        title="Reset workspace?"
        subtitle="Clears cameras, mapped zones, and session metrics on this device."
        onClose={() => setConfirmReset(false)}
      >
        <div className="gf-row-actions" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="gf-btn gf-btn--secondary" onClick={() => setConfirmReset(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="gf-btn gf-btn--danger-outline"
            onClick={() => {
              setConfirmReset(false);
              props.onReset();
              pushToast('Workspace reset', 'info');
            }}
          >
            <RefreshIcon size={15} />
            <span>Confirm reset</span>
          </button>
        </div>
      </ModalDialog>
      <SpotlightTour open={tour.open} steps={OWNER_TOUR_STEPS} onClose={tour.finish} />
    </div>
  );
}
