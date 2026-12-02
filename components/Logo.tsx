// Shift Star: four rays, the lower one reaching deeper. Eight facets, lit and shaded in turn.
const C = '50 41';
const FACETS: [string, string, string][] = [
  ['50 7', '46 24', '42.5 33.5'], ['50 7', '54 24', '57.5 33.5'],
  ['78 41', '66 37', '57.5 33.5'], ['78 41', '66 45', '57.5 48.5'],
  ['50 93', '54 64', '57.5 48.5'], ['50 93', '46 64', '42.5 48.5'],
  ['22 41', '34 45', '42.5 48.5'], ['22 41', '34 37', '42.5 33.5'],
];

const TONES = {
  mint: ['#D4F1DC', '#86C79B'],
  forest: ['#1A3D2C', '#10291D'],
} as const;

export function LogoMark({ size = 26, tone = 'forest' }: { size?: number; tone?: keyof typeof TONES }) {
  const [lit, shade] = TONES[tone];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {FACETS.map(([tip, q, inner], i) => (
        <path key={i} d={`M${tip} Q${q} ${inner} L${C} Z`} fill={i % 2 ? shade : lit} />
      ))}
    </svg>
  );
}

export default function Logo({ href = '/', tone = 'forest' }: { href?: string; tone?: keyof typeof TONES }) {
  return (
    <a href={href} className="logo" aria-label="DeepFi home">
      <LogoMark tone={tone} size={30} />
      <span>DeepFi</span>
    </a>
  );
}
