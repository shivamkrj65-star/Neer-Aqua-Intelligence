import type { OverviewZone, SourceShortage } from '../../lib/types';

function statusColor(status: 'critical' | 'watch' | 'normal'): string {
  if (status === 'critical') return 'var(--critical)';
  if (status === 'watch') return 'var(--watch)';
  return 'var(--ok)';
}

/**
 * Offline inline SVG network schematic showing R1, R2, R2→Z3 transfer valve, and Z1–Z6.
 * Each zone is keyboard-focusable and clickable to open Zone Detail.
 */
export function NetworkSchematic({
  sources,
  zones,
  onSelectZone,
}: {
  sources: SourceShortage[];
  zones: OverviewZone[];
  onSelectZone: (zoneId: string) => void;
}) {
  const r1 = sources.find((s) => s.source_id === 'R1');
  const r2 = sources.find((s) => s.source_id === 'R2');
  const zMap = new Map(zones.map((z) => [z.id, z]));

  const nodes: { id: string; x: number; y: number }[] = [
    { id: 'Z1', x: 250, y: 40 },
    { id: 'Z2', x: 250, y: 110 },
    { id: 'Z3', x: 250, y: 180 },
    { id: 'Z4', x: 430, y: 180 },
    { id: 'Z5', x: 430, y: 270 },
    { id: 'Z6', x: 430, y: 340 },
  ];

  return (
    <svg
      viewBox="0 0 600 390"
      style={{ width: '100%', height: 'auto', display: 'block', maxHeight: '340px' }}
      role="group"
      aria-label="City water network schematic"
    >
      <defs>
        <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="var(--water)" />
        </marker>
      </defs>

      {/* Pipes from R1 */}
      <path d="M 130 110 L 244 40" stroke="var(--water)" strokeWidth="2.5" fill="none" markerEnd="url(#arrow)" />
      <path d="M 130 110 L 244 110" stroke="var(--water)" strokeWidth="2.5" fill="none" markerEnd="url(#arrow)" />
      <path d="M 130 110 L 244 180" stroke="var(--water)" strokeWidth="2.5" fill="none" markerEnd="url(#arrow)" />
      {/* Tail-end extension Z3 -> Z4 */}
      <path d="M 390 180 L 424 180" stroke="var(--water)" strokeWidth="2" fill="none" markerEnd="url(#arrow)" />

      {/* Pipes from R2 */}
      <path d="M 130 300 L 424 270" stroke="var(--water)" strokeWidth="2.5" fill="none" markerEnd="url(#arrow)" />
      <path d="M 130 300 L 424 340" stroke="var(--water)" strokeWidth="2.5" fill="none" markerEnd="url(#arrow)" />

      {/* Transfer valve R2 -> Z3 (4 ML/day max) */}
      <path
        d="M 130 300 C 175 260, 195 215, 244 190"
        stroke="var(--muted)"
        strokeWidth="1.8"
        strokeDasharray="5 4"
        fill="none"
        markerEnd="url(#arrow)"
      />
      <rect x="148" y="228" width="68" height="20" fill="var(--surface)" stroke="var(--line)" rx="2" />
      <text x="182" y="242" textAnchor="middle" fontSize="10" fill="var(--muted)">
        4 ML/d valve
      </text>

      {/* Source R1 */}
      <g>
        <rect x="14" y="76" width="116" height="68" rx="2" fill="var(--water-soft)" stroke="var(--water)" strokeWidth="2" />
        <text x="72" y="98" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">
          R1 · North
        </text>
        <text x="72" y="116" textAnchor="middle" fontSize="11" fill="var(--muted)">
          {r1 ? `${((r1.level_ml / r1.capacity_ml) * 100).toFixed(0)}% · ${r1.days_of_cover}d` : '—'}
        </text>
        <text x="72" y="132" textAnchor="middle" fontSize="10" fill="var(--muted)">
          {r1 ? `${r1.usable_ml.toFixed(0)} ML usable` : ''}
        </text>
      </g>

      {/* Source R2 */}
      <g>
        <rect x="14" y="266" width="116" height="68" rx="2" fill="var(--water-soft)" stroke="var(--water)" strokeWidth="2" />
        <text x="72" y="288" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">
          R2 · East Tank
        </text>
        <text x="72" y="306" textAnchor="middle" fontSize="11" fill="var(--muted)">
          {r2 ? `${((r2.level_ml / r2.capacity_ml) * 100).toFixed(0)}% · ${r2.days_of_cover}d` : '—'}
        </text>
        <text x="72" y="322" textAnchor="middle" fontSize="10" fill="var(--muted)">
          {r2 ? `${r2.usable_ml.toFixed(0)} ML usable` : ''}
        </text>
      </g>

      {/* Zone nodes (keyboard-focusable buttons) */}
      {nodes.map((node) => {
        const z = zMap.get(node.id);
        const color = z ? statusColor(z.status) : 'var(--line)';
        const label = z ? `${z.id} ${z.name}, status ${z.status}` : node.id;
        return (
          <g
            key={node.id}
            role="button"
            tabIndex={0}
            aria-label={label}
            onClick={() => onSelectZone(node.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectZone(node.id);
              }
            }}
            style={{ cursor: 'pointer' }}
          >
            <rect
              x={node.x}
              y={node.y - 24}
              width="140"
              height="48"
              rx="2"
              fill="var(--surface)"
              stroke={color}
              strokeWidth="2"
            />
            <text x={node.x + 10} y={node.y - 5} fontSize="11" fontWeight="700" fill="var(--ink)">
              {node.id} · {z?.name ?? ''}
            </text>
            <text
              x={node.x + 10}
              y={node.y + 13}
              fontSize="10"
              fill="var(--muted)"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {z?.now_m3h != null ? `${z.now_m3h} m³/h` : '—'} · P{z?.priority ?? ''} · {z?.status ?? ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
