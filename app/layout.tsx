import type { Metadata } from 'next';
import { Hanken_Grotesk, Pixelify_Sans } from 'next/font/google';
import '@/lib/iso/iso.css';
import '@/lib/iso/theme.css';
import './globals.css';

const sans = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-sans' });
const pixel = Pixelify_Sans({ subsets: ['latin'], variable: '--font-pixel' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: 'DeepFi | Mining on Elysium',
  description:
    'Lock $DeepFi, earn wNVDAx every hour, and fund the GPU rigs that agents pay to use. Power ramps over 21 days. Every receipt is public.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${pixel.variable}`}>
      <body>{children}</body>
    </html>
  );
}
