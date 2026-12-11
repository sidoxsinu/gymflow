import { useState } from 'react';
import { useGym } from './gym-client.js';
import { BrandWordmark } from '../ui/components.js';
import { ModalDialog, ToastStack, useToasts } from '../ui/feedback.js';
import { AnimatedContent, StaggerGroup } from '../ui/motion.js';
import { SpotlightTour, useSpotlightTour } from '../ui/SpotlightTour.js';
import type { TourStep } from '../ui/SpotlightTour.js';
import { BookIcon, CameraIcon, ChevronRightIcon, CompassIcon, DumbbellIcon, HomeIcon, QrCodeIcon, SwapIcon } from '../ui/icons.js';
import '../ui/ui.css';

const LANDING_TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="member-card"]',
    title: 'Member App',
    description: 'Join via QR, plan around open machines, and log sets.',
  },
  {
    selector: '[data-tour="owner-card"]',
    title: 'Owner Console',
    description: 'Connect cameras, map station zones, and share member QR.',
  },
];

export default function LandingPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { gym, loaded } = useGym();
  const { toasts, dismissToast } = useToasts();
  const tour = useSpotlightTour('gymflow.tour.landing.v1', false);
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <div className="gf-landing">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <ModalDialog
        open={helpOpen}
        title="How GymFlow Works"
        subtitle="Three connected steps on your gym floor."
        onClose={() => setHelpOpen(false)}
      >
        <div className="gf-tour-list">
          <div className="gf-tour-item">
            <span className="gf-icon-badge" aria-hidden="true"><CameraIcon size={16} /></span>
            <div>
              <strong>1. Local station checks</strong>
              <p>Webcam or paired phone checks availability in the browser.</p>
            </div>
          </div>
          <div className="gf-tour-item">
            <span className="gf-icon-badge" aria-hidden="true"><QrCodeIcon size={16} /></span>
            <div>
              <strong>2. Scan gym QR</strong>
              <p>Members open live station status with no camera access needed.</p>
            </div>
          </div>
          <div className="gf-tour-item">
            <span className="gf-icon-badge" aria-hidden="true"><SwapIcon size={16} /></span>
            <div>
              <strong>3. One-tap rerouting</strong>
              <p>Busy station ahead? Apply the suggested next available move.</p>
            </div>
          </div>
        </div>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={() => setHelpOpen(false)}>
            Done
          </button>
        </div>
      </ModalDialog>

      <header className="gf-landing-header">
        <BrandWordmark subtitle="Live Gym Routing" />
        <nav className="gf-landing-nav" aria-label="Primary navigation">
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={tour.start}>
            <CompassIcon size={15} />
            <span>Tour</span>
          </button>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => setHelpOpen(true)}>
            <BookIcon size={15} />
            <span>Guide</span>
          </button>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/exercises')}>
            <DumbbellIcon size={15} />
            <span>Exercises</span>
          </button>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/owner')}>
            <CameraIcon size={15} />
            <span>Owner</span>
          </button>
          <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={() => onNavigate('/workout')}>
            <span>Member App</span>
            <ChevronRightIcon size={15} />
          </button>
        </nav>
      </header>

      <main className="gf-landing-main">
        <AnimatedContent as="section" className="gf-landing-hero" distance={14} duration={0.34}>
          <div className="gf-landing-hero-copy">
            <span className="gf-eyebrow">LIVE EQUIPMENT ROUTING</span>
            <h1 id="gf-landing-title">Keep moving when machines are busy.</h1>
            <p className="gf-landing-lead">
              Live station availability and one-tap workout reroutes synced from floor cameras to your phone.
            </p>
            <div className="gf-landing-cta-row">
              <button type="button" className="gf-btn gf-btn--primary" onClick={() => onNavigate(gym ? `/workout?join=${gym.joinCode}` : '/workout')}>
                <DumbbellIcon size={16} />
                <span>{gym ? `Join ${gym.name}` : 'Open Member App'}</span>
                <ChevronRightIcon size={16} />
              </button>
              <button type="button" className="gf-btn gf-btn--secondary" onClick={() => onNavigate('/owner')}>
                <CameraIcon size={16} />
                <span>Owner Console</span>
              </button>
            </div>
            <p className="gf-landing-status" role="status">
              {loaded && gym ? `Connected · ${gym.name}` : 'Local studio ready · connect a camera in Owner Console'}
            </p>
          </div>
        </AnimatedContent>

        <StaggerGroup className="gf-landing-grid" delay={0.08} stagger={0.05}>
          <article className="gf-landing-card gf-interactive-card" data-tour="member-card">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><DumbbellIcon size={18} /></span>
              <span className="gf-inline-tag">Lifter</span>
            </div>
            <h2>Gym Member</h2>
            <p>Live machine status, adaptive reroutes, and set logging.</p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--primary gf-btn--full" onClick={() => onNavigate(gym ? `/workout?join=${gym.joinCode}` : '/workout')}>
                <span>Open Member App</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>

          <article className="gf-landing-card gf-interactive-card" data-tour="owner-card">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><CameraIcon size={18} /></span>
              <span className="gf-inline-tag">Owner</span>
            </div>
            <h2>Gym Owner</h2>
            <p>Map cameras to stations, monitor usage, and share join QR.</p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--full" onClick={() => onNavigate('/owner')}>
                <span>Open Owner Console</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>

          <article className="gf-landing-card gf-interactive-card">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><HomeIcon size={18} /></span>
              <span className="gf-inline-tag">Home</span>
            </div>
            <h2>Home Workout</h2>
            <p>Adaptive routines built for your own gear and space.</p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--full" onClick={() => onNavigate('/home')}>
                <span>Start Home Workout</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>
        </StaggerGroup>
      </main>
      <SpotlightTour open={tour.open} steps={LANDING_TOUR_STEPS} onClose={tour.finish} />
    </div>
  );
}
