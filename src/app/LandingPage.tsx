import { useEffect, useState } from 'react';
import { useGym } from './gym-client.js';
import { BrandWordmark, StatusPill } from '../ui/components.js';
import { ModalDialog, ToastStack, useToasts } from '../ui/feedback.js';
import { SpotlightTour, useSpotlightTour } from '../ui/SpotlightTour.js';
import type { TourStep } from '../ui/SpotlightTour.js';
import { CameraIcon, CheckIcon, ChevronRightIcon, DumbbellIcon, HomeIcon, PlayIcon, SwapIcon } from '../ui/icons.js';
import '../ui/ui.css';

const LANDING_TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="hero-sim"]',
    title: 'Live Floor Preview',
    description: 'Toggle Bench Press here to see how busy-machine detection triggers a one-tap workout reroute.',
  },
  {
    selector: '[data-tour="try-demo"]',
    title: 'Try the Interactive Simulator',
    description: 'Explore the full gym floor + member workout flow with sample stations and zero setup.',
  },
  {
    selector: '[data-tour="member-card"]',
    title: 'Gym Member App',
    description: 'Join a gym via QR, generate AI workouts around open stations, and track sets and rest timers.',
  },
  {
    selector: '[data-tour="owner-card"]',
    title: 'Gym Owner Console',
    description: 'Connect any webcam or phone camera, scan equipment with AI, and share your member QR code.',
  },
];

export default function LandingPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { gym, loaded } = useGym();
  const { toasts, pushToast, dismissToast } = useToasts();
  const tour = useSpotlightTour('gymflow.tour.landing.v1', true);
  const [benchBusy, setBenchBusy] = useState(true);
  const [rerouted, setRerouted] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setBenchBusy((prev) => {
        if (prev) setRerouted(false);
        return !prev;
      });
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  function toggleSim() {
    const next = !benchBusy;
    setBenchBusy(next);
    setRerouted(false);
    pushToast(next ? 'Bench Press occupied — reroute ready!' : 'Bench Press is free again', next ? 'info' : 'success');
  }

  function applySimReroute() {
    setRerouted(true);
    pushToast('Workout adapted — Cable Row moved to #1');
  }

  return (
    <div className="gf-landing">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <ModalDialog
        open={helpOpen}
        title="How GymFlow Works"
        subtitle="Three connected steps — zero waiting on the gym floor."
        onClose={() => setHelpOpen(false)}
      >
        <div className="gf-tour-list">
          <div className="gf-tour-item">
            <span className="gf-tour-num">1</span>
            <div>
              <strong>Cameras check stations privately</strong>
              <p>Any webcam, USB camera, or paired phone detects whether a station is free or occupied locally in the browser.</p>
            </div>
          </div>
          <div className="gf-tour-item">
            <span className="gf-tour-num">2</span>
            <div>
              <strong>Scan the gym QR on your phone</strong>
              <p>Members scan once to see live availability across every registered machine.</p>
            </div>
          </div>
          <div className="gf-tour-item">
            <span className="gf-tour-num">3</span>
            <div>
              <strong>One-tap adaptive rerouting</strong>
              <p>If your next machine is busy, GymFlow suggests the best available movement next while keeping your progress intact.</p>
            </div>
          </div>
        </div>
        <div style={{ marginTop: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="gf-btn gf-btn--primary" onClick={() => { setHelpOpen(false); onNavigate('/demo'); }}>
            Launch Interactive Demo
          </button>
          <button type="button" className="gf-btn gf-btn--secondary" onClick={() => setHelpOpen(false)}>
            Got it
          </button>
        </div>
      </ModalDialog>

      <header className="gf-landing-header">
        <BrandWordmark subtitle="Smart Gym Routing" />
        <nav className="gf-landing-nav" aria-label="Primary navigation">
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={tour.start}>
            Start Tour
          </button>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => setHelpOpen(true)}>
            Overview
          </button>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/exercises')}>
            Exercises
          </button>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/owner')}>
            Owner Console
          </button>
          <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={() => onNavigate('/workout')}>
            Member App
          </button>
        </nav>
      </header>

      <main className="gf-landing-main">
        <section className="gf-landing-hero gf-landing-hero--split gf-anim-in" aria-labelledby="gf-landing-title">
          <div className="gf-landing-hero-copy">
            <span className="gf-eyebrow">LIVE EQUIPMENT AVAILABILITY</span>
            <h1 id="gf-landing-title">Never wait for a gym machine again.</h1>
            <p className="gf-landing-lead">
              GymFlow sees which stations are free in real time and automatically adapts your workout order—so you keep moving instead of standing around.
            </p>
            <div className="gf-landing-cta-row">
              <button type="button" data-tour="try-demo" className="gf-btn gf-btn--primary" onClick={() => onNavigate('/demo')}>
                <PlayIcon size={16} />
                <span>Try Live Simulator</span>
              </button>
              <button type="button" className="gf-btn gf-btn--secondary" onClick={() => onNavigate(gym ? `/workout?join=${gym.joinCode}` : '/workout')}>
                <span>{gym ? `Join ${gym.name}` : 'Open Member App'}</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
            <p className="gf-landing-status" role="status">
              {loaded && gym ? `Connected to ${gym.name} · Ready to join or explore.` : 'Try the interactive simulator with zero setup.'}
            </p>
          </div>

          <div className="gf-hero-sim" data-tour="hero-sim" aria-label="Interactive product preview">
            <div className="gf-hero-sim-head">
              <strong>Live Floor Preview</strong>
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={toggleSim}>
                {benchBusy ? 'Free Bench Press' : 'Occupy Bench Press'}
              </button>
            </div>

            <div className="gf-hero-sim-stations">
              <div className={`gf-hero-sim-tile ${benchBusy ? 'is-busy' : 'is-free'}`}>
                <span>Bench Press</span>
                <StatusPill status={benchBusy ? 'occupied' : 'available'} />
              </div>
              <div className="gf-hero-sim-tile is-free">
                <span>Cable Row</span>
                <StatusPill status="available" />
              </div>
            </div>

            <div className="gf-hero-sim-queue">
              <span className="gf-card-sub">Member Next Exercise</span>
              {benchBusy && !rerouted ? (
                <div className="gf-hero-reroute gf-anim-pop">
                  <div className="gf-hero-reroute-copy">
                    <SwapIcon size={16} />
                    <div>
                      <strong>Bench Press is occupied</strong>
                      <p>Switch to <b>Cable Row</b> now and do Bench Press next.</p>
                    </div>
                  </div>
                  <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={applySimReroute}>
                    Apply Change
                  </button>
                </div>
              ) : (
                <div className="gf-hero-active-move gf-anim-pop">
                  <span className="gf-toast-icon" aria-hidden="true"><CheckIcon size={14} /></span>
                  <div>
                    <strong>{rerouted ? 'Cable Row · Active now' : 'Bench Press · Ready now'}</strong>
                    <p>{rerouted ? 'Skipped the line · saved ~6 min waiting' : 'Station confirmed free by camera'}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="gf-landing-grid" aria-label="Choose your workspace">
          <article className="gf-landing-card gf-anim-in" data-tour="member-card">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><DumbbellIcon size={18} /></span>
              <span className="gf-inline-tag">For Lifters</span>
            </div>
            <h2>Gym Member</h2>
            <p>Join via QR, generate AI workouts around open equipment, and track sets &amp; rest timers.</p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--primary gf-btn--full" onClick={() => onNavigate(gym ? `/workout?join=${gym.joinCode}` : '/workout')}>
                <span>Open Member App</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>

          <article className="gf-landing-card gf-anim-in" data-tour="owner-card">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><CameraIcon size={18} /></span>
              <span className="gf-inline-tag">For Gyms</span>
            </div>
            <h2>Gym Owner</h2>
            <p>Connect any camera, scan gym equipment with AI, share member QR codes, and view utilization.</p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--full" onClick={() => onNavigate('/owner')}>
                <span>Open Owner Console</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>

          <article className="gf-landing-card gf-anim-in">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><HomeIcon size={18} /></span>
              <span className="gf-inline-tag">At Home</span>
            </div>
            <h2>Home Workout</h2>
            <p>Build adaptive routines from your dumbbells, bands, mat, and space with zero gym required.</p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--full" onClick={() => onNavigate('/home')}>
                <span>Start Home Workout</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>
        </section>
      </main>
      <SpotlightTour open={tour.open} steps={LANDING_TOUR_STEPS} onClose={tour.finish} />
    </div>
  );
}
