import type { ReactNode } from 'react';
import type { Severity } from '../lib/types';

export function Panel({
  title,
  subtitle,
  action,
  padding = '18px',
  children,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  padding?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="neer-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        overflow: 'hidden',
      }}
    >
      {(title || action) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '13px 18px',
            borderBottom: '1px solid var(--line)',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: 0 }}>
            {title && (
              <h3 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink)' }}>{title}</h3>
            )}
            {subtitle && (
              <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px' }}>
                {subtitle}
              </div>
            )}
          </div>
          {action}
        </div>
      )}
      <div style={{ padding, flex: 1, minWidth: 0 }}>{children}</div>
    </section>
  );
}

/** Pairs color + geometric shape + word so color never carries meaning alone. */
export function StatusBadge({ severity, label }: { severity: Severity; label?: string }) {
  const palette =
    severity === 'critical'
      ? { color: 'var(--critical)', bg: 'var(--critical-soft)', border: 'var(--critical-border)', defaultText: 'Critical' }
      : severity === 'watch'
        ? { color: 'var(--watch)', bg: 'var(--watch-soft)', border: 'var(--watch-border)', defaultText: 'Watch' }
        : { color: 'var(--ok)', bg: 'var(--ok-soft)', border: 'var(--ok-border)', defaultText: 'Normal' };

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '2px 9px',
        borderRadius: 'var(--radius-pill)',
        border: `1px solid ${palette.border}`,
        background: palette.bg,
        color: palette.color,
        fontSize: '11.5px',
        fontWeight: 600,
        letterSpacing: '0.01em',
        whiteSpace: 'nowrap',
        lineHeight: 1.45,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: '7px',
          height: '7px',
          background: palette.color,
          borderRadius: severity === 'normal' ? '999px' : '1px',
          transform: severity === 'watch' ? 'rotate(45deg)' : undefined,
          display: 'inline-block',
          flexShrink: 0,
        }}
      />
      {label ?? palette.defaultText}
    </span>
  );
}

export function KpiTile({
  label,
  value,
  unit,
  sub,
  accent = 'var(--aqua)',
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <div
      className="neer-panel"
      style={{
        padding: '14px 16px',
        borderLeft: `3px solid ${accent}`,
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
      }}
    >
      <span className="micro-label">{label}</span>
      <div className="tabular-nums" style={{ fontSize: '26px', fontWeight: 700, color: 'var(--ink)', lineHeight: 1.15 }}>
        {value}{' '}
        {unit && (
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--muted)' }}>{unit}</span>
        )}
      </div>
      {sub && <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{sub}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '12px 16px',
        background: 'var(--critical-soft)',
        border: '1px solid var(--critical-border)',
        borderLeft: '3px solid var(--critical)',
        borderRadius: 'var(--radius-inner)',
        color: 'var(--critical)',
        flexWrap: 'wrap',
        fontSize: '13px',
        fontWeight: 500,
      }}
    >
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          style={{
            ...secondaryBtnStyle,
            borderColor: 'var(--critical-border)',
            color: 'var(--critical)',
          }}
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <p
      style={{
        margin: 0,
        padding: '22px 16px',
        border: '1px dashed var(--line-strong)',
        borderRadius: 'var(--radius-inner)',
        color: 'var(--muted)',
        fontSize: '13px',
        textAlign: 'center',
        background: 'var(--paper-subtle)',
      }}
    >
      {text}
    </p>
  );
}

export function LoadingBlock({ height = 160 }: { height?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading data"
      style={{
        height: `${height}px`,
        background: 'var(--paper-subtle)',
        border: '1px solid var(--line)',
        borderRadius: 'var(--radius-panel)',
      }}
    />
  );
}

export const primaryBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  padding: '7px 14px',
  borderRadius: 'var(--radius-control)',
  border: '1px solid transparent',
  background: 'var(--btn-primary-bg)',
  color: 'var(--btn-primary-text)',
  fontSize: '13px',
  fontWeight: 700,
  cursor: 'pointer',
  minHeight: '36px',
  boxShadow: 'var(--shadow-xs)',
  whiteSpace: 'nowrap',
  transition: 'transform 140ms ease, filter 140ms ease',
};

export const secondaryBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  padding: '7px 12px',
  borderRadius: 'var(--radius-control)',
  border: '1px solid var(--line-strong)',
  background: 'var(--surface-elevated)',
  color: 'var(--ink)',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
  minHeight: '36px',
  whiteSpace: 'nowrap',
  transition: 'background-color 140ms ease, border-color 140ms ease',
};
