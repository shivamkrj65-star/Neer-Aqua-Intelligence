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
 * Clean architectural hydraulic schematic (offline inline SVG).
 * Dotted grid backdrop, animated flow pipes, R2→Z3 valve symbol, keyboard-focusable zone nodes.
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
    { id: 'Z1', x: 224, y: 22 },
    { id: 'Z2', x: 224, y: 98 },
    { id: 'Z3', x: 224, y: 174 },
    { id: 'Z4', x: 424, y: 174 },
    { id: 'Z5', x: 424, y: 258 },
    { id: 'Z6', x: 424, y: 328 },
  ];

  return (
    <svg
      viewBox="0 0 600 398"
      style={{
        width: '100%',
        height: 'auto',
        display: 'block',
        background: 'var(--paper)',
        border: '1px solid var(--line)',
        borderRadius: 'var(--radius-panel)',
      }}
      role="group"
      aria-label="City water network schematic"
    >
      <defs>
        <pattern id="neer-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="var(--line-strong)" fillOpacity="0.45" />
        </pattern>
        <marker id="flow-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="var(--water)" />
        </marker>
      </defs>

      <rect width="600" height="398" fill="url(#neer-grid)" />

      {/* Orthogonal distribution pipes from R1 */}
      <path d="M 134 114 L 180 114 L 180 48 L 218 48" stroke="var(--water-mid)" strokeWidth="4" fill="none" />
      <path d="M 134 114 L 180 114 L 180 48 L 218 48" stroke="var(--water)" strokeWidth="1.8" fill="none" className="neer-pipe-flow" markerEnd="url(#flow-arrow)" />

      <path d="M 134 124 L 218 124" stroke="var(--water-mid)" strokeWidth="4" fill="none" />
      <path d="M 134 124 L 218 124" stroke="var(--water)" strokeWidth="1.8" fill="none" className="neer-pipe-flow" markerEnd="url(#flow-arrow)" />

      <path d="M 134 134 L 180 134 L 180 200 L 218 200" stroke="var(--water-mid)" strokeWidth="4" fill="none" />
      <path d="M 134 134 L 180 134 L 180 200 L 218 200" stroke="var(--water)" strokeWidth="1.8" fill="none" className="neer-pipe-flow" markerEnd="url(#flow-arrow)" />

      {/* Tail-end pipe Z3 → Z4 */}
      <path d="M 380 200 L 418 200" stroke="var(--water-mid)" strokeWidth="3.5" fill="none" />
      <path d="M 380 200 L 418 200" stroke="var(--water)" strokeWidth="1.6" fill="none" className="neer-pipe-flow" markerEnd="url(#flow-arrow)" />

      {/* Orthogonal distribution pipes from R2 */}
      <path d="M 134 294 L 392 294 L 392 284 L 418 284" stroke="var(--water-mid)" strokeWidth="4" fill="none" />
      <path d="M 134 294 L 392 294 L 392 284 L 418 284" stroke="var(--water)" strokeWidth="1.8" fill="none" className="neer-pipe-flow" markerEnd="url(#flow-arrow)" />

      <path d="M 134 304 L 392 304 L 392 354 L 418 354" stroke="var(--water-mid)" strokeWidth="4" fill="none" />
      <path d="M 134 304 L 392 304 L 392 354 L 418 354" stroke="var(--water)" strokeWidth="1.8" fill="none" className="neer-pipe-flow" markerEnd="url(#flow-arrow)" />

      {/* Transfer Valve link R2 → Z3 (4 ML/d cap) */}
      <path
        d="M 134 282 L 302 282 L 302 232"
        stroke="var(--muted)"
        strokeWidth="2"
        strokeDasharray="5 4"
        fill="none"
        markerEnd="url(#flow-arrow)"
      />
      {/* Valve bowtie symbol */}
      <g transform="translate(242, 282)">
        <polygon points="-10,-7 -10,7 0,0" fill="var(--surface)" stroke="var(--muted)" strokeWidth="1.5" />
        <polygon points="10,-7 10,7 0,0" fill="var(--surface)" stroke="var(--muted)" strokeWidth="1.5" />
      </g>
      <rect x="200" y="250" width="84" height="19" rx="3" fill="var(--surface)" stroke="var(--line)" />
      <text x="242" y="263" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--muted)">
        VALVE · 4 ML/d
      </text>

      {/* Source R1 */}
      <g>
        <rect x="16" y="88" width="118" height="72" rx="4" fill="var(--surface)" stroke="var(--water)" strokeWidth="2" />
        <rect x="16" y="88" width="118" height="22" rx="3" fill="var(--water)" />
        <text x="75" y="103" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#FFFFFF">
          R1 · NORTH
        </text>
        <text x="75" y="128" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--ink)" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {r1 ? `${((r1.level_ml / r1.capacity_ml) * 100).toFixed(0)}%` : '—'}
        </text>
        <text x="75" y="146" textAnchor="middle" fontSize="10" fill="var(--muted)" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {r1 ? `${r1.usable_ml.toFixed(0)} ML · ${r1.days_of_cover}d` : ''}
        </text>
      </g>

      {/* Source R2 */}
      <g>
        <rect x="16" y="262" width="118" height="72" rx="4" fill="var(--surface)" stroke="var(--water)" strokeWidth="2" />
        <rect x="16" y="262" width="118" height="22" rx="3" fill="var(--water)" />
        <text x="75" y="277" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#FFFFFF">
          R2 · EAST TANK
        </text>
        <text x="75" y="302" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--ink)" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {r2 ? `${((r2.level_ml / r2.capacity_ml) * 100).toFixed(0)}%` : '—'}
        </text>
        <text x="75" y="320" textAnchor="middle" fontSize="10" fill="var(--muted)" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {r2 ? `${r2.usable_ml.toFixed(0)} ML · ${r2.days_of_cover}d` : ''}
        </text>
      </g>

      {/* Zone nodes */}
      {nodes.map((n) => {
        const z = zMap.get(n.id);
        const stroke = z ? statusStroke(z.status) : 'var(--line-strong)';
        const soft = z ? statusSoft(z.status) : 'var(--paper)';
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
            <rect x={n.x} y={n.y} width="156" height="52" rx="4" fill="var(--surface)" stroke={stroke} strokeWidth="1.6" />
            <rect x={n.x} y={n.y} width="5" height="52" rx="2" fill={stroke} />
            <text x={n.x + 14} y={n.y + 20} fontSize="11.5" fontWeight="700" fill="var(--ink)">
              {n.id} · {z?.name ?? ''}
            </text>
            <text
              x={n.x + 14}
              y={n.y + 39}
              fontSize="10.5"
              fill="var(--muted)"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {z?.now_m3h != null ? `${z.now_m3h.toFixed(0)} m³/h` : 'Missing'} · P{z?.priority ?? ''}
            </text>
            <rect x={n.x + 106} y={n.y + 27} width="42" height="16" rx="8" fill={soft} stroke={stroke} strokeWidth="0.8" />
            <text x={n.x + 127} y={n.y + 38} textAnchor="middle" fontSize="8.5" fontWeight="700" fill={stroke}>
              {(z?.status ?? '').toUpperCase()}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
