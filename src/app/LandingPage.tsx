import { useGym } from './gym-client.js';
import { BrandWordmark } from '../ui/components.js';
import { CameraIcon, ChevronRightIcon, DumbbellIcon, HomeIcon, PlayIcon } from '../ui/icons.js';
import '../ui/ui.css';

export default function LandingPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { gym, loaded } = useGym();

  return (
    <div className="gf-landing">
      <header className="gf-landing-header">
        <BrandWordmark subtitle="Smart Gym Operations" />
        <nav className="gf-landing-nav" aria-label="Primary navigation">
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/exercises')}>
            Exercises
          </button>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/demo')}>
            Interactive Demo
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
        <section className="gf-landing-hero" aria-labelledby="gf-landing-title">
          <div className="gf-landing-hero-copy">
            <span className="gf-eyebrow">LIVE EQUIPMENT INTELLIGENCE</span>
            <h1 id="gf-landing-title">Adaptive workouts built around real gym availability.</h1>
            <p className="gf-landing-lead">
              GymFlow pairs privacy-first camera occupancy detection with adaptive member routing so athletes skip busy machines and gym owners see measured station demand.
            </p>
            <div className="gf-landing-cta-row">
              <button type="button" className="gf-btn gf-btn--primary" onClick={() => onNavigate('/demo')}>
                <PlayIcon size={16} />
                <span>Launch Interactive Demo</span>
              </button>
              <button type="button" className="gf-btn gf-btn--secondary" onClick={() => onNavigate('/exercises')}>
                <span>Browse Exercise Library</span>
              </button>
            </div>
            <p className="gf-landing-status" role="status">
              {loaded && gym
                ? `Active demo gym ready: ${gym.name}${gym.location ? ` · ${gym.location}` : ''}`
                : 'No account setup required to explore the interactive sandbox or Home mode.'}
            </p>
          </div>
        </section>

        <section className="gf-landing-grid" aria-label="Choose your workspace">
          <article className="gf-landing-card">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><DumbbellIcon size={18} /></span>
              <span className="gf-inline-tag">Member</span>
            </div>
            <h2>Gym Member</h2>
            <p>
              Scan your gym QR code or join in seconds, see live station availability, auto-reroute around occupied machines, and track sets &amp; rest timers.
            </p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--primary gf-btn--full" onClick={() => onNavigate(gym ? `/workout?join=${gym.joinCode}` : '/workout')}>
                <span>{gym ? `Join ${gym.name}` : 'Open Member App'}</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>

          <article className="gf-landing-card">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><CameraIcon size={18} /></span>
              <span className="gf-inline-tag">Operator</span>
            </div>
            <h2>Gym Owner</h2>
            <p>
              Monitor stations over HTTPS with local COCO-SSD person detection, map equipment zones, scan equipment photos with AI, and share member QR links.
            </p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--full" onClick={() => onNavigate('/owner')}>
                <span>Open Owner Console</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>

          <article className="gf-landing-card">
            <div className="gf-landing-card-top">
              <span className="gf-icon-badge" aria-hidden="true"><HomeIcon size={18} /></span>
              <span className="gf-inline-tag">Zero CCTV</span>
            </div>
            <h2>Home Workout</h2>
            <p>
              Generate adaptive routines tailored to your bodyweight, dumbbells, bands, and floor space — complete with curated substitutions and progress tracking.
            </p>
            <div className="gf-landing-card-actions">
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--full" onClick={() => onNavigate('/home')}>
                <span>Start Home Workout</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </article>
        </section>

        <section className="gf-landing-steps" aria-label="How GymFlow works">
          <div className="gf-landing-step">
            <span className="gf-num">01</span>
            <div>
              <strong>Connect or explore</strong>
              <p>Try the interactive sandbox immediately or connect a live camera in Owner Console.</p>
            </div>
          </div>
          <div className="gf-landing-step">
            <span className="gf-num">02</span>
            <div>
              <strong>Live occupancy stays honest</strong>
              <p>Unknown or obstructed views never fake availability; only confirmed free stations turn green.</p>
            </div>
          </div>
          <div className="gf-landing-step">
            <span className="gf-num">03</span>
            <div>
              <strong>One-tap workout rerouting</strong>
              <p>Pending exercises reorder safely around busy stations while keeping logged sets and rest intact.</p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
