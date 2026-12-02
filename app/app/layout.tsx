import type { Metadata } from 'next';
import MinerProvider from '@/components/dapp/MinerProvider';
import AppHeader from '@/components/dapp/AppHeader';

export const metadata: Metadata = {
  title: 'DeepFi App | Mine $DeepFi, earn NVDA',
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <MinerProvider>
      <div className="app-shell">
        <AppHeader />
        {children}
        <footer className="app-foot wrap">
          <p>The Foreman prepares transactions. Your wallet signs every one.</p>
          <p>Rewards depend on trading volume. Not investment advice.</p>
        </footer>
      </div>
    </MinerProvider>
  );
}
