import { useState } from 'react';
import type { MemberViewProps } from '../../shared/views.js';
import { connectionLabel, modeLabel } from './format.js';
import {
  CalendarIcon,
  ChevronLeftIcon,
  DumbbellIcon,
  HomeIcon,
  UserIcon,
} from './icons.js';
import { BrandWordmark, ConnectionPill, ModeNotice } from './components.js';
import { MemberHomeTab } from './member/MemberHomeTab.js';
import { MemberWorkoutTab } from './member/MemberWorkoutTab.js';
import { MemberPlanTab } from './member/MemberPlanTab.js';
import './ui.css';

type MemberTab = 'home' | 'workout' | 'plan' | 'profile';

/** Presentational member experience matching approved mobile design & frozen MemberViewProps. */
export function MemberView(props: MemberViewProps & { initialTab?: MemberTab }) {
  const homeMode = props.plan?.mode === 'home' || (!props.plan && props.preferredMode === 'home');
  const [tab, setTabState] = useState<MemberTab>(props.initialTab ?? 'home');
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
        ? 'Create Plan'
        : tab === 'profile'
          ? 'Session & Status'
          : 'Today';

  return (
    <div className="gf-member">
      <div className="gf-member-shell">
        <header className={`gf-member-header ${tab === 'home' ? 'gf-member-header--home' : 'gf-member-header--sub'}`}>
          {tab === 'home' ? (
            <>
              <BrandWordmark />
              <div className="gf-member-header-right">
                <>{homeMode ? <span className="gf-machine-meta">Home · local</span> : <ConnectionPill connection={props.connection} mode={props.mode} compact />}</>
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

        <main className="gf-member-main">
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
              onLogInterval={props.onLogInterval}
              onLogSet={props.onLogSet}
              homeAlternatives={props.homeAlternatives}
              onSubstitute={props.onSubstitute}
              onRankAlternatives={props.onRankAlternatives}
              alternativeAdvice={props.alternativeAdvice}
              onApplyReroute={props.onApplyReroute}
              onStart={props.onStart}
              onComplete={props.onComplete}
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
              onCreatePlan={props.onCreatePlan}
              onClearPlan={props.onClearPlan}
              onPlanCreated={() => setTab('workout')}
            />
          )}

          {tab === 'profile' && (
            <section className="gf-m-stack" aria-label="Session details">
              {props.profileSlot}
              <div className="gf-m-card gf-profile-card">
                <h2>{props.gymName}</h2>
                <p className="gf-m-subtitle">
                  {homeMode ? 'Local home workout using your declared equipment and space.' : 'Real-time workout guidance connected over local gym Wi-Fi.'}
                </p>

                <dl className="gf-detail-grid gf-detail-grid--stacked">
                  <div>
                    <dt>{homeMode ? 'Connection' : 'Relay Connection'}</dt>
                    <dd>{homeMode ? 'Local (no gym relay required)' : connectionLabel(props.connection)}</dd>
                  </div>
                  <div>
                    <dt>Source Mode</dt>
                    <dd>{homeMode ? 'Home · self-reported' : modeLabel(props.mode)}</dd>
                  </div>
                  {!homeMode && (
                    <div>
                      <dt>Monitored Machines</dt>
                      <dd className="gf-num">{props.machines.length}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Active Local Plan</dt>
                    <dd>{props.plan ? props.plan.name : 'None'}</dd>
                  </div>
                </dl>
              </div>

              <div className="gf-m-card gf-profile-card">
                <h3>Privacy &amp; Availability Notice</h3>
                <p className="gf-m-subtitle">
                  No camera permissions are requested on this phone and no video leaves the
                  gym analyzer Mac. Workout plans and locks are stored locally in your
                  browser. Equipment availability is advisory only and never reserves a
                  machine.
                </p>
                <div className="gf-row-actions">
                  <button
                    type="button"
                    className="gf-btn gf-btn--secondary"
                    onClick={() => setTab('home')}
                  >
                    Back to Today
                  </button>
                  <button
                    type="button"
                    className="gf-btn gf-btn--primary"
                    onClick={() => setTab('plan')}
                  >
                    Configure Plan
                  </button>
                </div>
              </div>
            </section>
          )}
        </main>

        <nav className="gf-bottom-nav" aria-label="Member navigation">
          {navItems.map((item) => {
            const IconComp = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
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
    </div>
  );
}
