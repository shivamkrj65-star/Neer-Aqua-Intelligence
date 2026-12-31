import type { SourceShortage } from '../../lib/types';

/**
 * Architectural vertical staff gauge inspired by hydro-station gauge boards.
 * Shows current fill, hatched dead storage band, 3-day shortage threshold, and day-14 p10–p90 whisker.
 */
export function StaffGauge({ source }: { source: SourceShortage }) {
  const cap = Math.max(1, source.capacity_ml);
  const currentPct = Math.max(0, Math.min(100, (source.level_ml / cap) * 100));
  const deadPct = Math.max(0, Math.min(100, (source.dead_ml / cap) * 100));
  const shortageLevelPct = Math.max(
    0,
    Math.min(100, ((source.dead_ml + source.shortage_threshold_ml) / cap) * 100),
  );
  const day14 = source.days[source.days.length - 1];
  const fP10Pct = day14 ? Math.max(0, Math.min(100, ((source.dead_ml + day14.p10_usable_ml) / cap) * 100)) : currentPct;
  const fP90Pct = day14 ? Math.max(0, Math.min(100, ((source.dead_ml + day14.p90_usable_ml) / cap) * 100)) : currentPct;

  const h = 196;
  const toY = (pct: number) => h - (pct / 100) * h;
  const hatchId = `dead-hatch-${source.source_id}`;

  const accent =
    source.severity === 'critical'
      ? 'var(--critical)'
      : source.severity === 'watch'
        ? 'var(--watch)'
        : 'var(--water)';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: '12px',
        border: '1px solid var(--line)',
        borderRadius: 'var(--radius-panel)',
        background: 'var(--paper)',
      }}
      title={`Days of cover (${source.days_of_cover} d) ignores future inflow; 14-day risk includes sampled inflow.`}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
        <div>
          <span className="micro-label" style={{ color: 'var(--ink)' }}>{source.source_id}</span>
          <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 500 }}>{source.source_name}</div>
        </div>
        <span className="tabular-nums" style={{ fontSize: '20px', fontWeight: 700, color: accent }}>
          {currentPct.toFixed(0)}%
        </span>
      </div>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
        <svg
          width="106"
          height={h + 18}
          viewBox={`0 -9 106 ${h + 18}`}
          role="img"
          aria-label={`${source.source_name}: ${currentPct.toFixed(0)} percent full, ${source.usable_ml.toFixed(0)} ML usable, ${source.days_of_cover} days of cover`}
        >
          <defs>
            <pattern id={hatchId} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--muted)" strokeWidth="1.5" strokeOpacity="0.32" />
            </pattern>
          </defs>

          {/* Gauge column backdrop */}
          <rect x="26" y="0" width="40" height={h} fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.2" rx="1" />

          {/* Minor ruled ticks every 10% */}
          {[10, 30, 50, 70, 90].map((t) => (
            <line key={t} x1="22" y1={toY(t)} x2="26" y2={toY(t)} stroke="var(--line-strong)" strokeWidth="1" />
          ))}
          {/* Major ruled ticks every 20% */}
          {[0, 20, 40, 60, 80, 100].map((t) => (
            <g key={t}>
              <line x1="18" y1={toY(t)} x2="26" y2={toY(t)} stroke="var(--muted)" strokeWidth="1.2" />
              <line x1="26" y1={toY(t)} x2="66" y2={toY(t)} stroke="var(--line)" strokeWidth="0.6" />
              <text
                x="15"
                y={toY(t) + 3}
                textAnchor="end"
                fontSize="9"
                fontWeight="600"
                fill="var(--muted)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {t}
              </text>
            </g>
          ))}

          {/* Water fill column */}
          <rect
            x="27"
            y={toY(currentPct)}
            width="38"
            height={Math.max(0, (currentPct / 100) * h)}
            fill={accent}
            fillOpacity="0.22"
            style={{ transition: 'y 220ms ease, height 220ms ease' }}
          />
          {/* Water surface line */}
          <line
            x1="25"
            y1={toY(currentPct)}
            x2="67"
            y2={toY(currentPct)}
            stroke={accent}
            strokeWidth="2.5"
            style={{ transition: 'y1 220ms ease, y2 220ms ease' }}
          />

          {/* Dead storage hatched band */}
          <rect
            x="27"
            y={toY(deadPct)}
            width="38"
            height={(deadPct / 100) * h}
            fill={`url(#${hatchId})`}
          />
          <line x1="27" y1={toY(deadPct)} x2="65" y2={toY(deadPct)} stroke="var(--muted)" strokeWidth="1" />

          {/* 3-day shortage threshold line */}
          <line
            x1="23"
            y1={toY(shortageLevelPct)}
            x2="69"
            y2={toY(shortageLevelPct)}
            stroke="var(--critical)"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />

          {/* Day-14 forecast p10–p90 whisker */}
          <line x1="77" y1={toY(fP90Pct)} x2="77" y2={toY(fP10Pct)} stroke="var(--water)" strokeWidth="2.5" />
          <line x1="73" y1={toY(fP90Pct)} x2="81" y2={toY(fP90Pct)} stroke="var(--water)" strokeWidth="1.5" />
          <line x1="73" y1={toY(fP10Pct)} x2="81" y2={toY(fP10Pct)} stroke="var(--water)" strokeWidth="1.5" />
          <text x="84" y={toY((fP10Pct + fP90Pct) / 2) + 3} fontSize="8" fontWeight="700" fill="var(--water)">
            d14
          </text>
        </svg>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minWidth: 0 }}>
          <div>
            <div className="micro-label">Usable</div>
            <div className="tabular-nums" style={{ fontSize: '15px', fontWeight: 700 }}>
              {source.usable_ml.toFixed(0)} <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--muted)' }}>ML</span>
            </div>
            <div className="tabular-nums" style={{ fontSize: '11px', color: 'var(--muted)' }}>
              of {source.capacity_ml.toFixed(0)} ML cap
            </div>
          </div>
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: '8px' }}>
            <div className="micro-label">Cover*</div>
            <div className="tabular-nums" style={{ fontSize: '15px', fontWeight: 700 }}>
              {source.days_of_cover} <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--muted)' }}>days</span>
            </div>
          </div>
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: '8px' }}>
            <div className="micro-label">7d risk</div>
            <div
              className="tabular-nums"
              style={{
                fontSize: '14px',
                fontWeight: 700,
                color: source.prob_within_7d >= 0.6 ? 'var(--critical)' : source.prob_within_7d >= 0.25 ? 'var(--watch)' : 'var(--ok)',
              }}
            >
              {(source.prob_within_7d * 100).toFixed(0)}%
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
