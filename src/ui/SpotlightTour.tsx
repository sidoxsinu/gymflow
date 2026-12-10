import { useCallback, useEffect, useState } from 'react';

export interface TourStep {
  selector: string;
  title: string;
  description: string;
}

interface HighlightBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function useSpotlightTour(storageKey: string, autoStart = true) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!autoStart || typeof window === 'undefined') return;
    try {
      if (localStorage.getItem(storageKey)) return;
    } catch { return; }
    const timer = setTimeout(() => setOpen(true), 450);
    return () => clearTimeout(timer);
  }, [storageKey, autoStart]);

  const start = useCallback(() => setOpen(true), []);
  const finish = useCallback(() => {
    setOpen(false);
    try { localStorage.setItem(storageKey, '1'); } catch { /* Ignore storage quota errors. */ }
  }, [storageKey]);

  return { open, start, finish };
}

export function SpotlightTour({
  open,
  steps,
  onClose,
}: {
  open: boolean;
  steps: TourStep[];
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<HighlightBox | null>(null);

  const step = steps[index];

  const measure = useCallback(() => {
    if (!open || !step || typeof document === 'undefined') { setBox(null); return; }
    const target = document.querySelector(step.selector);
    if (!target) { setBox(null); return; }
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) { setBox(null); return; }
    setBox({
      top: Math.max(4, rect.top - 6),
      left: Math.max(4, rect.left - 6),
      width: rect.width + 12,
      height: rect.height + 12,
    });
  }, [open, step]);

  useEffect(() => {
    if (!open) { setIndex(0); setBox(null); return; }
    if (!step) return;
    const target = document.querySelector(step.selector);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    const t1 = setTimeout(measure, 120);
    const t2 = setTimeout(measure, 360);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, step, measure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') {
        if (index + 1 < steps.length) setIndex((i) => i + 1);
        else onClose();
      } else if (event.key === 'ArrowLeft' && index > 0) {
        setIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, index, steps.length, onClose]);

  if (!open || !step) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const cardWidth = Math.min(360, vw - 24);
  const placeBelow = !box || box.top + box.height + 220 < vh;
  const cardTop = box
    ? placeBelow
      ? Math.min(vh - 210, box.top + box.height + 14)
      : Math.max(12, box.top - 196)
    : Math.max(24, vh / 2 - 110);
  const cardLeft = box
    ? Math.max(12, Math.min(vw - cardWidth - 12, box.left + box.width / 2 - cardWidth / 2))
    : Math.max(12, (vw - cardWidth) / 2);

  return (
    <div className="gf-tour-overlay" role="dialog" aria-modal="true" aria-label={`Walkthrough step ${index + 1} of ${steps.length}: ${step.title}`}>
      {box ? (
        <div
          className="gf-tour-spotlight"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
          aria-hidden="true"
        />
      ) : (
        <div className="gf-tour-dim" aria-hidden="true" onClick={onClose} />
      )}

      <div
        className="gf-tour-card gf-anim-pop"
        style={{ top: cardTop, left: cardLeft, width: cardWidth }}
      >
        <div className="gf-tour-card-top">
          <span className="gf-tour-step-badge gf-num">
            Step {index + 1} of {steps.length}
          </span>
          <button type="button" className="gf-tour-skip" onClick={onClose}>
            Skip tour
          </button>
        </div>
        <h3>{step.title}</h3>
        <p>{step.description}</p>
        <div className="gf-tour-card-foot">
          <div className="gf-tour-dots" aria-hidden="true">
            {steps.map((_, i) => (
              <span key={i} className={`gf-tour-dot ${i === index ? 'is-active' : ''}`} />
            ))}
          </div>
          <div className="gf-tour-actions">
            {index > 0 && (
              <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => setIndex((i) => i - 1)}>
                Back
              </button>
            )}
            <button
              type="button"
              className="gf-btn gf-btn--primary gf-btn--sm"
              onClick={() => {
                if (index + 1 < steps.length) setIndex((i) => i + 1);
                else onClose();
              }}
            >
              {index + 1 < steps.length ? 'Next' : 'Finish'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
