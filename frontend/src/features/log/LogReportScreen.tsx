import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, ErrorBanner, LoadingBlock, Panel, secondaryBtnStyle } from '../../design/Primitives';
import { fetchAccuracy, fetchAudit } from '../../lib/api';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export function LogReportScreen() {
  const [filterAction, setFilterAction] = useState('');
  const auditQ = useQuery({ queryKey: ['audit'], queryFn: fetchAudit });
  const accuracyQ = useQuery({ queryKey: ['accuracy'], queryFn: fetchAccuracy });

  if (auditQ.isLoading || accuracyQ.isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <LoadingBlock height={180} />
        <LoadingBlock height={240} />
      </div>
    );
  }
  if (auditQ.isError || accuracyQ.isError) {
    return (
      <ErrorBanner
        message="Could not load audit log or accuracy metrics."
        onRetry={() => {
          auditQ.refetch();
          accuracyQ.refetch();
        }}
      />
    );
  }

  const events = (auditQ.data?.events ?? []).filter((e) =>
    filterAction ? e.action.toLowerCase().includes(filterAction.toLowerCase()) : true,
  );
  const leak = accuracyQ.data?.leak_detection;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '22px', fontWeight: 700 }}>Audit log & accuracy report</h2>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Measured against the simulated city history and hidden truth table.
          </p>
        </div>
        <a
          href={`${API_BASE}/api/reports/weekly.csv`}
          download="neer-weekly-report.csv"
          style={{ ...secondaryBtnStyle, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
        >
          Export weekly CSV
        </a>
      </div>

      {/* Measured accuracy scores */}
      {leak && (
        <Panel title="Measured model scores (30-day rolling backtest & truth table)">
          <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', marginBottom: '12px', fontSize: '14px' }}>
            <div>
              <div style={{ fontSize: '13px', color: 'var(--muted)' }}>Leak precision</div>
              <strong className="tabular-nums" style={{ fontSize: '22px' }}>
                {(leak.precision * 100).toFixed(0)}%
              </strong>
            </div>
            <div>
              <div style={{ fontSize: '13px', color: 'var(--muted)' }}>Leak recall</div>
              <strong className="tabular-nums" style={{ fontSize: '22px' }}>
                {(leak.recall * 100).toFixed(0)}%
              </strong>
            </div>
            <div>
              <div style={{ fontSize: '13px', color: 'var(--muted)' }}>Mean hours to detect</div>
              <strong className="tabular-nums" style={{ fontSize: '22px' }}>
                {leak.mean_hours_to_detect ?? '—'} h
              </strong>
            </div>
            <div>
              <div style={{ fontSize: '13px', color: 'var(--muted)' }}>TP / FP / FN</div>
              <strong className="tabular-nums" style={{ fontSize: '22px' }}>
                {leak.true_positives} / {leak.false_positives} / {leak.false_negatives}
              </strong>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)', textAlign: 'left', color: 'var(--muted)' }}>
                  <th style={{ padding: '6px' }}>Zone</th>
                  <th style={{ padding: '6px' }}>Active method</th>
                  <th style={{ padding: '6px' }}>Baseline MAPE</th>
                  <th style={{ padding: '6px' }}>Ridge MAPE</th>
                </tr>
              </thead>
              <tbody>
                {(accuracyQ.data?.forecast_backtest_30d ?? []).map((row) => (
                  <tr key={row.zone_id} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: '6px' }}>{row.zone_id} · {row.name}</td>
                    <td style={{ padding: '6px' }}>{row.method}</td>
                    <td className="tabular-nums" style={{ padding: '6px' }}>{row.baseline_mape_pct}%</td>
                    <td className="tabular-nums" style={{ padding: '6px' }}>{row.corrected_mape_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Filterable audit log */}
      <Panel
        title="Audit history"
        action={
          <input
            type="text"
            placeholder="Filter by action…"
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            style={{
              padding: '4px 10px',
              border: '1px solid var(--line)',
              borderRadius: '4px',
              background: 'var(--paper)',
              color: 'var(--ink)',
            }}
          />
        }
      >
        {events.length === 0 ? (
          <EmptyState text="No matching audit events found." />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)', textAlign: 'left', color: 'var(--muted)' }}>
                  <th style={{ padding: '6px' }}>Time</th>
                  <th style={{ padding: '6px' }}>Actor</th>
                  <th style={{ padding: '6px' }}>Action</th>
                  <th style={{ padding: '6px' }}>Object</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td className="tabular-nums" style={{ padding: '6px' }}>{e.ts.slice(0, 16).replace('T', ' ')}</td>
                    <td style={{ padding: '6px' }}>{e.actor}</td>
                    <td style={{ padding: '6px', fontWeight: 600 }}>{e.action}</td>
                    <td style={{ padding: '6px', color: 'var(--muted)' }}>{e.object}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
