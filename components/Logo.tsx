const BAR = (a: number, b: number, h: number, o: number) => {
  const y = (x: number) => 108 - (x - 50) * 0.54 - 10;
  return <path d={`M${a} ${y(a)} L${b} ${y(b)} L${b} ${y(b) - h} L${a} ${y(a) - h} Z`} fill="#F2CF7E" fillOpacity={o} />;
};

export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.08} viewBox="0 0 100 108" aria-hidden="true">
      <path d="M50 0 L100 27 L50 54 L0 27 Z" fill="#BEE9CB" />
      <path d="M0 27 L50 54 L50 108 L0 81 Z" fill="#1A3D2C" />
      <path d="M100 27 L50 54 L50 108 L100 81 Z" fill="#0B1E15" />
      {[18, 28, 38].map((d) => (
        <path key={d} d={`M10 ${32.4 + d} L40 ${48.6 + d}`} stroke="#0B1E15" strokeWidth="3.6" strokeLinecap="round" strokeOpacity="0.6" />
      ))}
      {BAR(56, 64, 14, 0.5)}
      {BAR(70, 78, 24, 0.75)}
      {BAR(84, 92, 34, 1)}
      <path d="M50 20.5 L62 27 L50 33.5 L38 27 Z" fill="#F2CF7E" />
    </svg>
  );
}

export default function Logo({ href = '/' }: { href?: string }) {
  return (
    <a href={href} className="logo" aria-label="DeepFi home">
      <LogoMark />
      <span>DeepFi</span>
    </a>
  );
}
