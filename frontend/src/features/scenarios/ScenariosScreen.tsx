import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { InteractiveChart } from '../../design/InteractiveChart';
import { ErrorBanner, Panel, StatusBadge, primaryBtnStyle, secondaryBtnStyle } from '../../design/Primitives';
import { runScenario } from '../../lib/api';
import type { OverviewResponse } from '../../lib/types';

const SCENARIOS = [
  {
    id: 'heatwave',
    tag: 'DEMAND SHOCK',
    accent: '#F5B841',
    title: 'Heatwave (+5°C)',
    desc: 'Raises demand by 18% and lowers inflow by 15% across reservoirs for 7 days.',
  },
  {
    id: 'failed_monsoon',
    tag: 'SUPPLY SHOCK',
    accent: '#FF6B6B',
    title: 'Failed monsoon',
    desc: 'Reduces reservoir inflow to 30% of normal and lowers North Reservoir level.',
  },
  {
    id: 'burst_z2',
    tag: 'PIPE FAILURE',
    accent: '#7455F7',
    title: 'Burst main in Z2',
    desc: 'Injects a sudden flow spike (2.2× expected) and 38% pressure drop in Old Market.',
  },
  {
    id: 'sensor_fail_z4',
    tag: 'DATA FAULT',
    accent: '#36C8F2',
    title: 'Sensor fails in Z4',
    desc: 'Freezes Hill Extension flow sensor at 112.4 m³/h for 10 hours to trigger quality checks.',
  },
];

export function ScenariosScreen({
  overview,
  onOpenPlan,
}: {
  overview?: OverviewResponse;
  onOpenPlan: () => void;
}) {
  const queryClient = useQueryClient();
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: (name: string) => runScenario(name),
    onSuccess: (res) => {
      setErrorMsg(null);
      setLastSummary(res.summary);
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['zone-readings'] });
      queryClient.invalidateQueries({ queryKey: ['zone-night-flow'] });
      queryClient.invalidateQueries({ queryKey: ['audit'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const r1 = overview?.sources.find((s) => s.source_id === 'R1');
  const r2 = overview?.sources.find((s) => s.source_id === 'R2');
  const probData = (r1?.days ?? []).map((d, i) => ({
    date: d.date.slice(5),
    r1_pct: Number((d.probability * 100).toFixed(1)),
    r2_pct: r2?.days[i] ? Number((r2.days[i].probability * 100).toFixed(1)) : 0,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '21px', fontWeight: 700 }}>Scenario simulator</h2>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Stress-test supply, demand, or infrastructure failures and watch shortage risk shift.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" onClick={onOpenPlan} style={primaryBtnStyle}>
            Review updated plan
          </button>
          <button type="button" onClick={() => mut.mutate('reset')} disabled={mut.isPending} style={secondaryBtnStyle}>
            Reset city
          </button>
        </div>
      </div>

      {errorMsg && <ErrorBanner message={errorMsg} />}
      {lastSummary && (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            border: '1px solid var(--aqua-border)',
            borderLeft: '4px solid var(--aqua)',
            background: 'var(--aqua-soft)',
            borderRadius: 'var(--radius-inner)',
            fontWeight: 600,
            fontSize: '13px',
          }}
        >
          {lastSummary}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
        {SCENARIOS.map((s) => {
          const isActive = overview?.scenario === s.id;
          return (
            <div
              key={s.id}
              className="neer-panel"
              style={{
                padding: '16px 18px',
                borderTop: `3px solid ${s.accent}`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span className="micro-label" style={{ color: s.accent }}>{s.tag}</span>
                  {isActive && <StatusBadge severity="watch" label="Active" />}
                </div>
                <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '6px' }}>{s.title}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-secondary)' }}>{s.desc}</p>
              </div>
              <button
                type="button"
                disabled={mut.isPending}
                onClick={() => mut.mutate(s.id)}
                style={isActive ? secondaryBtnStyle : primaryBtnStyle}
              >
                {mut.isPending ? 'Applying…' : `Run ${s.title}`}
              </button>
            </div>
          );
        })}
      </div>

      {probData.length > 0 && (
        <InteractiveChart
          title="14-day cumulative shortage probability (%)"
          description="Live Monte Carlo output under the current scenario. Hover to compare R1 vs R2."
          data={probData}
          xKey="date"
          yUnit="%"
          height={230}
          referenceLine={{ y: 60, label: 'Critical (60%)', color: 'var(--critical)' }}
          series={[
            { key: 'r1_pct', label: 'R1 North Reservoir (%)', color: '#36C8F2', type: 'area' },
            { key: 'r2_pct', label: 'R2 East Tank Farm (%)', color: '#7455F7', type: 'area' },
          ]}
        />
      )}

      {overview && (
        <Panel title="Current reservoir status">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            {overview.sources.map((src) => {
              const pct = Math.max(0, Math.min(100, (src.level_ml / Math.max(1, src.capacity_ml)) * 100));
              return (
                <div
                  key={src.source_id}
                  style={{
                    padding: '14px',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-inner)',
                    background: 'var(--paper-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div>
                      <div className="micro-label">{src.source_id}</div>
                      <strong style={{ fontSize: '14px' }}>{src.source_name}</strong>
                    </div>
                    <StatusBadge severity={src.severity} />
                  </div>
                  <div style={{ height: '8px', background: 'var(--surface-solid)', border: '1px solid var(--line)', borderRadius: '999px', overflow: 'hidden', marginBottom: '10px' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${pct}%`,
                        background: src.severity === 'critical' ? 'var(--critical)' : 'linear-gradient(90deg, #36C8F2 0%, #7455F7 100%)',
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                    <span className="tabular-nums">Cover: <strong>{src.days_of_cover} d</strong></span>
                    <span className="tabular-nums" style={{ color: 'var(--muted)' }}>
                      7d risk: <strong>{(src.prob_within_7d * 100).toFixed(0)}%</strong>
                    </span>
                  </div>
                  {src.median_first_shortage_day != null && (
                    <div style={{ fontSize: '12px', color: 'var(--critical)', marginTop: '4px', fontWeight: 600 }}>
                      Shortage likely in {src.median_first_shortage_day} days
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}
