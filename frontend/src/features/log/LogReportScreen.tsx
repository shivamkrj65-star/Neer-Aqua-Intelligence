import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { IconDownload, IconSearch } from '../../design/Icons';
import { InteractiveChart } from '../../design/InteractiveChart';
import { EmptyState, ErrorBanner, KpiTile, LoadingBlock, Panel, secondaryBtnStyle } from '../../design/Primitives';
import { fetchAccuracy, fetchAudit } from '../../lib/api';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export function LogReportScreen() {
  const [search, setSearch] = useState('');
  const [actorFilter, setActorFilter] = useState('all');
  const [sortDesc, setSortDesc] = useState(true);

  const auditQ = useQuery({ queryKey: ['audit'], queryFn: fetchAudit });
  const accuracyQ = useQuery({ queryKey: ['accuracy'], queryFn: fetchAccuracy });

  const actors = useMemo(() => {
    const set = new Set((auditQ.data?.events ?? []).map((e) => e.actor));
    return ['all', ...Array.from(set).sort()];
  }, [auditQ.data?.events]);

  const events = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (auditQ.data?.events ?? []).filter((e) => {
      if (actorFilter !== 'all' && e.actor !== actorFilter) return false;
      if (!q) return true;
      return (
        e.action.toLowerCase().includes(q) ||
        e.object.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => (sortDesc ? b.id - a.id : a.id - b.id));
  }, [auditQ.data?.events, search, actorFilter, sortDesc]);

  if (auditQ.isLoading || accuracyQ.isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <LoadingBlock height={110} />
        <LoadingBlock height={260} />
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

  const leak = accuracyQ.data?.leak_detection;
  const backtestRows = accuracyQ.data?.forecast_backtest_30d ?? [];
  const mapeChartData = backtestRows.map((row) => ({
    zone: row.zone_id,
    baseline_mape: row.baseline_mape_pct,
    ridge_mape: row.corrected_mape_pct,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '21px', fontWeight: 700 }}>Audit log & accuracy</h2>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Honest backtest metrics and complete operational audit history from SQLite.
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
        <div className="neer-kpi-grid">
          <KpiTile label="Leak precision" value={`${(leak.precision * 100).toFixed(0)}`} unit="%" sub="vs hidden truth table" accent="var(--ok)" />
          <KpiTile label="Leak recall" value={`${(leak.recall * 100).toFixed(0)}`} unit="%" sub="All injected faults caught" accent="var(--aqua)" />
          <KpiTile label="Mean time to detect" value={String(leak.mean_hours_to_detect ?? '—')} unit="h" sub="Night-3 leak + burst" accent="var(--violet)" />
          <KpiTile label="TP / FP / FN" value={`${leak.true_positives} / ${leak.false_positives} / ${leak.false_negatives}`} sub="Confusion matrix counts" accent="var(--ice)" />
        </div>
      )}

      <InteractiveChart
        title="30-day rolling backtest MAPE (%)"
        description="Lower is better. Neer automatically falls back to the 8-week weekday median when Ridge does not beat baseline."
        data={mapeChartData}
        xKey="zone"
        yUnit="%"
        height={235}
        series={[
          { key: 'baseline_mape', label: 'Baseline MAPE (%)', color: '#36C8F2', type: 'bar' },
          { key: 'ridge_mape', label: 'Weather-adjusted Ridge (%)', color: '#7455F7', type: 'bar' },
        ]}
      />

      <Panel title="Per-zone model selection" padding="0">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line)', background: 'var(--paper-subtle)', textAlign: 'left' }}>
                <th className="micro-label" style={{ padding: '10px 16px' }}>Zone</th>
                <th className="micro-label" style={{ padding: '10px 12px' }}>Selected model</th>
                <th className="micro-label" style={{ padding: '10px 12px', textAlign: 'right' }}>Baseline MAPE</th>
                <th className="micro-label" style={{ padding: '10px 16px', textAlign: 'right' }}>Ridge MAPE</th>
              </tr>
            </thead>
            <tbody>
              {backtestRows.map((row) => {
                const ridgeWins = row.corrected_mape_pct < row.baseline_mape_pct;
                return (
                  <tr key={row.zone_id} className="neer-table-row" style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: '10px 16px', fontWeight: 600 }}>{row.zone_id} · {row.name}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-secondary)' }}>
                      {row.method}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 12px', textAlign: 'right', fontWeight: ridgeWins ? 400 : 700 }}>
                      {row.baseline_mape_pct}%
                    </td>
                    <td
                      className="tabular-nums"
                      style={{
                        padding: '10px 16px',
                        textAlign: 'right',
                        fontWeight: ridgeWins ? 700 : 400,
                        color: ridgeWins ? 'var(--ok)' : 'var(--muted)',
                      }}
                    >
                      {row.corrected_mape_pct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        title="Audit history"
        subtitle={`${events.length} record(s)`}
        padding="0"
        action={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <span style={{ position: 'absolute', left: '9px', color: 'var(--muted)', pointerEvents: 'none', display: 'flex' }}>
                <IconSearch size={13} />
              </span>
              <input
                type="text"
                placeholder="Search action, object…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  padding: '6px 10px 6px 28px',
                  border: '1px solid var(--line-strong)',
                  borderRadius: '8px',
                  background: 'var(--paper-subtle)',
                  color: 'var(--ink)',
                  fontSize: '12.5px',
                  minWidth: '170px',
                }}
              />
            </div>
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              aria-label="Filter by actor"
              style={{
                padding: '6px 10px',
                border: '1px solid var(--line-strong)',
                borderRadius: '8px',
                background: 'var(--paper-subtle)',
                color: 'var(--ink)',
                fontSize: '12.5px',
              }}
            >
              {actors.map((a) => (
                <option key={a} value={a}>
                  {a === 'all' ? 'All actors' : a}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSortDesc((v) => !v)}
              style={{ ...secondaryBtnStyle, minHeight: '32px', padding: '4px 10px', fontSize: '12px' }}
            >
              {sortDesc ? 'Newest first ↓' : 'Oldest first ↑'}
            </button>
          </div>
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
                <tr style={{ borderBottom: '1px solid var(--line)', background: 'var(--paper-subtle)', textAlign: 'left' }}>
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
                    <td style={{ padding: '9px 12px' }}>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '6px',
                          background: e.actor === 'operator' ? 'var(--violet-soft)' : 'var(--aqua-soft)',
                          color: e.actor === 'operator' ? 'var(--violet)' : 'var(--aqua)',
                          fontSize: '11.5px',
                          fontWeight: 700,
                        }}
                      >
                        {e.actor}
                      </span>
                    </td>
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
