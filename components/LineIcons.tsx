// Thin isometric line drawings. Prisms are filled with the card colour so
// shapes drawn later hide the edges behind them.

function Prism({ cx, cy, a, h }: { cx: number; cy: number; a: number; h: number }) {
  const t = cy - h;
  return (
    <g>
      <path d={`M${cx - a} ${t} L${cx} ${t - a / 2} L${cx + a} ${t} L${cx + a} ${cy} L${cx} ${cy + a / 2} L${cx - a} ${cy} Z`} fill="var(--card)" />
      <path d={`M${cx - a} ${t} L${cx} ${t + a / 2} L${cx + a} ${t} M${cx} ${t + a / 2} L${cx} ${cy + a / 2}`} />
    </g>
  );
}

const Node = ({ x, y, r = 2.6 }: { x: number; y: number; r?: number }) => <circle cx={x} cy={y} r={r} fill="var(--card)" />;

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 120 120" className="line-icon" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export function EpochIcon() {
  return (
    <Frame>
      {/* Isometric clock face: one tick per hourly epoch, hands on the hour. */}
      <ellipse cx="60" cy="72" rx="46" ry="26" fill="var(--card)" />
      <path d="M14 72 V80 A46 26 0 0 0 106 80 V72" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
        return <circle key={i} cx={r4(60 + Math.cos(a) * 38)} cy={r4(72 + Math.sin(a) * 21.5)} r={i % 3 ? 1 : 2} fill="currentColor" stroke="none" />;
      })}
      <path d="M60 72 L60 56 M60 72 L84 79" strokeWidth="1.6" />
      <ellipse cx="60" cy="72" rx="56" ry="33" strokeDasharray="3 4" />
      <Node x={60} y={72} r={2.4} />
      <Node x={116} y={72} r={3.4} />
    </Frame>
  );
}

export function ClaimsIcon() {
  return (
    <Frame>
      <path d="M24 30 L60 18 M96 30 L60 18 M60 42 L60 18" strokeDasharray="2 3" />
      <Node x={60} y={18} r={3.4} />
      <Prism cx={60} cy={92} a={26} h={6} />
      <Prism cx={60} cy={78} a={26} h={6} />
      <Prism cx={60} cy={64} a={26} h={6} />
      <Node x={24} y={30} />
      <Node x={96} y={30} />
    </Frame>
  );
}

export function RampIcon() {
  return (
    <Frame>
      <Prism cx={30} cy={62} a={12} h={8} />
      <Prism cx={48} cy={71} a={12} h={18} />
      <Prism cx={66} cy={80} a={12} h={30} />
      <Prism cx={84} cy={89} a={12} h={44} />
      <path d="M14 36 Q50 20 80 30" strokeDasharray="3 4" />
      {/* Warning sign: the step where a top-up or early exit costs you. */}
      <path d="M94 16 L108 40 H80 Z" fill="var(--card)" />
      <path d="M94 25 V32 M94 35 V36.5" strokeWidth="1.8" strokeLinecap="round" />
    </Frame>
  );
}

export function AuditIcon() {
  return (
    <Frame>
      <path d="M6 44 L114 60 M6 58 L114 74 M6 72 L114 88" strokeDasharray="1 3" />
      <Prism cx={60} cy={80} a={22} h={26} />
      <path d="M38 54 L82 54" />
      <circle cx="94" cy="32" r="10" />
      <path d="M101 39 L109 47" />
      <Node x={6} y={58} />
    </Frame>
  );
}

// Decorative orbit lines that sit behind the voxel sprite on problem cards.
export function Orbit({ variant }: { variant: 'ring' | 'line' | 'rings' | 'arc' }) {
  return (
    <svg viewBox="0 0 220 140" className="orbit" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
      {variant === 'ring' && (
        <>
          <ellipse cx="110" cy="72" rx="78" ry="40" transform="rotate(-18 110 72)" />
          <circle cx="44" cy="96" r="3" fill="var(--card)" />
          <rect x="172" y="34" width="6" height="6" fill="var(--card)" transform="rotate(45 175 37)" />
        </>
      )}
      {variant === 'line' && (
        <>
          <path d="M8 70 H212" />
          <circle cx="110" cy="70" r="34" strokeDasharray="3 4" />
          {[34, 66, 154, 186].map((x) => (
            <rect key={x} x={x - 3} y={67} width="6" height="6" fill="var(--card)" transform={`rotate(45 ${x} 70)`} />
          ))}
        </>
      )}
      {variant === 'rings' && (
        <>
          <circle cx="110" cy="70" r="30" />
          <circle cx="110" cy="70" r="48" strokeDasharray="3 4" />
          <circle cx="110" cy="70" r="64" strokeOpacity="0.5" />
          <circle cx="56" cy="44" r="3" fill="var(--card)" />
        </>
      )}
      {variant === 'arc' && (
        <>
          <path d="M20 112 Q110 -10 200 112" strokeDasharray="3 4" />
          <path d="M44 112 Q110 22 176 112" />
          <circle cx="200" cy="112" r="3" fill="var(--card)" />
          <circle cx="20" cy="112" r="3" fill="var(--card)" />
        </>
      )}
    </svg>
  );
}
