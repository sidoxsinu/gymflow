import type { MachineStatus, Mode } from '../../shared/api.js';
import type { ConnectionState } from '../../shared/views.js';
import { connectionLabel, modeLabel, statusLabel } from './format.js';
import { AlertIcon, GymFlowMark } from './icons.js';

export function BrandWordmark({ subtitle }: { subtitle?: string }) {
  return (
    <div className="gf-brand">
      <GymFlowMark size={28} />
      <div className="gf-brand-text">
        <span className="gf-brand-name">GymFlow</span>
        {subtitle && <span className="gf-brand-sub">{subtitle}</span>}
      </div>
    </div>
  );
}

export function StatusPill({ status }: { status: MachineStatus }) {
  return (
    <span className={`gf-status-pill gf-status-pill--${status}`}>
      <span className="gf-dot" aria-hidden="true" />
      <span>{statusLabel(status)}</span>
    </span>
  );
}

export function ConnectionPill({
  connection,
  mode,
  compact = false,
}: {
  connection: ConnectionState;
  mode: Mode;
  compact?: boolean;
}) {
  return (
    <span
      className={`gf-conn-pill gf-conn-pill--${connection}`}
      role="status"
      aria-label={`Connection ${connectionLabel(connection)}, source mode ${modeLabel(mode)}`}
    >
      <span className="gf-dot" aria-hidden="true" />
      <span>{connectionLabel(connection)}</span>
      {(!compact && (mode !== 'live' || connection !== 'live') || (compact && mode !== 'live')) && (
        <span className="gf-conn-mode">{modeLabel(mode)}</span>
      )}
    </span>
  );
}

export function ModeNotice({ mode, compact = false }: { mode: Mode; compact?: boolean }) {
  if (mode === 'live') return null;
  const text =
    mode === 'simulated'
      ? compact
        ? 'SIMULATED test fixture — not live camera evidence.'
        : 'SIMULATED mode — synthetic test fixture, no live camera evidence or gym measurements.'
      : mode === 'mixed-demo'
        ? compact
          ? 'MIXED DEMO — live & recorded feeds are not contemporaneous.'
          : 'MIXED DEMO — combining live and prerecorded views for ID fusion; not simultaneous.'
        : compact
          ? 'RECORDED fallback — analyzing local video, not live feeds.'
          : 'RECORDED mode — analyzing local prerecorded video files rather than live cameras.';

  return (
    <div className="gf-mode-notice" role="status">
      <AlertIcon size={16} />
      <span>{text}</span>
    </div>
  );
}

/**
 * Approved semicircle workout progress gauge (matching design/member-approved.webp)
 * and compact gauge option (matching Owner Utilization card).
 */
export function SemicircleGauge({
  ratio,
  centerValue,
  centerLabel,
  bottomNote,
  size = 'large',
}: {
  ratio: number;
  centerValue: string;
  centerLabel?: string;
  bottomNote?: string;
  size?: 'large' | 'mini';
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  if (size === 'mini') {
    const r = 24;
    const cx = 32;
    const cy = 30;
    const arcLen = Math.PI * r;
    const dashOffset = arcLen * (1 - clamped);
    return (
      <svg
        width="64"
        height="36"
        viewBox="0 0 64 36"
        className="gf-mini-gauge"
        aria-hidden="true"
      >
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="#EBEBE8"
          strokeWidth="7"
          strokeLinecap="round"
        />
        {clamped > 0 && (
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="#B4E45A"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
          />
        )}
      </svg>
    );
  }

  const r = 92;
  const cx = 120;
  const cy = 114;
  const arcLen = Math.PI * r;
  const dashOffset = arcLen * (1 - clamped);
  const ticks = 28;

  return (
    <div className="gf-semicircle-wrap">
      <svg
        viewBox="0 0 240 132"
        className="gf-semicircle-svg"
        role="img"
        aria-label={`${centerValue}${centerLabel ? ` ${centerLabel}` : ''}`}
      >
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="#EAEAE7"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {clamped > 0 && (
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="#BCE86D"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
          />
        )}
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const angle = Math.PI - (i / ticks) * Math.PI;
          const rInner = 68;
          const rOuter = 74;
          const x1 = cx + rInner * Math.cos(angle);
          const y1 = cy - rInner * Math.sin(angle);
          const x2 = cx + rOuter * Math.cos(angle);
          const y2 = cy - rOuter * Math.sin(angle);
          return (
            <line
              key={i}
              x1={x1.toFixed(1)}
              y1={y1.toFixed(1)}
              x2={x2.toFixed(1)}
              y2={y2.toFixed(1)}
              stroke="#DCDCD8"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="gf-semicircle-center">
        <strong className="gf-semicircle-value">{centerValue}</strong>
        {centerLabel && <span className="gf-semicircle-label">{centerLabel}</span>}
      </div>
      {bottomNote && <p className="gf-semicircle-note">{bottomNote}</p>}
    </div>
  );
}
