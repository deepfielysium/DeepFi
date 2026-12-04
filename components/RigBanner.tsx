'use client';

import { REPO, X_URL } from '@/lib/nav';
import { useI18n } from '@/lib/i18n';

export default function RigBanner() {
  const { t } = useI18n();
  return (
    <aside className="rig-banner" aria-label={t('rig.eye')}>
      <div className="rig-banner-copy">
        <p className="eyebrow on-dark">{t('rig.eye')}</p>
        <h2>{t('rig.h')} <em>{t('rig.em')}</em></h2>
        <p>{t('rig.p')}</p>
        <p className="rig-banner-spec">{t('rig.spec')}</p>
      </div>
      <nav className="rig-banner-links" aria-label="Rig announcement">
        <a href="/app/treasury">{t('nav.treasury')}</a>
        <a href="https://www.deep-fi.xyz" target="_blank" rel="noreferrer">deep-fi.xyz</a>
        <a href={X_URL} target="_blank" rel="noreferrer">X</a>
        <a href={REPO} target="_blank" rel="noreferrer">GitHub</a>
      </nav>
    </aside>
  );
}
