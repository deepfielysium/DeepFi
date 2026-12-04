import type { Metadata } from 'next';
import Tr from '@/components/Tr';
import type { Key } from '@/lib/i18n';

export const metadata: Metadata = { title: 'DeepFi App | Marketplace' };
export const dynamic = 'force-dynamic';

const CONTRACT = 'https://github.com/deepfielysium/DeepFi/blob/main/contracts/AgentRegistry.sol';

const STEPS: [Key, Key, Key][] = [
  ['mkt.s1', 'mkt.s1t', 'mkt.s1b'],
  ['mkt.s2', 'mkt.s2t', 'mkt.s2b'],
  ['mkt.s3', 'mkt.s3t', 'mkt.s3b'],
  ['mkt.s4', 'mkt.s4t', 'mkt.s4b'],
];

export default function MarketplacePage() {
  return (
    <main className="wrap app-main">
      <div className="app-title">
        <div>
          <h1 id="market-title"><Tr k="mkt.h" /></h1>
          <p><Tr k="mkt.p" /></p>
        </div>
        <p className="epoch-pill"><span className="dot" /> <Tr k="mkt.pill" /></p>
      </div>

      <section className="panel mkt-panel" aria-labelledby="market-title">
        <ol className="frame-steps">
          {STEPS.map(([state, title, body]) => (
            <li key={state}>
              <span className="eyebrow"><Tr k={state} /></span>
              <b><Tr k={title} /></b>
              <p className="muted"><Tr k={body} /></p>
            </li>
          ))}
        </ol>
        <div className="mkt-actions">
          <button type="button" className="btn-solid" disabled>
            <Tr k="mkt.closed" />
          </button>
          <a className="btn-line" href={CONTRACT}>
            <Tr k="mkt.read" />
          </a>
        </div>
        <p className="muted"><Tr k="mkt.note" /></p>
      </section>
    </main>
  );
}
