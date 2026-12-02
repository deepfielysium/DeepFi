import Logo from './Logo';
import { FOOTER } from '@/lib/nav';

export default function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div>
          <Logo tone="mint" />
          <p className="footer-note">The internet has money. It still needs compute.</p>
        </div>
        {Object.entries(FOOTER).map(([head, links]) => (
          <nav key={head} aria-label={head}>
            <h3>{head}</h3>
            <ul>
              {links.map((l) => (
                <li key={l.label}>
                  {l.href ? <a href={l.href}>{l.label}</a> : <span>{l.label}</span>}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="wrap footer-base">
        <p>© 2026 DeepFi. Rewards depend on trading volume. Not investment advice.</p>
        <p>Not affiliated with NVIDIA or Kinetiq.</p>
      </div>
    </footer>
  );
}
