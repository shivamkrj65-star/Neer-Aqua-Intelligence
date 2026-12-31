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
        <LoadingBlock height={68} />
        <div className="neer-overview-grid">
          <LoadingBlock height={320} />
          <LoadingBlock height={320} />
          <LoadingBlock height={320} />
        </div>
        <LoadingBlock height={240} />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorBanner message={errorMessage ?? 'Could not load overview.'} onRetry={onRetry} />;
  }

  const accent =
    data.headline_severity === 'critical'
      ? 'var(--critical)'
      : data.headline_severity === 'watch'
        ? 'var(--watch)'
        : 'var(--ok)';
  const accentSoft =
    data.headline_severity === 'critical'
      ? 'var(--critical-soft)'
      : data.headline_severity === 'watch'
        ? 'var(--watch-soft)'
        : 'var(--ok-soft)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Worst problem first headline bar */}
      <div
        role="status"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
          padding: '14px 18px',
          background: accentSoft,
          border: '1px solid var(--line)',
          borderLeft: `4px solid ${accent}`,
          borderRadius: 'var(--radius-panel)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', minWidth: 0 }}>
          <StatusBadge severity={data.headline_severity} />
          <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)' }}>{data.headline}</span>
        </div>
        <button type="button" onClick={onOpenPlan} style={primaryBtnStyle}>
          Review plan
        </button>
      </div>

      {/* Main asymmetric control room stage */}
      <div className="neer-overview-grid">
        <Panel title="Reservoir staff gauges" subtitle="Ruled level, dead storage & d14 range">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
            {data.sources.map((src) => (
              <StaffGauge key={src.source_id} source={src} />
            ))}
          </div>
          <p style={{ fontSize: '11.5px', color: 'var(--muted)', margin: '10px 0 0' }}>
            *Days of cover ignores future inflow. Dashed red line = 3-day shortage threshold.
          </p>
        </Panel>

        <Panel title="Hydraulic schematic" subtitle="Click or press Enter on any zone to inspect">
          <NetworkSchematic sources={data.sources} zones={data.zones} onSelectZone={onSelectZone} />
        </Panel>

        <Panel title="Needs action" subtitle={`${data.needs_action.length} active alert(s)`}>
          {data.needs_action.length === 0 ? (
            <EmptyState text="No open alerts. Night flow is normal in all zones." />
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {data.needs_action.map((item) => {
                const loss = item.evidence.estimated_loss_ml_per_day;
                return (
                  <li
                    key={item.id}
                    style={{
                      padding: '10px 12px',
                      border: '1px solid var(--line)',
                      borderLeft: `3px solid ${item.severity === 'critical' ? 'var(--critical)' : 'var(--watch)'}`,
                      borderRadius: 'var(--radius-panel)',
                      background: 'var(--paper)',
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
                          fontSize: '13px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        {item.kind.toUpperCase()} · {item.zone_id}
                      </button>
                      <StatusBadge severity={item.severity} label={item.status} />
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      {item.opened_at.slice(0, 16).replace('T', ' ')}
                      {loss != null ? ` · ~${String(loss)} ML/d est. loss` : ''}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      {/* Zone status table with inline ratio bars */}
      <Panel title="Zone status" subtitle="Sorted by severity, then priority" padding="0">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line)', background: 'var(--paper)', textAlign: 'left' }}>
                <th className="micro-label" style={{ padding: '10px 16px' }}>Zone</th>
                <th className="micro-label" style={{ padding: '10px 12px' }}>Source</th>
                <th className="micro-label" style={{ padding: '10px 12px', textAlign: 'right' }}>Now (m³/h)</th>
                <th className="micro-label" style={{ padding: '10px 12px', textAlign: 'right' }}>Expected</th>
                <th className="micro-label" style={{ padding: '10px 12px', minWidth: '140px' }}>Deviation</th>
                <th className="micro-label" style={{ padding: '10px 12px' }}>Priority</th>
                <th className="micro-label" style={{ padding: '10px 16px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.zones.map((z) => {
                const diff = z.diff_pct ?? 0;
                const barWidth = Math.min(100, Math.abs(diff));
                const barColor =
                  z.status === 'critical'
                    ? 'var(--critical)'
                    : diff > 25
                      ? 'var(--watch)'
                      : 'var(--water)';
                return (
                  <tr
                    key={z.id}
                    className="neer-table-row"
                    style={{ borderBottom: '1px solid var(--line)' }}
                  >
                    <td style={{ padding: '11px 16px' }}>
                      <button
                        type="button"
                        onClick={() => onSelectZone(z.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          color: 'var(--water)',
                          fontWeight: 700,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        {z.id} · {z.name}
                      </button>
                      <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                        {z.type} · {z.population.toLocaleString()} people
                      </div>
                    </td>
                    <td style={{ padding: '11px 12px', fontWeight: 600 }}>{z.source_id}</td>
                    <td className="tabular-nums" style={{ padding: '11px 12px', textAlign: 'right', fontWeight: 700 }}>
                      {z.now_m3h != null ? z.now_m3h.toFixed(1) : 'Missing'}
                    </td>
                    <td className="tabular-nums" style={{ padding: '11px 12px', textAlign: 'right', color: 'var(--muted)' }}>
                      {z.expected_m3h.toFixed(1)}
                    </td>
                    <td style={{ padding: '11px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ flex: 1, height: '6px', background: 'var(--paper-subtle)', borderRadius: '999px', overflow: 'hidden', minWidth: '52px' }}>
                          <div style={{ height: '100%', width: `${barWidth}%`, background: barColor, borderRadius: '999px' }} />
                        </div>
                        <span className="tabular-nums" style={{ width: '50px', fontSize: '12px', fontWeight: 600, color: diff > 25 ? barColor : 'var(--ink-secondary)' }}>
                          {z.diff_pct != null ? `${z.diff_pct > 0 ? '+' : ''}${z.diff_pct.toFixed(1)}%` : '—'}
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums" style={{ padding: '11px 12px' }}>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '4px',
                          background: z.priority === 1 ? 'var(--water-soft)' : 'var(--paper)',
                          border: '1px solid var(--line)',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          color: z.priority === 1 ? 'var(--water)' : 'var(--ink-secondary)',
                        }}
                      >
                        P{z.priority}
                      </span>
                    </td>
                    <td style={{ padding: '11px 16px' }}>
                      <StatusBadge severity={z.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
