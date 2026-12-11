import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** Shared GymFlow abstract mark used identically across owner and member views. */
export function GymFlowMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="#D4F19B" />
      <rect x="7" y="9" width="4" height="11" rx="2" transform="rotate(14 7 9)" fill="#232323" />
      <rect x="13" y="7" width="4" height="14" rx="2" transform="rotate(14 13 7)" fill="#232323" />
      <rect x="19" y="10" width="3.5" height="9" rx="1.75" transform="rotate(14 19 10)" fill="#283A12" />
    </svg>
  );
}

export function DashboardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="4" width="8" height="7" rx="2" />
      <rect x="13" y="4" width="8" height="5" rx="2" />
      <rect x="13" y="11" width="8" height="9" rx="2" />
      <rect x="3" y="13" width="8" height="7" rx="2" />
    </Icon>
  );
}

export function CameraIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.5" y="6.5" width="13" height="11" rx="2.5" />
      <path d="M15.5 10.5l5.5-3v9l-5.5-3" />
    </Icon>
  );
}

export function DumbbellIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.5 7v10" />
      <path d="M17.5 7v10" />
      <path d="M4 9.5v5" />
      <path d="M20 9.5v5" />
      <path d="M6.5 12h11" />
    </Icon>
  );
}

export function ChartIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 19.5V13" />
      <path d="M9.5 19.5V9" />
      <path d="M15 19.5V5" />
      <path d="M20.5 19.5V11" />
    </Icon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </Icon>
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5.5 9.5V20h13V9.5" />
    </Icon>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3.5V6.5" />
      <path d="M16 3.5V6.5" />
      <path d="M3.5 10h17" />
    </Icon>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 19.5a7 7 0 0 1 14 0" />
    </Icon>
  );
}

export function MapPinIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 1 1 13 0c0 5.6-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.2" />
    </Icon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 6 6 6-6 6" />
    </Icon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m15 6-6 6 6 6" />
    </Icon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </Icon>
  );
}

export function UnlockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V7.5a4 4 0 0 1 7.6-1.7" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7.5 5.5 18.5 12l-11 6.5V5.5Z" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </Icon>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20 6v5h-5" />
      <path d="M4 18v-5h5" />
      <path d="M5.6 9A7.5 7.5 0 0 1 18.5 8l1.5 1.5" />
      <path d="M18.4 15A7.5 7.5 0 0 1 5.5 16L4 14.5" />
    </Icon>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5" />
      <circle cx="12" cy="16.5" r="0.6" fill="currentColor" />
    </Icon>
  );
}

export function SwapIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 7h12l-3-3" />
      <path d="M17 17H5l3 3" />
    </Icon>
  );
}

export function LayersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Z" />
      <path d="m3.5 12.5 8.5 4.5 8.5-4.5" />
      <path d="m3.5 16.5 8.5 4.5 8.5-4.5" />
    </Icon>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5l3.5 2" />
    </Icon>
  );
}

export function ActivityIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 12h4l2.5-6 5 12 2.5-6h4" />
    </Icon>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7h16" />
      <path d="M4 17h16" />
      <circle cx="9" cy="7" r="2" fill="var(--surface)" />
      <circle cx="15" cy="17" r="2" fill="var(--surface)" />
    </Icon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="M7 7l1 12.5h8L17 7" />
    </Icon>
  );
}

export function BellIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.5 16.5h11l-1.2-2.2V10a4.3 4.3 0 0 0-8.6 0v4.3l-1.2 2.2Z" />
      <path d="M10.2 19a2 2 0 0 0 3.6 0" />
    </Icon>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </Icon>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="9.5" cy="8.5" r="3" />
      <path d="M3.5 19a6 6 0 0 1 12 0" />
      <path d="M16.5 6.5a2.5 2.5 0 0 1 0 5" />
      <path d="M18 19a4.5 4.5 0 0 0-3-4.2" />
    </Icon>
  );
}

export function QrCodeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2" />
      <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2" />
      <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2" />
      <path d="M14 14h2.5v2.5H14z" fill="currentColor" stroke="none" />
      <path d="M18 14h2.5v2.5" />
      <path d="M14 19.5h6.5V18" />
    </Icon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Icon>
  );
}

export function XIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Icon>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12h14" />
    </Icon>
  );
}

export function SmartphoneIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18h2" />
    </Icon>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3 4.5 6v5.5c0 4.8 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.7 7.5-9.5V6L12 3Z" />
      <path d="m9.2 12.2 2 2 3.8-4" />
    </Icon>
  );
}

export function CompassIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.2 8.8-2 5-5 2 2-5 5-2Z" />
    </Icon>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v16H7a2.5 2.5 0 0 0-2.5 2.5V5.5Z" />
      <path d="M7 15h12.5" />
    </Icon>
  );
}

export function BoltIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 2.5 5.5 13h6l-1 8.5L18.5 11h-6l.5-8.5Z" />
    </Icon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </Icon>
  );
}

/** Picks a simple equipment-appropriate thin line glyph based on machine/exercise name. */
export function EquipmentGlyph({ name, size = 20 }: { name: string; size?: number }) {
  const lower = name.toLowerCase();
  if (lower.includes('bench') || lower.includes('chest')) {
    return (
      <Icon size={size}>
        <path d="M4 16h16" />
        <path d="M7 16v3" />
        <path d="M17 16v3" />
        <path d="M9 12V6" />
        <path d="M15 12V6" />
        <path d="M6.5 8h11" />
      </Icon>
    );
  }
  if (lower.includes('lat') || lower.includes('pulldown')) {
    return (
      <Icon size={size}>
        <path d="M12 4v15" />
        <path d="M6 6h12" />
        <path d="M8.5 14.5h7" />
        <path d="M9 19h6" />
      </Icon>
    );
  }
  if (lower.includes('cable') || lower.includes('row')) {
    return (
      <Icon size={size}>
        <path d="M6 5v14" />
        <path d="M18 5v14" />
        <path d="M6 9h5" />
        <path d="M18 9h-5" />
        <circle cx="12" cy="9" r="1.5" />
      </Icon>
    );
  }
  if (lower.includes('treadmill') || lower.includes('walk') || lower.includes('march') || lower.includes('step')) {
    return (
      <Icon size={size}>
        <path d="M4 18h14l2-2" />
        <path d="M16 16l2-8h2" />
        <circle cx="11" cy="7" r="1.5" />
        <path d="M9 14l2-4 2 2 2 2" />
      </Icon>
    );
  }
  if (lower.includes('bike') || lower.includes('cycle')) {
    return (
      <Icon size={size}>
        <circle cx="6.5" cy="16.5" r="3" />
        <circle cx="17.5" cy="16.5" r="3" />
        <path d="M9.5 16.5l3-6h3.5" />
        <path d="M11 8h3" />
      </Icon>
    );
  }
  if (lower.includes('squat') || lower.includes('rack')) {
    return (
      <Icon size={size}>
        <path d="M6 5v14" />
        <path d="M18 5v14" />
        <path d="M4 8.5h16" />
        <path d="M9 19h6" />
      </Icon>
    );
  }
  if (lower.includes('shoulder') || lower.includes('overhead')) {
    return (
      <Icon size={size}>
        <circle cx="12" cy="8.5" r="2" />
        <path d="M7 5.5h10" />
        <path d="M8.5 12v7" />
        <path d="M15.5 12v7" />
        <path d="M8.5 12h7" />
      </Icon>
    );
  }
  if (lower.includes('bridge') || lower.includes('mat') || lower.includes('hinge')) {
    return (
      <Icon size={size}>
        <path d="M3 18h18" />
        <path d="M6 16l5-5 4 2 3 3" />
      </Icon>
    );
  }
  if (lower.includes('band')) {
    return (
      <Icon size={size}>
        <path d="M4 12c3-3 13-3 16 0" />
        <path d="M4 12c3 3 13 3 16 0" />
        <circle cx="4" cy="12" r="1.2" />
        <circle cx="20" cy="12" r="1.2" />
      </Icon>
    );
  }
  if (lower.includes('leg')) {
    return (
      <Icon size={size}>
        <path d="M5 18h14" />
        <path d="M7 18l5-8 5 3" />
        <path d="M15 7l4 4" />
      </Icon>
    );
  }
  return <DumbbellIcon size={size} />;
}
