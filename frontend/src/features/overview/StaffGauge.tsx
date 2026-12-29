import type { SourceShortage } from '../../lib/types';

/**
 * Tall ruled vertical staff gauge inspired by reservoir gauge boards (SPEC.md §10.1).
 * Shows current level, dead storage band, 3-day shortage line, and day-14 forecast p10-p90 range.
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

  const gaugeHeight = 190;
  const toY = (pct: number) => gaugeHeight - (pct / 100) * gaugeHeight;

  const fillColor =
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
        gap: '8px',
        padding: '12px',
        border: '1px solid var(--line)',
        borderRadius: '2px',
        background: 'var(--surface)',
      }}
      title={`Days of cover (${source.days_of_cover} d) ignores future inflow; 14-day probability includes inflow.`}
    >
      <div>
        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>{source.source_id}</div>
        <div style={{ fontSize: '13px', color: 'var(--muted)' }}>{source.source_name}</div>
      </div>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
        <svg
          width="88"
          height={gaugeHeight + 16}
          viewBox={`0 -8 88 ${gaugeHeight + 16}`}
          role="img"
          aria-label={`${source.source_name}: ${currentPct.toFixed(0)} percent full, ${source.usable_ml.toFixed(0)} ML usable, ${source.days_of_cover} days of cover`}
        >
          {/* Scale border */}
          <rect
            x="24"
            y="0"
            width="36"
            height={gaugeHeight}
            fill="var(--paper)"
            stroke="var(--line)"
            strokeWidth="1"
          />
          {/* Water level fill */}
          <rect
            x="25"
            y={toY(currentPct)}
            width="34"
            height={Math.max(0, (currentPct / 100) * gaugeHeight)}
            fill={fillColor}
            fillOpacity="0.28"
            style={{ transition: 'y 220ms ease, height 220ms ease' }}
          />
          {/* Water surface line */}
          <line
            x1="22"
            y1={toY(currentPct)}
            x2="62"
            y2={toY(currentPct)}
            stroke={fillColor}
            strokeWidth="2.5"
            style={{ transition: 'y1 220ms ease, y2 220ms ease' }}
          />
          {/* Dead storage band */}
          <rect
            x="25"
            y={toY(deadPct)}
            width="34"
            height={(deadPct / 100) * gaugeHeight}
            fill="var(--muted)"
            fillOpacity="0.22"
          />
          {/* Shortage threshold line (3 days median demand) */}
          <line
            x1="22"
            y1={toY(shortageLevelPct)}
            x2="62"
            y2={toY(shortageLevelPct)}
            stroke="var(--critical)"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
          {/* Day-14 forecast p10-p90 bracket */}
          <line
            x1="69"
            y1={toY(fP90Pct)}
            x2="69"
            y2={toY(fP10Pct)}
            stroke="var(--water)"
            strokeWidth="2.5"
          />
          <line x1="66" y1={toY(fP90Pct)} x2="72" y2={toY(fP90Pct)} stroke="var(--water)" strokeWidth="1.5" />
          <line x1="66" y1={toY(fP10Pct)} x2="72" y2={toY(fP10Pct)} stroke="var(--water)" strokeWidth="1.5" />

          {/* Ruled ticks every 20% */}
          {[0, 20, 40, 60, 80, 100].map((tick) => (
            <g key={tick}>
              <line x1="18" y1={toY(tick)} x2="24" y2={toY(tick)} stroke="var(--muted)" strokeWidth="1" />
              <text
                x="16"
                y={toY(tick) + 3}
                textAnchor="end"
                fontSize="9"
                fill="var(--muted)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {tick}
              </text>
            </g>
          ))}
        </svg>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
          <div>
            <div className="tabular-nums" style={{ fontSize: '22px', fontWeight: 700, color: 'var(--ink)' }}>
              {currentPct.toFixed(0)}%
            </div>
            <div className="tabular-nums" style={{ color: 'var(--muted)' }}>
              {source.usable_ml.toFixed(0)} ML usable
            </div>
          </div>
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: '6px' }}>
            <div className="tabular-nums" style={{ fontWeight: 600 }}>
              {source.days_of_cover} d cover*
            </div>
            <div className="tabular-nums" style={{ color: 'var(--muted)', fontSize: '13px' }}>
              7d risk: {(source.prob_within_7d * 100).toFixed(0)}%
            </div>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
            Bracket: d14 range
          </div>
        </div>
      </div>
    </div>
  );
}
