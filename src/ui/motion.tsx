import { useEffect, useRef, useState } from 'react';
import type { ElementType, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import gsap from 'gsap';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Runs a DOM state update inside document.startViewTransition when supported,
 * with optional directional view-transition type and reduced-motion guard.
 */
export function runViewTransition(
  update: () => void,
  direction?: 'forward' | 'backward' | 'fade',
): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    update();
    return;
  }
  const doc = document as Document & {
    startViewTransition?: (
      arg: (() => void) | { update: () => void; types?: string[] },
    ) => { finished: Promise<void> };
  };
  if (typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }
  try {
    if (direction && direction !== 'fade') {
      doc.startViewTransition({
        update: () => { flushSync(update); },
        types: [direction],
      });
    } else {
      doc.startViewTransition(() => { flushSync(update); });
    }
  } catch {
    // Fallback for browsers whose startViewTransition expects a callback function only.
    try {
      doc.startViewTransition(() => { flushSync(update); });
    } catch {
      update();
    }
  }
}

/**
 * GSAP entrance container for section/panel transitions.
 * Animates once on mount or when `triggerKey` changes; stays visible in SSR/reduced-motion.
 */
export function AnimatedContent({
  children,
  className = '',
  as: Tag = 'div',
  distance = 12,
  direction = 'vertical',
  reverse = false,
  scale = 1,
  duration = 0.28,
  delay = 0,
  ease = 'power3.out',
  triggerKey,
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'article' | 'header' | 'main';
  distance?: number;
  direction?: 'vertical' | 'horizontal';
  reverse?: boolean;
  scale?: number;
  duration?: number;
  delay?: number;
  ease?: string;
  triggerKey?: string | number;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const offset = reverse ? -distance : distance;
    const ctx = gsap.context(() => {
      gsap.from(el, {
        ...(direction === 'horizontal' ? { x: offset } : { y: offset }),
        ...(scale !== 1 ? { scale } : {}),
        opacity: 0,
        duration,
        delay,
        ease,
        clearProps: 'transform,opacity',
      });
    }, el);
    return () => ctx.revert();
  }, [distance, direction, reverse, scale, duration, delay, ease, triggerKey]);

  const Component = Tag as ElementType;
  return (
    <Component ref={ref} className={className || undefined}>
      {children}
    </Component>
  );
}

/**
 * GSAP staggered list/grid reveal.
 * Re-runs smoothly when `triggerKey` changes.
 */
export function StaggerGroup({
  children,
  className = '',
  selector = ':scope > *',
  stagger = 0.04,
  distance = 10,
  duration = 0.32,
  delay = 0,
  triggerKey,
}: {
  children: ReactNode;
  className?: string;
  selector?: string;
  stagger?: number;
  distance?: number;
  duration?: number;
  delay?: number;
  triggerKey?: string | number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    let items: NodeListOf<HTMLElement>;
    try {
      items = el.querySelectorAll<HTMLElement>(selector);
    } catch {
      return;
    }
    if (items.length === 0) return;
    const ctx = gsap.context(() => {
      gsap.from(items, {
        y: distance,
        opacity: 0,
        duration,
        delay,
        stagger: Math.min(stagger, 0.25 / Math.max(1, items.length / 4)),
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, el);
    return () => ctx.revert();
  }, [selector, stagger, distance, duration, delay, triggerKey]);

  return (
    <div ref={ref} className={className || undefined}>
      {children}
    </div>
  );
}

/**
 * ReactBits-inspired GSAP split-word reveal for headings.
 * Renders full accessible text in SSR/reduced-motion and staggers words in browser.
 */
export function SplitText({
  text,
  as: Tag = 'h1',
  id,
  className = '',
  delay = 0,
  stagger = 0.045,
  duration = 0.55,
  y = 18,
}: {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  id?: string;
  className?: string;
  delay?: number;
  stagger?: number;
  duration?: number;
  y?: number;
}) {
  const ref = useRef<HTMLElement>(null);
  const words = text.split(/\s+/).filter(Boolean);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const targets = el.querySelectorAll<HTMLElement>('.gf-split-word');
    if (targets.length === 0) return;
    const ctx = gsap.context(() => {
      gsap.from(targets, {
        y,
        opacity: 0,
        duration,
        delay,
        stagger,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, el);
    return () => ctx.revert();
  }, [text, delay, stagger, duration, y]);

  const Component = Tag as ElementType;
  return (
    <Component ref={ref} id={id} className={`gf-split-text ${className}`.trim()} aria-label={text}>
      {words.map((word, index) => (
        <span key={`${word}-${index}`} className="gf-split-clip" aria-hidden="true">
          <span className="gf-split-word">
            {word}
            {index < words.length - 1 ? '\u00A0' : ''}
          </span>
        </span>
      ))}
    </Component>
  );
}

/**
 * ReactBits-inspired GSAP magnetic hover wrapper for primary action controls.
 */
export function Magnet({
  children,
  className = '',
  strength = 0.22,
  disabled = false,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || disabled || prefersReducedMotion()) return;
    const finePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;
    if (!finePointer) return;

    const onMove = (event: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const dx = (event.clientX - (rect.left + rect.width / 2)) * strength;
      const dy = (event.clientY - (rect.top + rect.height / 2)) * strength;
      gsap.to(el, { x: dx, y: dy, duration: 0.25, ease: 'power3.out', overwrite: 'auto' });
    };
    const onLeave = () => {
      gsap.to(el, { x: 0, y: 0, duration: 0.45, ease: 'elastic.out(1, 0.45)', overwrite: 'auto' });
    };

    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseleave', onLeave);
    return () => {
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseleave', onLeave);
      gsap.set(el, { clearProps: 'transform' });
    };
  }, [strength, disabled]);

  return (
    <span ref={ref} className={`gf-magnet ${className}`.trim()}>
      {children}
    </span>
  );
}

/**
 * ReactBits-inspired crisp click-spark overlay tuned to GymFlow's lime/ink theme.
 */
export function ClickSpark({
  children,
  sparkColor = '#7cb32b',
  sparkRadius = 22,
  sparkCount = 8,
  duration = 380,
}: {
  children: ReactNode;
  sparkColor?: string;
  sparkRadius?: number;
  sparkCount?: number;
  duration?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sparksRef = useRef<{ x: number; y: number; angle: number; start: number }[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      const ctx = canvas.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function drawFrame(now: number) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) { rafRef.current = null; return; }
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    sparksRef.current = sparksRef.current.filter((spark) => {
      const elapsed = now - spark.start;
      if (elapsed >= duration) return false;
      const progress = elapsed / duration;
      const eased = 1 - Math.pow(1 - progress, 3);
      const dist = eased * sparkRadius;
      const len = 8 * (1 - eased);
      const x1 = spark.x + dist * Math.cos(spark.angle);
      const y1 = spark.y + dist * Math.sin(spark.angle);
      const x2 = spark.x + (dist + len) * Math.cos(spark.angle);
      const y2 = spark.y + (dist + len) * Math.sin(spark.angle);

      ctx.strokeStyle = sparkColor;
      ctx.globalAlpha = 1 - progress;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      return true;
    });

    if (sparksRef.current.length > 0) {
      rafRef.current = requestAnimationFrame(drawFrame);
    } else {
      rafRef.current = null;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (prefersReducedMotion()) return;
    if (event.button !== 0) return;
    const now = performance.now();
    for (let i = 0; i < sparkCount; i++) {
      sparksRef.current.push({
        x: event.clientX,
        y: event.clientY,
        angle: (2 * Math.PI * i) / sparkCount,
        start: now,
      });
    }
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(drawFrame);
  }

  return (
    <div className="gf-click-spark-root" onPointerDown={handlePointerDown}>
      <canvas ref={canvasRef} className="gf-click-spark-canvas" aria-hidden="true" />
      {children}
    </div>
  );
}

/**
 * Smooth CountUp for live KPIs and progress values.
 */
export function CountUp({
  value,
  suffix = '',
  prefix = '',
  fallback = '—',
  duration = 0.45,
  className = '',
}: {
  value: number | null;
  suffix?: string;
  prefix?: string;
  fallback?: string;
  duration?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState<number | null>(value);
  const currentRef = useRef<{ val: number }>({ val: value ?? 0 });

  useEffect(() => {
    if (value === null || !Number.isFinite(value)) {
      setDisplay(null);
      return;
    }
    if (prefersReducedMotion()) {
      currentRef.current.val = value;
      setDisplay(value);
      return;
    }
    const tween = gsap.to(currentRef.current, {
      val: value,
      duration,
      ease: 'power2.out',
      onUpdate: () => setDisplay(Math.round(currentRef.current.val)),
      onComplete: () => setDisplay(value),
    });
    return () => { tween.kill(); };
  }, [value, duration]);

  if (value === null || !Number.isFinite(value)) {
    return <span className={className || undefined}>{fallback}</span>;
  }
  return (
    <span className={`gf-num ${className}`.trim()}>
      {prefix}{display ?? value}{suffix}
    </span>
  );
}

