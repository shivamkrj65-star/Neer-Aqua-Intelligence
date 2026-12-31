import { useState } from 'react';
import { IconThermal } from '../../design/Icons';
import { InteractiveChart } from '../../design/InteractiveChart';
import {
  EmptyState,
  ErrorBanner,
  KpiTile,
  LoadingBlock,
  Panel,
  StatusBadge,
  primaryBtnStyle,
  secondaryBtnStyle,
} from '../../design/Primitives';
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
  const [irMode, setIrMode] = useState(false);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <LoadingBlock height={68} />
        <div className="neer-kpi-grid">
          <LoadingBlock height={92} />
          <LoadingBlock height={92} />
          <LoadingBlock height={92} />
          <LoadingBlock height={92} />
        </div>
        <div className="neer-overview-grid">
          <LoadingBlock height={330} />
          <LoadingBlock height={330} />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorBanner message={errorMessage ?? 'Could not load overview.'} onRetry={onRetry} />;
  }

  const totalUsable = data.sources.reduce((sum, s) => sum + s.usable_ml, 0);
  const totalCap = data.sources.reduce((sum, s) => sum + s.capacity_ml, 0);
  const minCover = data.sources.length ? Math.min(...data.sources.map((s) => s.days_of_cover)) : 0;
  const totalFlow = data.zones.reduce((sum, z) => sum + (z.now_m3h ?? 0), 0);
  const r1 = data.sources.find((s) => s.source_id === 'R1');
  const r2 = data.sources.find((s) => s.source_id === 'R2');

  const projectionData = (r1?.days ?? []).map((day, i) => ({
    date: day.date.slice(5),
    r1_p50: Number(day.p50_usable_ml.toFixed(1)),
    r2_p50: r2?.days[i] ? Number(r2.days[i].p50_usable_ml.toFixed(1)) : null,
    total_p50: Number((day.p50_usable_ml + (r2?.days[i]?.p50_usable_ml ?? 0)).toFixed(1)),
  }));

  const zoneFlowCompare = data.zones.map((z) => ({
    zone: z.id,
    live_m3h: z.now_m3h != null ? Number(z.now_m3h.toFixed(1)) : 0,
    expected_m3h: Number(z.expected_m3h.toFixed(1)),
  }));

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
      {/* Worst issue alert banner */}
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
          border: `1px solid ${accent}`,
          borderLeft: `4px solid ${accent}`,
          borderRadius: 'var(--radius-panel)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <StatusBadge severity={data.headline_severity} />
          <span style={{ fontSize: '15.5px', fontWeight: 700, color: 'var(--ink)' }}>{data.headline}</span>
        </div>
        <button type="button" onClick={onOpenPlan} style={primaryBtnStyle}>
          Review plan
        </button>
      </div>

      {/* Operational KPI Ribbon */}
      <div className="neer-kpi-grid">
        <KpiTile
          label="Usable storage"
          value={totalUsable.toFixed(0)}
          unit="ML"
          sub={`of ${totalCap.toFixed(0)} ML combined capacity`}
          accent="var(--aqua)"
        />
        <KpiTile
          label="Lowest reservoir cover"
          value={minCover.toFixed(1)}
          unit="days"
          sub="Ignores future inflow"
          accent="var(--violet)"
        />
        <KpiTile
          label="Live city flow"
          value={totalFlow.toFixed(0)}
          unit="m³/h"
          sub="Sum of active inlet meters"
          accent="var(--ice)"
        />
        <KpiTile
          label="Open alerts"
          value={String(data.needs_action.length)}
          sub={data.needs_action.length > 0 ? 'Action required in network' : 'All zones nominal'}
          accent={data.needs_action.length > 0 ? 'var(--critical)' : 'var(--ok)'}
        />
      </div>

      {/* Upper stage: Staff gauges & Hydraulic schematic with IR toggle */}
      <div className="neer-overview-grid">
        <Panel title="Reservoir staff gauges" subtitle="Ruled level, dead storage & d14 uncertainty">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(225px, 1fr))', gap: '12px' }}>
            {data.sources.map((src) => (
              <StaffGauge key={src.source_id} source={src} />
            ))}
          </div>
          <p style={{ fontSize: '11.5px', color: 'var(--muted)', margin: '10px 0 0' }}>
            *Days of cover ignores future inflow. Dashed red line marks the 3-day shortage threshold.
          </p>
        </Panel>

        <Panel
          title="Hydraulic schematic"
          subtitle="Interactive network topology — click or press Enter on any zone"
          action={
            <button
              type="button"
              onClick={() => setIrMode((v) => !v)}
              aria-pressed={irMode}
              style={{
                ...secondaryBtnStyle,
                minHeight: '30px',
                padding: '4px 10px',
                fontSize: '12px',
                borderColor: irMode ? '#F97316' : 'var(--line-strong)',
                background: irMode ? 'rgba(249, 115, 22, 0.16)' : 'var(--surface-elevated)',
                color: irMode ? '#FB923C' : 'var(--ink)',
              }}
            >
              <IconThermal />
              {irMode ? 'IR risk view: ON' : 'IR risk view'}
            </button>
          }
        >
          <NetworkSchematic sources={data.sources} zones={data.zones} irMode={irMode} onSelectZone={onSelectZone} />
        </Panel>
      </div>

      {/* Lower analytical stage: Interactive Storage Projection + Needs Action */}
      <div className="neer-overview-lower">
        <InteractiveChart
          title="14-day usable storage projection"
          description="Median (p50) usable storage from 500 Monte Carlo runs per reservoir. Hover to isolate series; click Expand to zoom."
          data={projectionData}
          xKey="date"
          yUnit="ML"
          height={235}
          series={[
            { key: 'r1_p50', label: 'R1 North Reservoir (p50)', color: '#36C8F2', type: 'area' },
            { key: 'r2_p50', label: 'R2 East Tank Farm (p50)', color: '#7455F7', type: 'area' },
            { key: 'total_p50', label: 'Combined Usable (p50)', color: '#8BDCFB', type: 'line', dashed: true },
          ]}
        />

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
                      padding: '11px 13px',
                      border: '1px solid var(--line)',
                      borderLeft: `3px solid ${item.severity === 'critical' ? 'var(--critical)' : 'var(--watch)'}`,
                      borderRadius: 'var(--radius-inner)',
                      background: 'var(--paper-subtle)',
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
                          color: 'var(--aqua)',
                          fontSize: '13px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {item.kind.toUpperCase()} · {item.zone_id}
                      </button>
                      <StatusBadge severity={item.severity} label={item.status} />
                    </div>
                    <div className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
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

      {/* Live vs Expected flow comparison chart */}
      <InteractiveChart
        title="Live vs expected flow by zone"
        description="Current meter reading against baseline expected flow (m³/h). Hover legend pills to highlight one series."
        data={zoneFlowCompare}
        xKey="zone"
        yUnit="m³/h"
        height={220}
        series={[
          { key: 'live_m3h', label: 'Live flow (m³/h)', color: '#36C8F2', type: 'bar' },
          { key: 'expected_m3h', label: 'Expected flow (m³/h)', color: '#7455F7', type: 'bar' },
        ]}
      />

      {/* Zone status table */}
      <Panel title="Zone status" subtitle="Sorted by severity, then priority" padding="0">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line)', background: 'var(--paper-subtle)', textAlign: 'left' }}>
                <th className="micro-label" style={{ padding: '11px 16px' }}>Zone</th>
                <th className="micro-label" style={{ padding: '11px 12px' }}>Source</th>
                <th className="micro-label" style={{ padding: '11px 12px', textAlign: 'right' }}>Now (m³/h)</th>
                <th className="micro-label" style={{ padding: '11px 12px', textAlign: 'right' }}>Expected</th>
                <th className="micro-label" style={{ padding: '11px 12px', minWidth: '150px' }}>Deviation</th>
                <th className="micro-label" style={{ padding: '11px 12px' }}>Priority</th>
                <th className="micro-label" style={{ padding: '11px 16px' }}>Status</th>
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
                      : 'var(--aqua)';
                return (
                  <tr key={z.id} className="neer-table-row" style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: '11px 16px' }}>
                      <button
                        type="button"
                        onClick={() => onSelectZone(z.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          color: 'var(--aqua)',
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
                        <span className="tabular-nums" style={{ width: '52px', fontSize: '12px', fontWeight: 600, color: diff > 25 ? barColor : 'var(--ink-secondary)' }}>
                          {z.diff_pct != null ? `${z.diff_pct > 0 ? '+' : ''}${z.diff_pct.toFixed(1)}%` : '—'}
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums" style={{ padding: '11px 12px' }}>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '6px',
                          background: z.priority === 1 ? 'var(--violet-soft)' : 'var(--paper-subtle)',
                          border: `1px solid ${z.priority === 1 ? 'var(--violet-border)' : 'var(--line)'}`,
                          fontSize: '11.5px',
                          fontWeight: 700,
                          color: z.priority === 1 ? 'var(--violet)' : 'var(--ink-secondary)',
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
