import type { ReactNode } from 'react';
import type { Severity } from '../lib/types';

export function Panel({
  title,
  action,
  children,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--line)',
        borderRadius: '2px',
        padding: '16px',
      }}
    >
      {(title || action) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '12px',
            paddingBottom: '8px',
            borderBottom: '1px solid var(--line)',
          }}
        >
          {title && (
            <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)' }}>{title}</h3>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Pairs color + shape + word so color never carries meaning alone (SPEC.md §10.2). */
export function StatusBadge({ severity, label }: { severity: Severity; label?: string }) {
  const color =
    severity === 'critical'
      ? 'var(--critical)'
      : severity === 'watch'
        ? 'var(--watch)'
        : 'var(--ok)';
  const bg =
    severity === 'critical'
      ? 'var(--critical-soft)'
      : severity === 'watch'
        ? 'var(--watch-soft)'
        : 'var(--ok-soft)';
  const text = label ?? (severity === 'critical' ? 'Critical' : severity === 'watch' ? 'Watch' : 'Normal');

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '2px 8px',
        borderRadius: '2px',
        border: `1px solid ${color}`,
        background: bg,
        color,
        fontSize: '13px',
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: '8px',
          height: '8px',
          background: color,
          borderRadius: severity === 'normal' ? '999px' : '0px',
          transform: severity === 'watch' ? 'rotate(45deg)' : undefined,
          display: 'inline-block',
        }}
      />
      {text}
    </span>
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
        border: '1px solid var(--critical)',
        borderRadius: '2px',
        color: 'var(--critical)',
        flexWrap: 'wrap',
      }}
    >
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          style={{
            padding: '4px 12px',
            borderRadius: '6px',
            border: '1px solid var(--critical)',
            background: 'var(--surface)',
            color: 'var(--critical)',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: 600,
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
        padding: '16px',
        border: '1px dashed var(--line)',
        color: 'var(--muted)',
        fontSize: '13px',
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
        background: 'var(--paper)',
        border: '1px solid var(--line)',
        borderRadius: '2px',
      }}
    />
  );
}

export const primaryBtnStyle: React.CSSProperties = {
  padding: '6px 14px',
  borderRadius: '6px',
  border: '1px solid var(--water)',
  background: 'var(--water)',
  color: '#FFFFFF',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
  minHeight: '36px',
};

export const secondaryBtnStyle: React.CSSProperties = {
  padding: '6px 12px',
  borderRadius: '6px',
  border: '1px solid var(--line)',
  background: 'var(--surface)',
  color: 'var(--ink)',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
  minHeight: '36px',
};
