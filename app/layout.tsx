import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Instrument_Serif, Inter_Tight, JetBrains_Mono } from 'next/font/google';
import '@/lib/iso/iso.css';
import '@/lib/iso/theme.css';
import './globals.css';
import { LanguageProvider, type Lang } from '@/lib/i18n';

const sans = Inter_Tight({ subsets: ['latin'], variable: '--font-sans' });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif' });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-mono' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: 'DeepFi | Mining on Elysium',
  description:
    'The internet has money. It still needs compute. Earn wNVDAx every hour with $DeepFi. A quantum vault is already on chain.',
};

const HTML_LANG: Record<Lang, string> = {
  en: 'en',
  'zh-Hans': 'zh-Hans',
  'zh-Hant': 'zh-Hant',
  'zh-HK': 'zh-Hant-HK',
};

function initialLang(value: string | undefined): Lang {
  if (value === 'zh-Hans' || value === 'zh-Hant' || value === 'zh-HK') return value;
  return 'en';
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const saved = initialLang((await cookies()).get('deepfi.lang')?.value);
  return (
    <html lang={HTML_LANG[saved]} className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body><LanguageProvider initial={saved}>{children}</LanguageProvider></body>
    </html>
  );
}
