export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size * (28 / 26)} viewBox="0 0 26 28" aria-hidden="true">
      {/* shift block: isometric cube */}
      <path d="M13 0 L26 7 L13 14 L0 7 Z" fill="#BEE9CB" />
      <path d="M0 7 L13 14 L13 28 L0 21 Z" fill="#1A3D2C" />
      <path d="M26 7 L13 14 L13 28 L26 21 Z" fill="#10291D" />
      {/* rig vents */}
      <path d="M3.6 10.8 L9.4 13.9 M3.6 13.9 L9.4 17" stroke="#10291D" strokeWidth="1.15" strokeLinecap="round" opacity="0.6" />
      {/* the Foreman's eye */}
      <path d="M13 4.4 L15.4 5.7 L13 7 L10.6 5.7 Z" fill="#F2CF7E" />
      {/* power ramp: rising line on the right face */}
      <path d="M15.4 25 L21.8 20.2" stroke="#F2CF7E" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="22.9" cy="19.4" r="1.7" fill="#F2CF7E" />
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
