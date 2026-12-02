import type { Metadata } from 'next';
import { Hanken_Grotesk, Pixelify_Sans } from 'next/font/google';
import '@/lib/iso/iso.css';
import '@/lib/iso/theme.css';
import './globals.css';

const sans = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-sans' });
const pixel = Pixelify_Sans({ subsets: ['latin'], variable: '--font-pixel' });

export const metadata: Metadata = {
  title: 'DeepFi | Mine with an AI foreman',
  description:
    'Lock $DPFI on Robinhood Chain, build mining power over 21 days, earn hourly NVDA rewards. The Foreman agent runs epochs, plans claims and reports the treasury.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${pixel.variable}`}>
      <body>{children}</body>
    </html>
  );
}
