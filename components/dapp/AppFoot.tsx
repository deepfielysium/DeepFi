'use client';

import { useI18n } from '@/lib/i18n';

export default function AppFoot() {
  const { t } = useI18n();
  return (
    <footer className="app-foot wrap">
      <p>{t('app.foot1')}</p>
      <p>{t('app.foot2')}</p>
    </footer>
  );
}
