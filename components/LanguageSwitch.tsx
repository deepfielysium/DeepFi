'use client';

import { useEffect, useRef, useState } from 'react';
import { LANG_CHOICES, useI18n, type Lang } from '@/lib/i18n';

export default function LanguageSwitch() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = LANG_CHOICES.find((c) => c.id === lang) ?? LANG_CHOICES[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (id: Lang) => {
    setLang(id);
    setOpen(false);
  };

  return (
    <div className="lang-menu" ref={root}>
      <button
        type="button"
        className="lang-switch"
        aria-label={t('lang.label')}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
      >
        {current.short}
      </button>
      {open && (
        <ul role="listbox" aria-label={t('lang.label')}>
          {LANG_CHOICES.map((c) => (
            <li key={c.id}>
              <button type="button" role="option" aria-selected={c.id === lang} onClick={() => pick(c.id)}>
                <b>{c.label}</b>
                <small>{c.hint}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
