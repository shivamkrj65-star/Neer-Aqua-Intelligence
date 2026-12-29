import { EmptyState, ErrorBanner, LoadingBlock, Panel, StatusBadge, primaryBtnStyle } from '../../design/Primitives';
import type { OverviewResponse } from '../../lib/types';
import { NetworkSchematic } from './NetworkSchematic';
import { StaffGauge } from './StaffGauge';

export function OverviewScreen({
  data,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  onSelectZone,
  onOpenPlan,
}: {
  data?: OverviewResponse;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  onSelectZone: (zoneId: string) => void;
  onOpenPlan: () => void;
}) {
  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <LoadingBlock height={64} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
          <LoadingBlock height={280} />
          <LoadingBlock height={280} />
        </div>
        <LoadingBlock height={220} />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorBanner message={errorMessage ?? 'Could not load overview.'} onRetry={onRetry} />;
  }

  const headlineBorder =
    data.headline_severity === 'critical'
      ? 'var(--critical)'
      : data.headline_severity === 'watch'
        ? 'var(--watch)'
        : 'var(--ok)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Worst problem first banner */}
      <div
        role="status"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
          padding: '14px 16px',
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderLeft: `4px solid ${headlineBorder}`,
          borderRadius: '2px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <StatusBadge severity={data.headline_severity} />
          <span style={{ fontSize: '17px', fontWeight: 600 }}>{data.headline}</span>
        </div>
        <button type="button" onClick={onOpenPlan} style={primaryBtnStyle}>
          Review plan
        </button>
      </div>

      {/* Main 3-column desktop grid: Staff gauges | SVG Network | Needs action */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '16px',
          alignItems: 'stretch',
        }}
      >
        <Panel title="Reservoir staff gauges">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
            {data.sources.map((src) => (
              <StaffGauge key={src.source_id} source={src} />
            ))}
          </div>
          <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '8px 0 0' }}>
            *Days of cover ignores future inflow.
          </p>
        </Panel>

        <Panel title="Network schematic (click a zone)">
          <NetworkSchematic sources={data.sources} zones={data.zones} onSelectZone={onSelectZone} />
        </Panel>

        <Panel title="Needs action">
          {data.needs_action.length === 0 ? (
            <EmptyState text="No open alerts. Night flow is normal in all zones." />
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {data.needs_action.map((item) => (
                <li
                  key={item.id}
                  style={{
                    padding: '10px',
                    border: '1px solid var(--line)',
                    borderRadius: '2px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => onSelectZone(item.zone_id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: 'var(--water)',
                        fontWeight: 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      {item.kind.toUpperCase()} · {item.zone_id}
                    </button>
                    <StatusBadge severity={item.severity} label={item.status} />
                  </div>
                  <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
                    Opened {item.opened_at.slice(0, 16).replace('T', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Zone table sorted by severity */}
      <Panel title="Zone status (sorted by severity)">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line)', textAlign: 'left', color: 'var(--muted)' }}>
                <th style={{ padding: '8px' }}>Zone</th>
                <th style={{ padding: '8px' }}>Source</th>
                <th style={{ padding: '8px' }}>Now (m³/h)</th>
                <th style={{ padding: '8px' }}>Expected (m³/h)</th>
                <th style={{ padding: '8px' }}>Diff</th>
                <th style={{ padding: '8px' }}>Priority</th>
                <th style={{ padding: '8px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.zones.map((z) => (
                <tr key={z.id} style={{ borderBottom: '1px solid var(--line)' }}>
                  <td style={{ padding: '8px' }}>
                    <button
                      type="button"
                      onClick={() => onSelectZone(z.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: 'var(--water)',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {z.id} · {z.name}
                    </button>
                  </td>
                  <td style={{ padding: '8px' }}>{z.source_id}</td>
                  <td className="tabular-nums" style={{ padding: '8px' }}>
                    {z.now_m3h != null ? z.now_m3h.toFixed(1) : 'Missing'}
                  </td>
                  <td className="tabular-nums" style={{ padding: '8px' }}>
                    {z.expected_m3h.toFixed(1)}
                  </td>
                  <td className="tabular-nums" style={{ padding: '8px' }}>
                    {z.diff_pct != null ? `${z.diff_pct > 0 ? '+' : ''}${z.diff_pct.toFixed(1)}%` : '—'}
                  </td>
                  <td className="tabular-nums" style={{ padding: '8px' }}>
                    P{z.priority}
                  </td>
                  <td style={{ padding: '8px' }}>
                    <StatusBadge severity={z.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
