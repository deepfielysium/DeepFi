import type { Metadata } from 'next';
import { Instrument_Serif, Inter_Tight, Pixelify_Sans } from 'next/font/google';
import '@/lib/iso/iso.css';
import '@/lib/iso/theme.css';
import './globals.css';

const sans = Inter_Tight({ subsets: ['latin'], variable: '--font-sans' });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif' });
const pixel = Pixelify_Sans({ subsets: ['latin'], variable: '--font-pixel' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: 'DeepFi | Mining on Elysium',
  description:
    'Lock $DeepFi, earn wNVDAx every hour, and fund the GPU rigs that agents pay to use. Power ramps over 21 days. Every receipt is public.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${pixel.variable}`}>
      <body>{children}</body>
    </html>
  );
}
