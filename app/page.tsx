import HomeView from '@/components/HomeView';
import { fetchNetwork } from '@/lib/chain';
import { fetchRegistry } from '@/lib/registry';
import { MINING_ADDRESS } from '@/lib/contracts';
import { simLatestEpoch, simShiftLog, simStats } from '@/lib/sim';
import { fetchLatestEpoch, fetchShiftLog, fetchStats, type ShiftRow, type Stat } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [realStats, realLatest, realShift, realNet, registry] = await Promise.all([
    fetchStats().catch(() => [] as Stat[]),
    fetchLatestEpoch().catch(() => null),
    fetchShiftLog().catch(() => [] as ShiftRow[]),
    fetchNetwork().catch(() => null),
    fetchRegistry(),
  ]);
  const sim = !MINING_ADDRESS;
  return (
    <HomeView
      sim={sim}
      stats={sim ? simStats() : realStats}
      latest={sim ? simLatestEpoch() : realLatest}
      shift={sim ? simShiftLog() : realShift}
      net={realNet}
      market={{
        read: registry.read,
        deployed: registry.deployed,
        armed: registry.armed,
        address: registry.address,
        models: registry.models.length,
        rigs: registry.rigs.length,
        calls: registry.calls,
        operatorBps: registry.operatorBps,
        minerBps: registry.minerBps,
      }}
    />
  );
}
