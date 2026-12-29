import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ErrorBanner, Panel, StatusBadge, primaryBtnStyle, secondaryBtnStyle } from '../../design/Primitives';
import { runScenario } from '../../lib/api';
import type { OverviewResponse } from '../../lib/types';

const SCENARIOS = [
  {
    id: 'heatwave',
    title: 'Heatwave (+5°C)',
    desc: 'Raises demand by 18% and lowers inflow by 15% across reservoirs for 7 days.',
  },
  {
    id: 'failed_monsoon',
    title: 'Failed monsoon',
    desc: 'Reduces reservoir inflow to 30% of normal and lowers North Reservoir level.',
  },
  {
    id: 'burst_z2',
    title: 'Burst main in Z2',
    desc: 'Injects a sudden flow spike (2.2× expected) and 38% pressure drop in Old Market.',
  },
  {
    id: 'sensor_fail_z4',
    title: 'Sensor fails in Z4',
    desc: 'Freezes Hill Extension flow sensor at 112.4 m³/h for 10 hours to trigger data quality alert.',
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
          <h2 style={{ fontSize: '22px', fontWeight: 700 }}>What-if scenarios</h2>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Apply a stress test and see days of cover, shortage risk, and the allocation plan change.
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
            background: 'var(--water-soft)',
            borderRadius: '2px',
            fontWeight: 600,
          }}
        >
          {lastSummary}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
        {SCENARIOS.map((s) => {
          const isActive = overview?.scenario === s.id;
          return (
            <Panel
              key={s.id}
              title={s.title}
              action={isActive ? <StatusBadge severity="watch" label="Active" /> : undefined}
            >
              <p style={{ margin: '0 0 12px', fontSize: '14px', color: 'var(--muted)' }}>{s.desc}</p>
              <button
                type="button"
                disabled={mut.isPending}
                onClick={() => mut.mutate(s.id)}
                style={isActive ? secondaryBtnStyle : primaryBtnStyle}
              >
                {mut.isPending ? 'Applying…' : `Trigger ${s.title}`}
              </button>
            </Panel>
          );
        })}
      </div>

      {overview && (
        <Panel title="Current reservoir impact">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {overview.sources.map((src) => (
              <div key={src.source_id} style={{ padding: '12px', border: '1px solid var(--line)', borderRadius: '2px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{src.source_name}</strong>
                  <StatusBadge severity={src.severity} />
                </div>
                <div className="tabular-nums" style={{ marginTop: '8px', fontSize: '14px' }}>
                  Days of cover: <strong>{src.days_of_cover} d</strong>
                </div>
                <div className="tabular-nums" style={{ fontSize: '13px', color: 'var(--muted)' }}>
                  7-day shortage risk: {(src.prob_within_7d * 100).toFixed(0)}%
                  {src.median_first_shortage_day != null ? ` · Likely in ${src.median_first_shortage_day} days` : ''}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
