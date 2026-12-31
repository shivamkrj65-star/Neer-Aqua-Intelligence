import type { OverviewZone, SourceShortage } from '../../lib/types';

function statusStroke(status: 'critical' | 'watch' | 'normal'): string {
  if (status === 'critical') return 'var(--critical)';
  if (status === 'watch') return 'var(--watch)';
  return 'var(--ok)';
}

function statusSoft(status: 'critical' | 'watch' | 'normal'): string {
  if (status === 'critical') return 'var(--critical-soft)';
  if (status === 'watch') return 'var(--watch-soft)';
  return 'var(--ok-soft)';
}

/**
 * Compute normalized risk intensity [0..1] strictly from existing operational data.
 * Used ONLY by the optional analytical IR visualization mode.
 */
function zoneRiskScore(z?: OverviewZone): number {
  if (!z) return 0.1;
  let score = 0.08;
  if (z.status === 'critical') score += 0.62;
  else if (z.status === 'watch') score += 0.36;
  const dev = Math.abs(z.diff_pct ?? 0);
  score += Math.min(0.28, dev / 180);
  if (z.pipe_condition === 'Poor') score += 0.12;
  else if (z.pipe_condition === 'Fair') score += 0.05;
  if (z.open_alert_count > 0) score += Math.min(0.18, z.open_alert_count * 0.09);
  return Math.max(0, Math.min(1, score));
}

function thermalColor(score: number): string {
  if (score >= 0.80) return '#EF4444'; // Red (critical anomaly)
  if (score >= 0.62) return '#F97316'; // Orange
  if (score >= 0.45) return '#FACC15'; // Yellow
  if (score >= 0.28) return '#36C8F2'; // Cyan
  if (score >= 0.14) return '#2563EB'; // Blue
  return '#4C1D95'; // Deep purple (cool/nominal)
}

export function NetworkSchematic({
  sources,
  zones,
  irMode = false,
  onSelectZone,
}: {
  sources: SourceShortage[];
  zones: OverviewZone[];
  irMode?: boolean;
  onSelectZone: (zoneId: string) => void;
}) {
  const r1 = sources.find((s) => s.source_id === 'R1');
  const r2 = sources.find((s) => s.source_id === 'R2');
  const zMap = new Map(zones.map((z) => [z.id, z]));

  const nodes: { id: string; x: number; y: number }[] = [
    { id: 'Z1', x: 224, y: 20 },
    { id: 'Z2', x: 224, y: 98 },
    { id: 'Z3', x: 224, y: 176 },
    { id: 'Z4', x: 424, y: 176 },
    { id: 'Z5', x: 424, y: 260 },
    { id: 'Z6', x: 424, y: 330 },
  ];

  const pipeColor = (zoneId?: string) => {
    if (!irMode) return 'var(--aqua)';
    return thermalColor(zoneRiskScore(zoneId ? zMap.get(zoneId) : undefined));
  };

  const r1Score = r1 ? Math.max(0.08, Math.min(1, r1.prob_within_14d * 0.8 + (1 - r1.level_ml / Math.max(1, r1.capacity_ml)) * 0.35)) : 0.1;
  const r2Score = r2 ? Math.max(0.08, Math.min(1, r2.prob_within_14d * 0.8 + (1 - r2.level_ml / Math.max(1, r2.capacity_ml)) * 0.35)) : 0.1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <svg
        viewBox="0 0 600 400"
        style={{
          width: '100%',
          height: 'auto',
          display: 'block',
          background: irMode ? '#09071A' : 'var(--paper-subtle)',
          border: `1px solid ${irMode ? 'rgba(116, 85, 247, 0.48)' : 'var(--line)'}`,
          borderRadius: 'var(--radius-inner)',
          transition: 'background-color 220ms ease, border-color 220ms ease',
        }}
        role="group"
        aria-label={irMode ? 'Simulated risk-intensity thermal schematic' : 'City water network schematic'}
      >
        <defs>
          <pattern id="aq-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill={irMode ? 'rgba(139, 92, 246, 0.30)' : 'var(--line-strong)'} fillOpacity="0.45" />
          </pattern>
          <marker id="aq-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill={irMode ? '#FACC15' : 'var(--aqua)'} />
          </marker>
          <radialGradient id="ir-hotspot-z2" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={thermalColor(zoneRiskScore(zMap.get('Z2')))} stopOpacity="0.50" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="600" height="400" fill="url(#aq-grid)" />

        {/* Subtle risk glow behind nodes in IR analytical mode */}
        {irMode &&
          nodes.map((n) => {
            const score = zoneRiskScore(zMap.get(n.id));
            if (score < 0.25) return null;
            return (
              <ellipse
                key={`glow-${n.id}`}
                cx={n.x + 78}
                cy={n.y + 27}
                rx={92}
                ry={44}
                fill={thermalColor(score)}
                fillOpacity={score * 0.28}
              />
            );
          })}

        {/* Pipes from R1 */}
        {[
          { d: 'M 134 114 L 180 114 L 180 46 L 218 46', z: 'Z1' },
          { d: 'M 134 124 L 218 124', z: 'Z2' },
          { d: 'M 134 134 L 180 134 L 180 202 L 218 202', z: 'Z3' },
          { d: 'M 380 202 L 418 202', z: 'Z4' },
          { d: 'M 134 296 L 392 296 L 392 286 L 418 286', z: 'Z5' },
          { d: 'M 134 306 L 392 306 L 392 356 L 418 356', z: 'Z6' },
        ].map((p, idx) => (
          <g key={idx}>
            <path d={p.d} stroke={pipeColor(p.z)} strokeOpacity={irMode ? 0.5 : 0.28} strokeWidth="5" fill="none" />
            <path d={p.d} stroke={pipeColor(p.z)} strokeWidth="1.9" fill="none" className="neer-pipe-flow" markerEnd="url(#aq-arrow)" />
          </g>
        ))}

        {/* Transfer Valve link R2 → Z3 */}
        <path
          d="M 134 282 L 302 282 L 302 234"
          stroke={irMode ? '#8BDCFB' : 'var(--violet)'}
          strokeOpacity="0.75"
          strokeWidth="2"
          strokeDasharray="5 4"
          fill="none"
          markerEnd="url(#aq-arrow)"
        />
        <g transform="translate(242, 282)">
          <polygon points="-10,-7 -10,7 0,0" fill={irMode ? '#140F33' : 'var(--surface-solid)'} stroke={irMode ? '#8BDCFB' : 'var(--violet)'} strokeWidth="1.5" />
          <polygon points="10,-7 10,7 0,0" fill={irMode ? '#140F33' : 'var(--surface-solid)'} stroke={irMode ? '#8BDCFB' : 'var(--violet)'} strokeWidth="1.5" />
        </g>
        <rect x="198" y="250" width="88" height="19" rx="4" fill={irMode ? '#140F33' : 'var(--surface-solid)'} stroke={irMode ? '#7455F7' : 'var(--violet-border)'} />
        <text x="242" y="263" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={irMode ? '#E9D5FF' : 'var(--violet)'}>
          VALVE · 4 ML/d
        </text>

        {/* Reservoirs */}
        {[
          { src: r1, label: 'R1 · NORTH', y: 88, score: r1Score, baseColor: 'var(--aqua)' },
          { src: r2, label: 'R2 · EAST TANK', y: 262, score: r2Score, baseColor: 'var(--violet)' },
        ].map((item) => {
          const c = irMode ? thermalColor(item.score) : item.baseColor;
          return (
            <g key={item.label}>
              <rect x="16" y={item.y} width="118" height="74" rx="8" fill={irMode ? '#120E29' : 'var(--surface-solid)'} stroke={c} strokeWidth="2" />
              <rect x="16" y={item.y} width="118" height="23" rx="6" fill={c} fillOpacity={irMode ? 0.85 : 0.92} />
              <text x="75" y={item.y + 15} textAnchor="middle" fontSize="10" fontWeight="700" fill="#06122B">
                {item.label}
              </text>
              <text
                x="75"
                y={item.y + 43}
                textAnchor="middle"
                fontSize="15"
                fontWeight="700"
                fill={irMode ? '#F8FAFC' : 'var(--ink)'}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {item.src ? `${((item.src.level_ml / item.src.capacity_ml) * 100).toFixed(0)}%` : '—'}
              </text>
              <text
                x="75"
                y={item.y + 60}
                textAnchor="middle"
                fontSize="10"
                fill={irMode ? '#CBD5E1' : 'var(--muted)'}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {item.src ? `${item.src.usable_ml.toFixed(0)} ML · ${item.src.days_of_cover}d` : ''}
              </text>
            </g>
          );
        })}

        {/* Zone Nodes */}
        {nodes.map((n) => {
          const z = zMap.get(n.id);
          const risk = zoneRiskScore(z);
          const stroke = irMode ? thermalColor(risk) : (z ? statusStroke(z.status) : 'var(--line-strong)');
          const soft = irMode ? `${thermalColor(risk)}24` : (z ? statusSoft(z.status) : 'var(--paper)');
          const label = z ? `${z.id} ${z.name}, status ${z.status}` : n.id;

          return (
            <g
              key={n.id}
              className="neer-zone-node"
              role="button"
              tabIndex={0}
              aria-label={label}
              onClick={() => onSelectZone(n.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectZone(n.id);
                }
              }}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={n.x}
                y={n.y}
                width="156"
                height="54"
                rx="8"
                fill={irMode ? '#140F33' : 'var(--surface-solid)'}
                stroke={stroke}
                strokeWidth="1.8"
              />
              <rect x={n.x} y={n.y} width="5" height="54" rx="2" fill={stroke} />
              <text x={n.x + 14} y={n.y + 21} fontSize="11.5" fontWeight="700" fill={irMode ? '#F2F7FF' : 'var(--ink)'}>
                {n.id} · {z?.name ?? ''}
              </text>
              <text
                x={n.x + 14}
                y={n.y + 40}
                fontSize="10.5"
                fill={irMode ? '#CBD5E1' : 'var(--muted)'}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {irMode
                  ? `Risk ${(risk * 100).toFixed(0)}%`
                  : z?.now_m3h != null
                    ? `${z.now_m3h.toFixed(0)} m³/h · P${z.priority}`
                    : 'Missing'}
              </text>
              <rect x={n.x + 104} y={n.y + 28} width="44" height="17" rx="8" fill={soft} stroke={stroke} strokeWidth="0.9" />
              <text x={n.x + 126} y={n.y + 39.5} textAnchor="middle" fontSize="8.5" fontWeight="700" fill={stroke}>
                {(z?.status ?? '').toUpperCase()}
              </text>
            </g>
          );
        })}
      </svg>

      {irMode && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            padding: '8px 12px',
            borderRadius: '8px',
            background: 'rgba(116, 85, 247, 0.10)',
            border: '1px solid var(--violet-border)',
            fontSize: '11.5px',
            color: 'var(--ink-secondary)',
          }}
        >
          <span>
            <strong>Simulated analytical risk-intensity view</strong> (computed from alerts, deviation & pipe condition — not live IR camera data).
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>Low</span>
            <span
              aria-hidden="true"
              style={{
                width: '110px',
                height: '8px',
                borderRadius: '999px',
                background: 'linear-gradient(90deg, #4C1D95, #2563EB, #36C8F2, #FACC15, #F97316, #EF4444)',
                display: 'inline-block',
              }}
            />
            <span>High</span>
          </div>
        </div>
      )}
    </div>
  );
}
