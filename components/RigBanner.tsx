import { REPO, X_URL } from '@/lib/nav';

export default function RigBanner() {
  return (
    <aside className="rig-banner" aria-label="First inference rig">
      <div className="rig-banner-copy">
        <p className="eyebrow on-dark">First rig</p>
        <h2>The first DeepFi rig is an <em>inference workstation.</em></h2>
        <p>Callers pay in wNVDAx. Revenue returns to miners. The invoice is published the day the machine is purchased.</p>
        <p className="rig-banner-spec">One 32GB card · about $11,000–$14,500 · ordered when funded</p>
      </div>
      <nav className="rig-banner-links" aria-label="Rig announcement">
        <a href="/app/treasury">Treasury</a>
        <a href="https://www.deep-fi.xyz" target="_blank" rel="noreferrer">deep-fi.xyz</a>
        <a href={X_URL} target="_blank" rel="noreferrer">X</a>
        <a href={REPO} target="_blank" rel="noreferrer">GitHub</a>
      </nav>
    </aside>
  );
}
