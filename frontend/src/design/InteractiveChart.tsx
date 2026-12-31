import { useEffect, useMemo, useState } from 'react';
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
import { IconClose, IconExpand, IconReset, IconZoomIn, IconZoomOut } from './Icons';
import { secondaryBtnStyle } from './Primitives';

export interface ChartSeriesDef {
  key: string;
  label: string;
  color: string;
  type: 'line' | 'area' | 'bar';
  unit?: string;
  dashed?: boolean;
  highlightKey?: string; // optional boolean field in row for per-bar critical highlight
  highlightColor?: string;
}

export interface InteractiveChartProps {
  title: string;
  description?: string;
  data: Record<string, unknown>[];
  xKey: string;
  series: ChartSeriesDef[];
  height?: number;
  yUnit?: string;
  referenceLine?: { y: number; label: string; color?: string };
}

function renderLegend(
  series: ChartSeriesDef[],
  hoveredKey: string | null,
  hiddenKeys: Set<string>,
  onHover: (key: string | null) => void,
  onToggle: (key: string) => void,
) {
  return (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
      {series.map((s) => {
        const isHidden = hiddenKeys.has(s.key);
        const isHovered = hoveredKey === s.key;
        const isDimmed = hoveredKey !== null && !isHovered;

        return (
          <button
            key={s.key}
            type="button"
            onMouseEnter={() => onHover(s.key)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(s.key)}
            onBlur={() => onHover(null)}
            onClick={() => onToggle(s.key)}
            aria-pressed={!isHidden}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '3px 9px',
              borderRadius: '999px',
              border: `1px solid ${isHovered ? s.color : 'var(--line)'}`,
              background: isHovered ? 'var(--surface-hover)' : 'var(--paper-subtle)',
              color: isHidden ? 'var(--muted)' : 'var(--ink)',
              fontSize: '12px',
              fontWeight: isHovered ? 700 : 500,
              opacity: isHidden ? 0.42 : isDimmed ? 0.45 : 1,
              cursor: 'pointer',
              textDecoration: isHidden ? 'line-through' : 'none',
              transition: 'opacity 150ms ease, border-color 150ms ease',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '9px',
                height: '9px',
                borderRadius: s.type === 'bar' ? '2px' : '999px',
                background: s.color,
                boxShadow: isHovered ? `0 0 8px ${s.color}` : 'none',
                display: 'inline-block',
              }}
            />
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Reusable interactive chart with:
 * - Series hover highlighting (brightens hovered series in its own color, dims others)
 * - Click-to-toggle series visibility
 * - Expand-to-modal inspector with Zoom In/Out, Pan, Reset Zoom, and Exact Data Table
 */
export function InteractiveChart({
  title,
  description,
  data,
  xKey,
  series,
  height = 240,
  yUnit = '',
  referenceLine,
}: InteractiveChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [windowStart, setWindowStart] = useState(0);
  const [windowSize, setWindowSize] = useState(data.length);

  useEffect(() => {
    setWindowStart(0);
    setWindowSize(data.length);
  }, [data.length]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (next.size < series.length - 1) next.add(key);
      return next;
    });
  };

  const slicedData = useMemo(() => {
    if (!expanded || data.length === 0) return data;
    const safeSize = Math.max(3, Math.min(data.length, windowSize));
    const safeStart = Math.max(0, Math.min(data.length - safeSize, windowStart));
    return data.slice(safeStart, safeStart + safeSize);
  }, [data, expanded, windowSize, windowStart]);

  const zoomIn = () => {
    setWindowSize((sz) => Math.max(3, Math.floor(sz * 0.7)));
  };
  const zoomOut = () => {
    setWindowSize((sz) => {
      const next = Math.min(data.length, Math.ceil(sz * 1.4));
      setWindowStart((st) => Math.max(0, Math.min(data.length - next, st)));
      return next;
    });
  };
  const pan = (dir: -1 | 1) => {
    const step = Math.max(1, Math.floor(windowSize * 0.25));
    setWindowStart((st) => Math.max(0, Math.min(Math.max(0, data.length - windowSize), st + dir * step)));
  };
  const resetZoom = () => {
    setWindowStart(0);
    setWindowSize(data.length);
  };

  const renderChartBody = (chartData: Record<string, unknown>[], chartHeight: number) => (
    <div style={{ width: '100%', height: chartHeight }}>
      <ResponsiveContainer>
        <ComposedChart data={chartData} margin={{ top: 12, right: 20, left: 0, bottom: 2 }}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            axisLine={{ stroke: 'var(--line)' }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            axisLine={false}
            tickLine={false}
            unit={yUnit ? ` ${yUnit}` : undefined}
          />
          <Tooltip
            cursor={{ fill: 'var(--aqua-soft)', stroke: 'var(--aqua)', strokeOpacity: 0.35 }}
            contentStyle={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--line-strong)',
              borderRadius: '10px',
              boxShadow: 'var(--shadow-sm)',
              color: 'var(--ink)',
              fontSize: '12.5px',
              padding: '10px 12px',
            }}
            labelStyle={{ color: 'var(--muted)', fontWeight: 700, marginBottom: '4px' }}
          />
          {referenceLine && (
            <ReferenceLine
              y={referenceLine.y}
              stroke={referenceLine.color ?? 'var(--critical)'}
              strokeDasharray="5 4"
              label={{
                value: referenceLine.label,
                position: 'insideTopRight',
                fill: referenceLine.color ?? 'var(--critical)',
                fontSize: 11,
                fontWeight: 700,
              }}
            />
          )}
          {series.map((s) => {
            if (hiddenKeys.has(s.key)) return null;
            const isHovered = hoveredKey === s.key;
            const isDimmed = hoveredKey !== null && !isHovered;

            if (s.type === 'area') {
              return (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={isHovered ? 2.6 : 1.5}
                  strokeOpacity={isDimmed ? 0.18 : 0.9}
                  fill={s.color}
                  fillOpacity={isHovered ? 0.32 : isDimmed ? 0.04 : 0.16}
                  onMouseEnter={() => setHoveredKey(s.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                />
              );
            }
            if (s.type === 'bar') {
              return (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  radius={[4, 4, 0, 0]}
                  fillOpacity={isHovered ? 1 : isDimmed ? 0.2 : 0.8}
                  onMouseEnter={() => setHoveredKey(s.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  {s.highlightKey &&
                    chartData.map((row, idx) => (
                      <Cell
                        key={`c-${idx}`}
                        fill={row[s.highlightKey!] ? (s.highlightColor ?? 'var(--critical)') : s.color}
                        fillOpacity={isHovered ? 1 : isDimmed ? 0.2 : 0.85}
                      />
                    ))}
                </Bar>
              );
            }
            return (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={isHovered ? 3.2 : 2.1}
                strokeOpacity={isDimmed ? 0.18 : 1}
                strokeDasharray={s.dashed ? '5 3' : undefined}
                dot={{ r: isHovered ? 4 : 2.2, fill: s.color, fillOpacity: isDimmed ? 0.18 : 1 }}
                activeDot={{ r: 5.5, stroke: 'var(--surface-solid)', strokeWidth: 2 }}
                onMouseEnter={() => setHoveredKey(s.key)}
                onMouseLeave={() => setHoveredKey(null)}
              />
            );
          })}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );

  const iconBtn: React.CSSProperties = {
    ...secondaryBtnStyle,
    minHeight: '30px',
    padding: '4px 9px',
    fontSize: '12px',
  };

  return (
    <>
      <section className="neer-panel" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink)' }}>{title}</h3>
            {description && (
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--muted)' }}>{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setShowTable(false);
              setExpanded(true);
            }}
            style={iconBtn}
            aria-label={`Expand ${title}`}
          >
            <IconExpand />
            Expand
          </button>
        </div>

        {renderLegend(series, hoveredKey, hiddenKeys, setHoveredKey, toggleSeries)}
        {renderChartBody(data, height)}
      </section>

      {expanded && (
        <div
          className="neer-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
        >
          <div className="neer-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '12px', flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 700 }}>{title}</h2>
                {description && <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: '13px' }}>{description}</p>}
              </div>
              <button type="button" onClick={() => setExpanded(false)} style={iconBtn} aria-label="Close expanded graph">
                <IconClose />
                Close
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
              {renderLegend(series, hoveredKey, hiddenKeys, setHoveredKey, toggleSeries)}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => pan(-1)} style={iconBtn} disabled={windowStart <= 0}>
                  ← Pan
                </button>
                <button type="button" onClick={() => pan(1)} style={iconBtn} disabled={windowStart + windowSize >= data.length}>
                  Pan →
                </button>
                <button type="button" onClick={zoomIn} style={iconBtn}>
                  <IconZoomIn /> Zoom in
                </button>
                <button type="button" onClick={zoomOut} style={iconBtn}>
                  <IconZoomOut /> Zoom out
                </button>
                <button type="button" onClick={resetZoom} style={iconBtn}>
                  <IconReset /> Reset
                </button>
                <button type="button" onClick={() => setShowTable((v) => !v)} style={iconBtn}>
                  {showTable ? 'Chart' : 'Table'}
                </button>
              </div>
            </div>

            <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' }} className="tabular-nums">
              Showing {slicedData.length} of {data.length} real data points. Click legend pills to toggle visibility; hover to isolate.
            </div>

            {showTable ? (
              <div style={{ maxHeight: '420px', overflow: 'auto', border: '1px solid var(--line)', borderRadius: '8px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: 'var(--paper-subtle)', borderBottom: '1px solid var(--line)', textAlign: 'left', position: 'sticky', top: 0 }}>
                      <th className="micro-label" style={{ padding: '8px 12px' }}>{xKey}</th>
                      {series.map((s) => (
                        <th key={s.key} className="micro-label" style={{ padding: '8px 12px', textAlign: 'right' }}>
                          {s.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {slicedData.map((row, idx) => (
                      <tr key={idx} className="neer-table-row" style={{ borderBottom: '1px solid var(--line)' }}>
                        <td className="tabular-nums" style={{ padding: '7px 12px', fontWeight: 600 }}>
                          {String(row[xKey] ?? '')}
                        </td>
                        {series.map((s) => (
                          <td key={s.key} className="tabular-nums" style={{ padding: '7px 12px', textAlign: 'right' }}>
                            {row[s.key] != null ? String(row[s.key]) : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              renderChartBody(slicedData, 420)
            )}
          </div>
        </div>
      )}
    </>
  );
}
