export default function Logo({ href = '/' }: { href?: string }) {
  return (
    <a href={href} className="logo" aria-label="DeepFi home">
      <svg width="26" height="28" viewBox="0 0 26 28" aria-hidden="true">
        <path d="M13 0 L26 7 L13 14 L0 7 Z" fill="#9ED9AE" />
        <path d="M0 7 L13 14 L13 28 L0 21 Z" fill="#2C4B3B" />
        <path d="M26 7 L13 14 L13 28 L26 21 Z" fill="#163024" />
        <path d="M11 6 h4 v2 h-4 Z" fill="#F2CF7E" />
      </svg>
      <span>DeepFi</span>
    </a>
  );
}
