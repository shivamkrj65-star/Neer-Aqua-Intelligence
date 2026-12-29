import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from '../lib/api';

type Theme = 'light' | 'dark';

export function App() {
  const [theme, setTheme] = useState<Theme>('light');
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const statusText = health.isLoading
    ? 'Checking API'
    : health.isError
      ? 'API unreachable'
      : 'API connected';

  const statusColor = health.isLoading
    ? 'var(--muted)'
    : health.isError
      ? 'var(--critical)'
      : 'var(--ok)';

  const statusBg = health.isLoading
    ? 'var(--paper)'
    : health.isError
      ? 'var(--critical-soft)'
      : 'var(--ok-soft)';

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper)', color: 'var(--ink)' }}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header
        style={{
          background: 'var(--surface)',
          borderBottom: '1px solid var(--line)',
          padding: '12px 24px',
        }}
      >
        <div
          style={{
            maxWidth: '1366px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
            <h1 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--ink)' }}>Neer</h1>
            <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
              Smart water management system
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span
              style={{
                fontSize: '13px',
                padding: '2px 8px',
                borderRadius: '2px',
                border: '1px solid var(--line)',
                background: 'var(--watch-soft)',
                color: 'var(--watch)',
                fontWeight: 600,
              }}
            >
              Simulated data
            </span>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              style={{
                fontSize: '13px',
                padding: '4px 12px',
                borderRadius: '6px',
                border: '1px solid var(--line)',
                background: 'var(--surface)',
                color: 'var(--ink)',
                cursor: 'pointer',
              }}
            >
              {theme === 'light' ? 'Dark theme' : 'Light theme'}
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        style={{ maxWidth: '1366px', margin: '0 auto', padding: '24px' }}
      >
        <section
          aria-labelledby="system-status-heading"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: '2px',
            padding: '24px',
            maxWidth: '720px',
          }}
        >
          <h2 id="system-status-heading" style={{ fontSize: '28px', fontWeight: 600 }}>
            Phase 0 foundation ready
          </h2>
          <p style={{ color: 'var(--muted)', marginTop: '8px', marginBottom: '24px' }}>
            Neer tells a city water operator which zone will run short, why, and how to share
            available water today.
          </p>

          <div
            role="status"
            aria-live="polite"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              flexWrap: 'wrap',
              padding: '12px 16px',
              border: '1px solid var(--line)',
              borderRadius: '2px',
              background: statusBg,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                aria-hidden="true"
                style={{
                  display: 'inline-block',
                  width: '10px',
                  height: '10px',
                  borderRadius: health.isError ? '0px' : '999px',
                  background: statusColor,
                }}
              />
              <strong style={{ color: statusColor }}>{statusText}</strong>
            </div>

            {health.isError ? (
              <button
                type="button"
                onClick={() => health.refetch()}
                style={{
                  fontSize: '13px',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--critical)',
                  background: 'var(--surface)',
                  color: 'var(--critical)',
                  cursor: 'pointer',
                }}
              >
                Try again
              </button>
            ) : health.data ? (
              <span className="tabular-nums" style={{ fontSize: '13px', color: 'var(--muted)' }}>
                {health.data.service} v{health.data.version} · Phase {health.data.phase}
              </span>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
