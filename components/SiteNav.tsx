import Logo from './Logo';
import { NAV, NAV_HREF } from '@/lib/nav';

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
      <a href="/app" className="btn-nav">Launch app</a>
      <details className="nav-menu">
        <summary aria-label="Open menu">Menu</summary>
        <ul>
          {NAV.map((n) => (
            <li key={n}>
              <a href={NAV_HREF[n]}>{n}</a>
            </li>
          ))}
        </ul>
      </details>
    </nav>
  );
}
