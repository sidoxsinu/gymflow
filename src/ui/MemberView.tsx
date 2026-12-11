import { useState } from 'react';
import type { MemberViewProps } from '../../shared/views.js';
import { connectionLabel } from './format.js';
import {
  CalendarIcon,
  ChevronLeftIcon,
  DumbbellIcon,
  HomeIcon,
  LogOutIcon,
  UserIcon,
} from './icons.js';
import { BrandWordmark, ConnectionPill, ModeNotice } from './components.js';
import { ModalDialog, ToastStack, useToasts } from './feedback.js';
import { AnimatedContent } from './motion.js';
import { playUiSound } from './sounds.js';
import { SpotlightTour, useSpotlightTour } from './SpotlightTour.js';
import type { TourStep } from './SpotlightTour.js';
import { MemberHomeTab } from './member/MemberHomeTab.js';
import { MemberWorkoutTab } from './member/MemberWorkoutTab.js';
import { MemberPlanTab } from './member/MemberPlanTab.js';
import './ui.css';

type MemberTab = 'home' | 'workout' | 'plan' | 'profile';

const MEMBER_TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="member-status"]',
    title: '1. Live Floor Connection',
    description: 'Shows whether you are receiving live gym equipment updates or training in local Home mode.',
  },
  {
    selector: '[data-tour="member-main"]',
    title: '2. Adaptive Workout Queue',
    description: 'See today’s progress and equipment status. When a station turns Occupied, tap Apply Change to jump to an open alternative.',
  },
  {
    selector: '[data-tour="member-nav-plan"]',
    title: '3. Build or Ask AI',
    description: 'Create a workout plan, describe your focus in plain English, or switch to Home mode anytime.',
  },
  {
    selector: '[data-tour="member-guide-btn"]',
    title: '4. Replay Walkthrough',
    description: 'Tap ? anytime to replay this spotlight walkthrough.',
  },
];

/** Presentational member experience matching approved mobile design & frozen MemberViewProps. */
export function MemberView(props: MemberViewProps & { initialTab?: MemberTab }) {
  const homeMode = props.plan?.mode === 'home' || (!props.plan && props.preferredMode === 'home');
  const [tab, setTabState] = useState<MemberTab>(props.initialTab ?? 'home');
  const { toasts, pushToast, dismissToast } = useToasts();
  const tour = useSpotlightTour('gymflow.tour.member.v1', false);
  const [guideOpen, setGuideOpen] = useState(false);
  function setTab(next: MemberTab) {
    setTabState(next);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }

  const navItems: { id: MemberTab; label: string; icon: typeof HomeIcon }[] = [
    { id: 'home', label: 'Home', icon: HomeIcon },
    { id: 'workout', label: 'Workout', icon: DumbbellIcon },
    { id: 'plan', label: 'Plan', icon: CalendarIcon },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const pageTitle =
    tab === 'workout'
      ? 'Workout'
      : tab === 'plan'
        ? 'Plan'
        : tab === 'profile'
          ? 'Profile'
          : 'Today';

  return (
    <div className="gf-member">
      <div className="gf-member-shell">
        <header className={`gf-member-header ${tab === 'home' ? 'gf-member-header--home' : 'gf-member-header--sub'}`}>
          {tab === 'home' ? (
            <>
              <BrandWordmark />
              <div className="gf-member-header-right" data-tour="member-status">
                <>{homeMode ? <span className="gf-machine-meta">Home · local</span> : <ConnectionPill connection={props.connection} mode={props.mode} compact />}</>
                <button
                  type="button"
                  data-tour="member-guide-btn"
                  className="gf-circle-icon-btn"
                  aria-label="Replay walkthrough"
                  onClick={tour.start}
                >
                  ?
                </button>
                <button
                  type="button"
                  className="gf-circle-icon-btn"
                  aria-label="Open session and device status"
                  onClick={() => setTab('profile')}
                >
                  <UserIcon size={18} />
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className="gf-circle-icon-btn"
                aria-label="Back to Home"
                onClick={() => setTab('home')}
              >
                <ChevronLeftIcon size={20} />
              </button>
              <h1 className="gf-member-bar-title">{pageTitle}</h1>
              <>{homeMode ? <span className="gf-machine-meta">Home · local</span> : <ConnectionPill connection={props.connection} mode={props.mode} compact />}</>
            </>
          )}
        </header>

        <main className="gf-member-main" data-tour="member-main">
          {tab === 'home' && (
            <h1 className="gf-visually-hidden">{props.gymName} Member Home</h1>
          )}

          {!homeMode && <ModeNotice mode={props.mode} compact />}

          {props.aiGeneration?.message && <div className="gf-warning-banner" role="status">{props.aiGeneration.message}</div>}

          {props.error && (
            <div className="gf-error-banner" role="alert">
              {props.error}
            </div>
          )}

          <AnimatedContent key={tab} triggerKey={tab} distance={12} duration={0.28}>
          {tab === 'home' && (
            <MemberHomeTab
              machines={props.machines}
              plan={props.plan}
              preferredMode={props.preferredMode}
              recommendation={props.recommendation}
              connection={props.connection}
              mode={props.mode}
              nowMs={props.nowMs}
              history={props.history}
              onStart={props.onStart}
              onOpenWorkout={() => setTab('workout')}
              onOpenPlan={() => setTab('plan')}
            />
          )}

          {tab === 'workout' && (
            <MemberWorkoutTab
              plan={props.plan}
              machines={props.machines}
              recommendation={props.recommendation}
              connection={props.connection}
              nowMs={props.nowMs}
              homeSetup={props.homeSetup}
              onLogInterval={props.onLogInterval ? (id) => { props.onLogInterval?.(id); playUiSound('rest'); pushToast('Interval recorded!'); } : undefined}
              onLogSet={props.onLogSet ? (id, reps) => { props.onLogSet?.(id, reps); playUiSound('rest'); pushToast('Set logged!'); } : undefined}
              homeAlternatives={props.homeAlternatives}
              onSubstitute={props.onSubstitute}
              onRankAlternatives={props.onRankAlternatives}
              alternativeAdvice={props.alternativeAdvice}
              onApplyReroute={(proposalId) => { props.onApplyReroute(proposalId); playUiSound('success'); pushToast('Workout reordered around busy equipment!'); }}
              onStart={(id) => { props.onStart(id); playUiSound('click'); pushToast('Exercise started', 'info'); }}
              onComplete={(id) => { props.onComplete(id); playUiSound('success'); pushToast('Exercise completed!'); }}
              onLock={props.onLock}
              onClearPlan={props.onClearPlan}
              onOpenPlan={() => setTab('plan')}
            />
          )}

          {tab === 'plan' && (
            <MemberPlanTab
              preferredMode={props.preferredMode}
              profile={props.profile}
              templates={props.templates}
              machines={props.machines}
              currentPlan={props.plan}
              homeSetup={props.homeSetup}
              connection={props.connection}
              mode={props.mode}
              aiGeneration={props.aiGeneration}
              onGenerateAiPlan={props.onGenerateAiPlan}
              onPreviewBudgetChange={props.onPreviewBudgetChange}
              onCreatePlan={(input) => { props.onCreatePlan(input); pushToast('Workout plan ready!'); }}
              onClearPlan={props.onClearPlan}
              onPlanCreated={() => setTab('workout')}
            />
          )}

          {tab === 'profile' && (
            <section className="gf-m-stack" aria-label="Session details">
              <div className="gf-m-card gf-profile-card">
                <h2>{props.gymName}</h2>

                <dl className="gf-detail-grid gf-detail-grid--stacked">
                  <div>
                    <dt>Connection</dt>
                    <dd>{homeMode ? 'Home' : connectionLabel(props.connection)}</dd>
                  </div>
                  {!homeMode && (
                    <div>
                      <dt>Equipment</dt>
                      <dd className="gf-num">{props.machines.length}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Active Local Plan</dt>
                    <dd>{props.plan ? props.plan.name : 'None'}</dd>
                  </div>
                </dl>

                <div className="gf-row-actions">
                  <button
                    type="button"
                    className="gf-btn gf-btn--secondary gf-btn--sm"
                    onClick={() => setTab('home')}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="gf-btn gf-btn--primary gf-btn--sm"
                    onClick={() => setTab('plan')}
                  >
                    Open plan
                  </button>
                </div>
              </div>

              {props.profileSlot}

              <div className="gf-m-card gf-profile-card">
                <details><summary>Privacy</summary><p className="gf-m-subtitle">Camera video stays at the gym. Your plan stays on this device.</p></details>
                {props.profileLinks}
              </div>

              {props.onLogout && (
                <div className="gf-m-card gf-session-end-card">
                  <button
                    type="button"
                    className="gf-btn gf-btn--danger-outline gf-btn--full"
                    onClick={props.onLogout}
                  >
                    <LogOutIcon size={16} />
                    <span>{props.logoutLabel ?? 'Log out'}</span>
                  </button>
                </div>
              )}
            </section>
          )}
          </AnimatedContent>
        </main>

        <nav className="gf-bottom-nav" aria-label="Member navigation">
          {navItems.map((item) => {
            const IconComp = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-tour={`member-nav-${item.id}`}
                className={`gf-bottom-nav-btn ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
              >
                <span className="gf-bottom-nav-pill" aria-hidden="true">
                  <IconComp size={20} />
                </span>
                <span className="gf-bottom-nav-label">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <ModalDialog
        open={guideOpen}
        title="How GymFlow Works"
        subtitle="Your workout adapts automatically to live gym equipment."
        onClose={() => setGuideOpen(false)}
      >
        <div className="gf-tour-list">
          <div className="gf-tour-item"><span className="gf-tour-num">1</span><div><strong>Build or ask AI</strong><p>Pick a goal or describe your focus in Plan (e.g. "30m chest &amp; arms").</p></div></div>
          <div className="gf-tour-item"><span className="gf-tour-num">2</span><div><strong>Adapt with one tap</strong><p>When a machine turns Occupied, tap Apply Change to jump to an open station.</p></div></div>
          <div className="gf-tour-item"><span className="gf-tour-num">3</span><div><strong>Track sets &amp; rest</strong><p>Log reps and follow built-in rest timers; completed sessions save to History.</p></div></div>
        </div>
      </ModalDialog>
      <SpotlightTour open={tour.open} steps={MEMBER_TOUR_STEPS} onClose={tour.finish} />
    </div>
  );
}
