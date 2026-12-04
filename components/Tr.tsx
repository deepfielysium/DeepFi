'use client';

import { useI18n, type Key } from '@/lib/i18n';

export default function Tr({ k, vars }: { k: Key; vars?: Record<string, string | number> }) {
  const { t } = useI18n();
  return t(k, vars);
}
