import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconArrowLeft } from '../../design/Icons';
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
      setDispatchMsg(`Technician dispatched (task #${res.task_id}). Track it in Field crew.`);
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  if (readingsQ.isLoading || forecastQ.isLoading || nightQ.isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <LoadingBlock height={76} />
        <LoadingBlock height={280} />
        <LoadingBlock height={260} />
      </div>
    );
  }

  if (readingsQ.isError || forecastQ.isError || nightQ.isError) {
    return (
      <ErrorBanner
        message="Failed to load zone intelligence data."
        onRetry={() => {
          readingsQ.refetch();
          forecastQ.refetch();
          nightQ.refetch();
        }}
      />
    );
  }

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

  const forecastDaily = (forecastQ.data?.points ?? []).slice(0, 14).map((p) => ({
    date: p.target_date.slice(5),
    actual_ml: null as number | null,
    p10_ml: Number(p.p10_ml.toFixed(2)),
    p50_ml: Number(p.p50_ml.toFixed(2)),
    p90_ml: Number(p.p90_ml.toFixed(2)),
  }));

  const combinedSeries = [...actualDaily, ...forecastDaily];

  // Hourly pressure & flow sample (last 48 hours from real readings)
  const recentHourly = (readingsQ.data?.readings ?? []).slice(-48).map((r) => ({
    ts: r.ts.slice(5, 16).replace('T', ' '),
    flow_m3h: r.flow_m3h != null ? Number(r.flow_m3h.toFixed(1)) : null,
    pressure_bar: r.pressure_bar != null ? Number(r.pressure_bar.toFixed(2)) : null,
  }));

  const zoneAlerts = (alertsQ.data?.alerts ?? []).filter((a) => a.zone_id === zoneId && a.status !== 'resolved');
  const nights = nightQ.data?.nights ?? [];
  const latestThreshold = nights.length ? nights[nights.length - 1].threshold_m3h : undefined;
  const triggeredCount = nights.filter((n) => n.triggered).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        className="neer-panel"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          padding: '16px 20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <button type="button" onClick={onBack} style={secondaryBtnStyle}>
            <IconArrowLeft />
            Overview
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '21px', fontWeight: 700 }}>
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
      </div>

      <div className="neer-kpi-grid">
        <KpiTile
          label="Live flow"
          value={zoneMeta?.now_m3h != null ? zoneMeta.now_m3h.toFixed(1) : '—'}
          unit="m³/h"
          sub={`Expected ${zoneMeta?.expected_m3h.toFixed(1) ?? '—'} m³/h`}
          accent="var(--aqua)"
        />
        <KpiTile
          label="30d backtest MAPE"
          value={forecastQ.data ? `${forecastQ.data.active_mape_pct}` : '—'}
          unit="%"
          sub={forecastQ.data?.method ?? ''}
          accent="var(--violet)"
        />
        <KpiTile
          label="Triggered nights"
          value={String(triggeredCount)}
          unit="/ 28"
          sub="Above MNF + 3×MAD threshold"
          accent={triggeredCount >= 3 ? 'var(--critical)' : 'var(--ok)'}
        />
        <KpiTile
          label="Open alerts"
          value={String(zoneAlerts.length)}
          sub={zoneAlerts.length > 0 ? 'Dispatch ready below' : 'Zone clear'}
          accent={zoneAlerts.length > 0 ? 'var(--watch)' : 'var(--ok)'}
        />
      </div>

      <InteractiveChart
        title="Demand: 7-day actual & 14-day forecast (ML/day)"
        description={forecastQ.data?.explanation}
        data={combinedSeries}
        xKey="date"
        yUnit="ML"
        height={260}
        series={[
          { key: 'p90_ml', label: 'Forecast p90 (ML)', color: '#7455F7', type: 'area' },
          { key: 'p50_ml', label: 'Forecast p50 (ML)', color: '#36C8F2', type: 'line', dashed: true },
          { key: 'p10_ml', label: 'Forecast p10 (ML)', color: '#8BDCFB', type: 'line', dashed: true },
          { key: 'actual_ml', label: 'Actual demand (ML)', color: '#34D399', type: 'line' },
        ]}
      />

      <InteractiveChart
        title="Minimum night flow (01:00–05:00, last 28 nights)"
        description="Suspected leak rule: 3 consecutive nights above baseline median + 3 × MAD (5% floor). Red bars exceed threshold."
        data={nights.map((n) => ({
          date: n.date.slice(5),
          mnf_m3h: n.mnf_m3h,
          baseline_m3h: n.baseline_m3h,
          triggered: n.triggered,
        }))}
        xKey="date"
        yUnit="m³/h"
        height={240}
        referenceLine={
          latestThreshold != null
            ? { y: latestThreshold, label: `Threshold (${latestThreshold} m³/h)`, color: 'var(--critical)' }
            : undefined
        }
        series={[
          {
            key: 'mnf_m3h',
            label: 'MNF (m³/h)',
            color: '#36C8F2',
            type: 'bar',
            highlightKey: 'triggered',
            highlightColor: '#FF6B6B',
          },
          { key: 'baseline_m3h', label: '28-night baseline (m³/h)', color: '#7455F7', type: 'line' },
        ]}
      />

      <InteractiveChart
        title="Recent hourly meter telemetry (last 48 hours)"
        description="Real recorded flow readings from SQLite. Expand to zoom and pan individual hours."
        data={recentHourly}
        xKey="ts"
        yUnit="m³/h"
        height={210}
        series={[
          { key: 'flow_m3h', label: 'Flow (m³/h)', color: '#36C8F2', type: 'area' },
        ]}
      />

      <Panel title="Open alerts" subtitle={`${zoneAlerts.length} active alert(s) for ${zoneId}`}>
        {dispatchMsg && (
          <div
            role="status"
            style={{
              margin: '0 0 12px',
              padding: '10px 14px',
              background: 'var(--ok-soft)',
              border: '1px solid var(--ok-border)',
              borderRadius: 'var(--radius-inner)',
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
                  borderRadius: 'var(--radius-inner)',
                  background: 'var(--paper-subtle)',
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
