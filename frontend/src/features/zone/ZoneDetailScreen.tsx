import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { IconArrowLeft } from '../../design/Icons';
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  Panel,
  StatusBadge,
  primaryBtnStyle,
  secondaryBtnStyle,
} from '../../design/Primitives';
import {
  dispatchAlert,
  fetchAlerts,
  fetchForecast,
  fetchNightFlow,
  fetchZoneReadings,
} from '../../lib/api';
import type { OverviewZone } from '../../lib/types';

export function ZoneDetailScreen({
  zoneId,
  zoneMeta,
  onBack,
}: {
  zoneId: string;
  zoneMeta?: OverviewZone;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const [showTable, setShowTable] = useState(false);
  const [dispatchMsg, setDispatchMsg] = useState<string | null>(null);

  const readingsQ = useQuery({
    queryKey: ['zone-readings', zoneId],
    queryFn: () => fetchZoneReadings(zoneId),
  });
  const forecastQ = useQuery({
    queryKey: ['zone-forecast', zoneId],
    queryFn: () => fetchForecast(zoneId),
  });
  const nightQ = useQuery({
    queryKey: ['zone-night-flow', zoneId],
    queryFn: () => fetchNightFlow(zoneId),
  });
  const alertsQ = useQuery({
    queryKey: ['alerts'],
    queryFn: () => fetchAlerts(),
  });

  const dispatchMut = useMutation({
    mutationFn: (alertId: number) => dispatchAlert(alertId, 'Field Crew A'),
    onSuccess: (res) => {
      setDispatchMsg(`Technician dispatched (task #${res.task_id}). View it in Field crew.`);
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  if (readingsQ.isLoading || forecastQ.isLoading || nightQ.isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <LoadingBlock height={72} />
        <LoadingBlock height={280} />
        <LoadingBlock height={260} />
      </div>
    );
  }

  if (readingsQ.isError || forecastQ.isError || nightQ.isError) {
    return (
      <ErrorBanner
        message="Failed to load zone detail data."
        onRetry={() => {
          readingsQ.refetch();
          forecastQ.refetch();
          nightQ.refetch();
        }}
      />
    );
  }

  // Group hourly readings into last 7 daily totals (ML/day)
  const dailyMap = new Map<string, number[]>();
  for (const r of readingsQ.data?.readings ?? []) {
    if (r.flow_m3h != null && r.flow_m3h >= 0) {
      const day = r.ts.slice(0, 10);
      const arr = dailyMap.get(day) ?? [];
      arr.push(r.flow_m3h);
      dailyMap.set(day, arr);
    }
  }
  const actualDaily = Array.from(dailyMap.entries())
    .slice(-7)
    .map(([day, vals]) => ({
      date: day.slice(5),
      actual_ml: Number(((vals.reduce((a, b) => a + b, 0) / vals.length) * 24 / 1000).toFixed(2)),
      p10_ml: null as number | null,
      p50_ml: null as number | null,
      p90_ml: null as number | null,
    }));

  const forecastDaily = (forecastQ.data?.points ?? []).slice(0, 7).map((p) => ({
    date: p.target_date.slice(5),
    actual_ml: null as number | null,
    p10_ml: Number(p.p10_ml.toFixed(2)),
    p50_ml: Number(p.p50_ml.toFixed(2)),
    p90_ml: Number(p.p90_ml.toFixed(2)),
  }));

  const combinedSeries = [...actualDaily, ...forecastDaily];
  const zoneAlerts = (alertsQ.data?.alerts ?? []).filter((a) => a.zone_id === zoneId && a.status !== 'resolved');
  const nights = nightQ.data?.nights ?? [];
  const latestThreshold = nights.length ? nights[nights.length - 1].threshold_m3h : undefined;
  const triggeredCount = nights.filter((n) => n.triggered).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Zone Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          padding: '14px 18px',
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-panel)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button type="button" onClick={onBack} style={secondaryBtnStyle}>
            <IconArrowLeft />
            Overview
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 700 }}>
                {zoneId} · {zoneMeta?.name ?? zoneId}
              </h2>
              {zoneMeta && <StatusBadge severity={zoneMeta.status} />}
            </div>
            {zoneMeta && (
              <div className="tabular-nums" style={{ color: 'var(--muted)', fontSize: '12.5px', marginTop: '2px' }}>
                {zoneMeta.type} · {zoneMeta.population.toLocaleString()} people · Priority {zoneMeta.priority} · Source {zoneMeta.source_id} · Pipe: {zoneMeta.pipe_condition}
              </div>
            )}
          </div>
        </div>
        {forecastQ.data && (
          <div style={{ textAlign: 'right' }}>
            <div className="micro-label">30d backtest MAPE</div>
            <div className="tabular-nums" style={{ fontSize: '18px', fontWeight: 700, color: 'var(--water)' }}>
              {forecastQ.data.active_mape_pct}%
            </div>
          </div>
        )}
      </div>

      {/* 7d actual + 7d forecast */}
      <Panel
        title="Demand: 7-day actual & 7-day forecast (ML/day)"
        subtitle={forecastQ.data?.explanation}
        action={
          <button type="button" onClick={() => setShowTable((v) => !v)} style={secondaryBtnStyle}>
            {showTable ? 'Show chart' : 'Show table'}
          </button>
        }
      >
        {showTable ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)', textAlign: 'left', background: 'var(--paper)' }}>
                  <th className="micro-label" style={{ padding: '8px 12px' }}>Date</th>
                  <th className="micro-label" style={{ padding: '8px 12px' }}>Actual (ML)</th>
                  <th className="micro-label" style={{ padding: '8px 12px' }}>Forecast p50 (p10–p90)</th>
                </tr>
              </thead>
              <tbody>
                {combinedSeries.map((row) => (
                  <tr key={row.date} className="neer-table-row" style={{ borderBottom: '1px solid var(--line)' }}>
                    <td className="tabular-nums" style={{ padding: '8px 12px', fontWeight: 600 }}>{row.date}</td>
                    <td className="tabular-nums" style={{ padding: '8px 12px' }}>{row.actual_ml ?? '—'}</td>
                    <td className="tabular-nums" style={{ padding: '8px 12px' }}>
                      {row.p50_ml != null ? `${row.p50_ml} (${row.p10_ml}–${row.p90_ml})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ width: '100%', height: 256 }}>
            <ResponsiveContainer>
              <ComposedChart data={combinedSeries} margin={{ top: 10, right: 18, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={{ stroke: 'var(--line)' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--line)',
                    borderRadius: '4px',
                    fontSize: '12px',
                    color: 'var(--ink)',
                  }}
                />
                <Area type="monotone" dataKey="p90_ml" stroke="none" fill="var(--water)" fillOpacity={0.14} name="Forecast p90 (ML)" />
                <Line type="monotone" dataKey="actual_ml" stroke="var(--ink)" strokeWidth={2.2} dot={{ r: 3, fill: 'var(--ink)' }} name="Actual (ML)" />
                <Line type="monotone" dataKey="p50_ml" stroke="var(--water)" strokeWidth={2.2} strokeDasharray="5 3" dot={{ r: 2.5, fill: 'var(--water)' }} name="Forecast p50 (ML)" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      {/* 28 nights MNF chart */}
      <Panel
        title="Minimum night flow (01:00–05:00, last 28 nights)"
        subtitle={`Rule: 3 consecutive nights above median + 3 × MAD (5% floor). ${triggeredCount} night(s) above threshold.`}
      >
        <div style={{ width: '100%', height: 236 }}>
          <ResponsiveContainer>
            <ComposedChart
              data={nights.map((n) => ({ ...n, shortDate: n.date.slice(5) }))}
              margin={{ top: 16, right: 18, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="shortDate" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={{ stroke: 'var(--line)' }} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--line)',
                  borderRadius: '4px',
                  fontSize: '12px',
                  color: 'var(--ink)',
                }}
              />
              {latestThreshold != null && (
                <ReferenceLine
                  y={latestThreshold}
                  stroke="var(--critical)"
                  strokeDasharray="4 3"
                  label={{
                    value: `Threshold (${latestThreshold} m³/h)`,
                    position: 'insideTopRight',
                    fill: 'var(--critical)',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              )}
              <Bar dataKey="mnf_m3h" radius={[2, 2, 0, 0]} name="MNF (m³/h)">
                {nights.map((entry, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={entry.triggered ? 'var(--critical)' : 'var(--water)'}
                    fillOpacity={entry.triggered ? 0.8 : 0.55}
                  />
                ))}
              </Bar>
              <Line type="monotone" dataKey="baseline_m3h" stroke="var(--ink-secondary)" dot={false} strokeWidth={1.6} name="Baseline (m³/h)" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Open alerts for this zone */}
      <Panel title="Open alerts" subtitle={`${zoneAlerts.length} active alert(s) for ${zoneId}`}>
        {dispatchMsg && (
          <div
            role="status"
            style={{
              margin: '0 0 12px',
              padding: '10px 12px',
              background: 'var(--ok-soft)',
              border: '1px solid var(--ok-border)',
              borderRadius: 'var(--radius-panel)',
              color: 'var(--ok)',
              fontWeight: 600,
              fontSize: '13px',
            }}
          >
            {dispatchMsg}
          </div>
        )}
        {zoneAlerts.length === 0 ? (
          <EmptyState text="No open alerts. Night flow is normal in this zone." />
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {zoneAlerts.map((a) => (
              <li
                key={a.id}
                style={{
                  padding: '12px 14px',
                  border: '1px solid var(--line)',
                  borderLeft: `3px solid ${a.severity === 'critical' ? 'var(--critical)' : 'var(--watch)'}`,
                  borderRadius: 'var(--radius-panel)',
                  background: 'var(--paper)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <StatusBadge severity={a.severity} label={a.kind.toUpperCase()} />
                    <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      Opened {a.opened_at.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  {a.evidence.estimated_loss_ml_per_day != null && (
                    <div style={{ fontSize: '13px', marginTop: '6px', color: 'var(--ink-secondary)' }}>
                      Estimated loss: <strong>{String(a.evidence.estimated_loss_ml_per_day)} ML/day</strong>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={a.status === 'dispatched' || dispatchMut.isPending}
                  onClick={() => dispatchMut.mutate(a.id)}
                  style={a.status === 'dispatched' ? secondaryBtnStyle : primaryBtnStyle}
                >
                  {a.status === 'dispatched' ? 'Technician dispatched' : 'Send technician'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
