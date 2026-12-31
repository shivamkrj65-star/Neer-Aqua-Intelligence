import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ErrorBanner, Panel, StatusBadge, primaryBtnStyle, secondaryBtnStyle } from '../../design/Primitives';
import { runScenario } from '../../lib/api';
import type { OverviewResponse } from '../../lib/types';

const SCENARIOS = [
  {
    id: 'heatwave',
    tag: 'DEMAND SHOCK',
    title: 'Heatwave (+5°C)',
    desc: 'Raises demand by 18% and lowers inflow by 15% across reservoirs for 7 days.',
  },
  {
    id: 'failed_monsoon',
    tag: 'SUPPLY SHOCK',
    title: 'Failed monsoon',
    desc: 'Reduces reservoir inflow to 30% of normal and lowers North Reservoir level.',
  },
  {
    id: 'burst_z2',
    tag: 'PIPE FAILURE',
    title: 'Burst main in Z2',
    desc: 'Injects a sudden flow spike (2.2× expected) and 38% pressure drop in Old Market.',
  },
  {
    id: 'sensor_fail_z4',
    tag: 'DATA FAULT',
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 700 }}>What-if scenarios</h2>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Stress-test the city and watch days of cover, shortage risk, and allocation respond.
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
            border: '1px solid var(--water)',
            borderLeft: '4px solid var(--water)',
            background: 'var(--water-soft)',
            borderRadius: 'var(--radius-panel)',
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
            <Panel
              key={s.id}
              title={s.title}
              subtitle={s.tag}
              action={isActive ? <StatusBadge severity="watch" label="Active" /> : undefined}
            >
              <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--ink-secondary)' }}>{s.desc}</p>
              <button
                type="button"
                disabled={mut.isPending}
                onClick={() => mut.mutate(s.id)}
                style={isActive ? secondaryBtnStyle : primaryBtnStyle}
              >
                {mut.isPending ? 'Applying…' : `Run ${s.title}`}
              </button>
            </Panel>
          );
        })}
      </div>

      {overview && (
        <Panel title="Current reservoir impact" subtitle="Live response after applying a scenario">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            {overview.sources.map((src) => {
              const pct = Math.max(0, Math.min(100, (src.level_ml / Math.max(1, src.capacity_ml)) * 100));
              return (
                <div
                  key={src.source_id}
                  style={{
                    padding: '14px',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-panel)',
                    background: 'var(--paper)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div>
                      <div className="micro-label">{src.source_id}</div>
                      <strong style={{ fontSize: '14px' }}>{src.source_name}</strong>
                    </div>
                    <StatusBadge severity={src.severity} />
                  </div>
                  <div style={{ height: '8px', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '999px', overflow: 'hidden', marginBottom: '10px' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: src.severity === 'critical' ? 'var(--critical)' : 'var(--water)' }} />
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
