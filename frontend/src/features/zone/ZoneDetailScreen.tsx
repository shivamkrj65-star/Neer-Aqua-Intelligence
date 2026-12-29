import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Area,
  Bar,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
      setDispatchMsg(`Dispatched technician (task #${res.task_id}).`);
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  if (readingsQ.isLoading || forecastQ.isLoading || nightQ.isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <LoadingBlock height={60} />
        <LoadingBlock height={260} />
        <LoadingBlock height={240} />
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button type="button" onClick={onBack} style={secondaryBtnStyle}>
            Back to overview
          </button>
          <h2 style={{ fontSize: '22px', fontWeight: 700 }}>
            {zoneId} · {zoneMeta?.name ?? zoneId}
          </h2>
          {zoneMeta && <StatusBadge severity={zoneMeta.status} />}
        </div>
        {zoneMeta && (
          <span className="tabular-nums" style={{ color: 'var(--muted)', fontSize: '13px' }}>
            {zoneMeta.population.toLocaleString()} people · Priority {zoneMeta.priority} · Source {zoneMeta.source_id}
          </span>
        )}
      </div>

      {/* 7d actual + 7d forecast */}
      <Panel
        title="Demand: last 7 days actual & next 7 days forecast (ML/day)"
        action={
          <button type="button" onClick={() => setShowTable((v) => !v)} style={secondaryBtnStyle}>
            {showTable ? 'Show chart' : 'Show table'}
          </button>
        }
      >
        <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 12px' }}>
          {forecastQ.data?.explanation} (Active MAPE: {forecastQ.data?.active_mape_pct}%)
        </p>

        {showTable ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)', textAlign: 'left' }}>
                  <th style={{ padding: '6px' }}>Date</th>
                  <th style={{ padding: '6px' }}>Actual (ML)</th>
                  <th style={{ padding: '6px' }}>Forecast p10–p90 (ML)</th>
                </tr>
              </thead>
              <tbody>
                {combinedSeries.map((row) => (
                  <tr key={row.date} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td className="tabular-nums" style={{ padding: '6px' }}>{row.date}</td>
                    <td className="tabular-nums" style={{ padding: '6px' }}>{row.actual_ml ?? '—'}</td>
                    <td className="tabular-nums" style={{ padding: '6px' }}>
                      {row.p50_ml != null ? `${row.p50_ml} (${row.p10_ml}–${row.p90_ml})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <ComposedChart data={combinedSeries} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip />
                <Area type="monotone" dataKey="p90_ml" stroke="none" fill="var(--water)" fillOpacity={0.18} name="Forecast p90 (ML)" />
                <Line type="monotone" dataKey="actual_ml" stroke="var(--ink)" strokeWidth={2} dot={{ r: 3 }} name="Actual (ML)" />
                <Line type="monotone" dataKey="p50_ml" stroke="var(--water)" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 2 }} name="Forecast p50 (ML)" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      {/* 28 nights MNF chart */}
      <Panel title="Minimum night flow (01:00–05:00, last 28 nights)">
        <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 12px' }}>
          Suspected leak rule: 3 consecutive nights above baseline median + 3 × MAD (5% floor).
        </p>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <ComposedChart data={nights.map((n) => ({ ...n, shortDate: n.date.slice(5) }))}>
              <XAxis dataKey="shortDate" tick={{ fontSize: 10, fill: 'var(--muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} />
              <Tooltip />
              {latestThreshold != null && (
                <ReferenceLine
                  y={latestThreshold}
                  stroke="var(--critical)"
                  strokeDasharray="4 3"
                  label={{
                    value: `Threshold (${latestThreshold})`,
                    position: 'insideTopRight',
                    fill: 'var(--critical)',
                    fontSize: 11,
                  }}
                />
              )}
              <Bar dataKey="mnf_m3h" fill="var(--water)" fillOpacity={0.6} name="MNF (m³/h)" />
              <Line type="monotone" dataKey="baseline_m3h" stroke="var(--muted)" dot={false} strokeWidth={1.5} name="Baseline (m³/h)" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Open alerts for this zone */}
      <Panel title="Open alerts">
        {dispatchMsg && (
          <p style={{ margin: '0 0 12px', color: 'var(--ok)', fontWeight: 600 }}>{dispatchMsg}</p>
        )}
        {zoneAlerts.length === 0 ? (
          <EmptyState text="No open alerts. Night flow is normal in this zone." />
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {zoneAlerts.map((a) => (
              <li
                key={a.id}
                style={{
                  padding: '12px',
                  border: '1px solid var(--line)',
                  borderRadius: '2px',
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
                    <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
                      {a.opened_at.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  {a.evidence.estimated_loss_ml_per_day != null && (
                    <div style={{ fontSize: '13px', marginTop: '4px' }}>
                      Estimated loss: {String(a.evidence.estimated_loss_ml_per_day)} ML/day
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
