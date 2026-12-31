import { useAppearance } from '../app/theme';

const PARTICLES = [
  { left: '12%', top: '24%', delay: '0s', size: 3 },
  { left: '28%', top: '68%', delay: '-4s', size: 4 },
  { left: '46%', top: '18%', delay: '-9s', size: 3 },
  { left: '63%', top: '76%', delay: '-2s', size: 3 },
  { left: '78%', top: '34%', delay: '-11s', size: 4 },
  { left: '89%', top: '62%', delay: '-6s', size: 3 },
  { left: '18%', top: '86%', delay: '-14s', size: 2 },
  { left: '54%', top: '48%', delay: '-7s', size: 2 },
];

/**
 * Lightweight water-inspired ambient background.
 * Completely disabled when Background Animation is OFF, in High Contrast mode, or under reduced motion.
 */
export function AquaBackdrop() {
  const { bgAnimation, resolvedTheme } = useAppearance();
  const active = bgAnimation && resolvedTheme !== 'high-contrast';

  return (
    <div className="neer-backdrop" aria-hidden="true">
      {active && (
        <div className="neer-backdrop-animated">
          <div className="neer-aurora neer-aurora-1" />
          <div className="neer-aurora neer-aurora-2" />
          <div className="neer-aurora neer-aurora-3" />
          {PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="neer-particle"
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                animationDelay: p.delay,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
