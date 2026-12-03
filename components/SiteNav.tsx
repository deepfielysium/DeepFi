import Logo from './Logo';
import { NAV, NAV_HREF, SOCIAL } from '@/lib/nav';

export default function SiteNav() {
  return (
    <nav className="nav wrap" aria-label="Main">
      <Logo />
      <ul className="nav-links">
        {NAV.map((n) => (
          <li key={n}>
            <a href={NAV_HREF[n]}>{n}</a>
          </li>
        ))}
      </ul>
      <ul className="nav-social">
        {SOCIAL.map((s) => (
          <li key={s.label}>
            <a href={s.href} target="_blank" rel="noreferrer">{s.label}</a>
          </li>
        ))}
      </ul>
      <a href="/app" className="btn-nav">Launch app</a>
      <details className="nav-menu">
        <summary aria-label="Open menu">Menu</summary>
        <ul>
          {NAV.map((n) => (
            <li key={n}>
              <a href={NAV_HREF[n]}>{n}</a>
            </li>
          ))}
          {SOCIAL.map((s) => (
            <li key={s.label}>
              <a href={s.href} target="_blank" rel="noreferrer">{s.label}</a>
            </li>
          ))}
        </ul>
      </details>
    </nav>
  );
}
