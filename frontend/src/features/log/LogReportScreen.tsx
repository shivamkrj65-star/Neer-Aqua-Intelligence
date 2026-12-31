import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { IconDownload } from '../../design/Icons';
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
        <LoadingBlock height={200} />
        <LoadingBlock height={260} />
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
          <h2 style={{ fontSize: '20px', fontWeight: 700 }}>Audit log & accuracy</h2>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Measured honestly against the 180-day simulated history and hidden fault table.
          </p>
        </div>
        <a
          href={`${API_BASE}/api/reports/weekly.csv`}
          download="neer-weekly-report.csv"
          style={{ ...secondaryBtnStyle, textDecoration: 'none' }}
        >
          <IconDownload />
          Export weekly CSV
        </a>
      </div>

      {leak && (
        <Panel title="Measured model scores" subtitle="30-day rolling-origin backtest & leak truth-table evaluation" padding="0">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px', padding: '16px 18px', borderBottom: '1px solid var(--line)' }}>
            <div style={{ paddingLeft: '12px', borderLeft: '2px solid var(--ok)' }}>
              <div className="micro-label">Leak precision</div>
              <div className="tabular-nums" style={{ fontSize: '24px', fontWeight: 700, marginTop: '2px' }}>
                {(leak.precision * 100).toFixed(0)}%
              </div>
            </div>
            <div style={{ paddingLeft: '12px', borderLeft: '2px solid var(--ok)' }}>
              <div className="micro-label">Leak recall</div>
              <div className="tabular-nums" style={{ fontSize: '24px', fontWeight: 700, marginTop: '2px' }}>
                {(leak.recall * 100).toFixed(0)}%
              </div>
            </div>
            <div style={{ paddingLeft: '12px', borderLeft: '2px solid var(--water)' }}>
              <div className="micro-label">Mean time to detect</div>
              <div className="tabular-nums" style={{ fontSize: '24px', fontWeight: 700, marginTop: '2px' }}>
                {leak.mean_hours_to_detect ?? '—'} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--muted)' }}>h</span>
              </div>
            </div>
            <div style={{ paddingLeft: '12px', borderLeft: '2px solid var(--line-strong)' }}>
              <div className="micro-label">TP / FP / FN</div>
              <div className="tabular-nums" style={{ fontSize: '24px', fontWeight: 700, marginTop: '2px' }}>
                {leak.true_positives} / {leak.false_positives} / {leak.false_negatives}
              </div>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)', background: 'var(--paper)', textAlign: 'left' }}>
                  <th className="micro-label" style={{ padding: '10px 16px' }}>Zone</th>
                  <th className="micro-label" style={{ padding: '10px 12px' }}>Selected model</th>
                  <th className="micro-label" style={{ padding: '10px 12px', textAlign: 'right' }}>Baseline MAPE</th>
                  <th className="micro-label" style={{ padding: '10px 16px', textAlign: 'right' }}>Ridge MAPE</th>
                </tr>
              </thead>
              <tbody>
                {(accuracyQ.data?.forecast_backtest_30d ?? []).map((row) => (
                  <tr key={row.zone_id} className="neer-table-row" style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: '10px 16px', fontWeight: 600 }}>{row.zone_id} · {row.name}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-secondary)' }}>
                      {row.method}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 12px', textAlign: 'right' }}>
                      {row.baseline_mape_pct}%
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 16px', textAlign: 'right', fontWeight: row.corrected_mape_pct < row.baseline_mape_pct ? 700 : 400, color: row.corrected_mape_pct < row.baseline_mape_pct ? 'var(--ok)' : 'var(--muted)' }}>
                      {row.corrected_mape_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel
        title="Audit history"
        subtitle={`${events.length} logged event(s)`}
        padding="0"
        action={
          <input
            type="text"
            placeholder="Filter by action…"
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            style={{
              padding: '5px 10px',
              border: '1px solid var(--line)',
              borderRadius: '6px',
              background: 'var(--paper)',
              color: 'var(--ink)',
              fontSize: '12.5px',
            }}
          />
        }
      >
        {events.length === 0 ? (
          <div style={{ padding: '16px' }}>
            <EmptyState text="No matching audit events found." />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)', background: 'var(--paper)', textAlign: 'left' }}>
                  <th className="micro-label" style={{ padding: '10px 16px' }}>Timestamp</th>
                  <th className="micro-label" style={{ padding: '10px 12px' }}>Actor</th>
                  <th className="micro-label" style={{ padding: '10px 12px' }}>Action</th>
                  <th className="micro-label" style={{ padding: '10px 16px' }}>Object</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} className="neer-table-row" style={{ borderBottom: '1px solid var(--line)' }}>
                    <td className="tabular-nums" style={{ padding: '9px 16px', fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                      {e.ts.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td style={{ padding: '9px 12px' }}>{e.actor}</td>
                    <td style={{ padding: '9px 12px', fontWeight: 600 }}>{e.action}</td>
                    <td style={{ padding: '9px 16px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--muted)' }}>
                      {e.object}
                    </td>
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
