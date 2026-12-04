'use client';

import { useRef } from 'react';
import IsoArt from './IsoArt';
import type { Model } from './IsoArt';
import { useI18n } from '@/lib/i18n';

type Update = { title: string; model: Model; href: string };

export default function UpdatesRail({ items }: { items: Update[] }) {
  const { t } = useI18n();
  const rail = useRef<HTMLDivElement>(null);
  const move = (dir: number) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <div className="updates">
      <div className="updates-head">
        <h2>{t('upd.h')}</h2>
        <div className="updates-nav">
          <button type="button" onClick={() => move(-1)} aria-label={t('upd.prev')}>
            <Arrow dir="left" />
          </button>
          <button type="button" onClick={() => move(1)} aria-label={t('upd.next')}>
            <Arrow dir="right" />
          </button>
        </div>
      </div>
      <div className="updates-rail" ref={rail}>
        {items.map((u) => (
          <a key={u.title} href={u.href} className="update-card">
            <span className="update-art">
              <IsoArt model={u.model} box={96} />
            </span>
            <span className="update-body">
              <span className="update-title">{u.title}</span>
              <span className="link-arrow">{t('upd.more')}</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}

export function Arrow({ dir = 'right' }: { dir?: 'left' | 'right' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" style={dir === 'left' ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M2 7h10M8 3l4 4-4 4" />
    </svg>
  );
}
