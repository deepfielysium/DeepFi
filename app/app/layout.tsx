import type { Metadata } from 'next';
import MinerProvider from '@/components/dapp/MinerProvider';
import PrivyGate from '@/components/dapp/PrivyGate';
import AppHeader from '@/components/dapp/AppHeader';
import QuantumProof from '@/components/QuantumProof';
import AppFoot from '@/components/dapp/AppFoot';

export const metadata: Metadata = {
  title: 'DeepFi App | Mine $DeepFi, earn wNVDAx',
};

// The shift page is a client component, so without this the shell is
// prerendered and the edge keeps it for a year.
export const dynamic = 'force-dynamic';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <PrivyGate>
      <MinerProvider>
        <div className="app-shell">
          <AppHeader />
          <div className="wrap app-proof">
            <QuantumProof variant="app" />
          </div>
          {children}
          <AppFoot />
        </div>
      </MinerProvider>
    </PrivyGate>
  );
}
