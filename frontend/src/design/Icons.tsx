/** Crisp 1.5px stroke monochrome SVG icons (zero emojis). */

interface IconProps {
  size?: number;
  color?: string;
}

const base = (size: number, color: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: color,
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
});

export function IconDroplet({ size = 18, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </svg>
  );
}

export function IconOverview({ size = 17, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  );
}

export function IconPlan({ size = 17, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <path d="M4 6h16" />
      <path d="M4 12h10" />
      <path d="M4 18h13" />
      <circle cx="18" cy="12" r="2" />
    </svg>
  );
}

export function IconScenarios({ size = 17, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <path d="M4 21v-7" />
      <path d="M4 10V3" />
      <path d="M12 21v-9" />
      <path d="M12 8V3" />
      <path d="M20 21v-5" />
      <path d="M20 12V3" />
      <path d="M1 14h6" />
      <path d="M9 8h6" />
      <path d="M17 16h6" />
    </svg>
  );
}

export function IconField({ size = 17, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    </svg>
  );
}

export function IconResident({ size = 17, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5 10v10h14V10" />
      <path d="M9 20v-6h6v6" />
    </svg>
  );
}

export function IconLog({ size = 17, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  );
}

export function IconPlay({ size = 14, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <polygon points="6 4 20 12 6 20 6 4" fill={color} stroke="none" />
    </svg>
  );
}

export function IconPause({ size = 14, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <rect x="6" y="4" width="4" height="16" fill={color} stroke="none" />
      <rect x="14" y="4" width="4" height="16" fill={color} stroke="none" />
    </svg>
  );
}

export function IconStep({ size = 14, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <polygon points="5 4 15 12 5 20 5 4" />
      <line x1="19" y1="5" x2="19" y2="19" />
    </svg>
  );
}

export function IconSun({ size = 15, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

export function IconMoon({ size = 15, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

export function IconArrowLeft({ size = 15, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

export function IconDownload({ size = 15, color = 'currentColor' }: IconProps) {
  return (
    <svg {...base(size, color)}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
