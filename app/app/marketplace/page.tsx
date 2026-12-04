import type { Metadata } from 'next';
import Tr from '@/components/Tr';
import { ELYSIUM } from '@/lib/chain';
import { fetchRegistry, type RegistryView } from '@/lib/registry';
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

function figure(book: RegistryView, n: number | null) {
  return book.read === 'ok' && book.deployed && n != null ? String(n) : '—';
}

export default async function MarketplacePage() {
  const book = await fetchRegistry();
  const onChain = book.read === 'ok' && book.deployed;
  const open = onChain && book.armed;
  return (
    <main
      className="wrap app-main"
      data-registry={book.read}
      data-deployed={onChain ? '1' : '0'}
      data-armed={open ? '1' : '0'}
      data-operator={open && book.operatorBps != null ? book.operatorBps : ''}
      data-miner={open && book.minerBps != null ? book.minerBps : ''}
      data-models={open ? book.models.length : ''}
      data-rigs={open ? book.rigs.length : ''}
      data-calls={open && book.calls != null ? book.calls : ''}
    >
      <div className="app-title">
        <div>
          <h1 id="market-title"><Tr k="mkt.h" /></h1>
          <p><Tr k={onChain ? (book.armed ? 'mkt.set' : 'mkt.quiet') : 'mkt.p'} /></p>
          {onChain && book.address && (
            <p className="mono"><a href={`${ELYSIUM.blockExplorers.default.url}/address/${book.address}`}>{book.address}</a></p>
          )}
        </div>
        {book.read === 'ok' && !book.deployed && <p className="epoch-pill"><span className="dot" /> <Tr k="mkt.pill" /></p>}
        {onChain && !book.armed && <p className="epoch-pill"><span className="dot" /> <Tr k="mkt.shut" /></p>}
      </div>

      <dl className="kpis">
        <div><dt><Tr k="mkt.models" /></dt><dd>{figure(book, book.models.length)}</dd></div>
        <div><dt><Tr k="mkt.rigs" /></dt><dd>{figure(book, book.rigs.length)}</dd></div>
        <div><dt><Tr k="mkt.calls" /></dt><dd>{figure(book, book.calls)}</dd></div>
      </dl>

      <section className="panel mkt-panel" aria-labelledby="market-title">
        {book.read !== 'ok' && <p className="muted"><Tr k="mkt.unread" /></p>}
        {open && (
          <dl className="kpis">
            <div><dt><Tr k="mkt.worker" /></dt><dd>{book.operatorBps != null ? `${book.operatorBps / 100}%` : '—'}</dd></div>
            <div><dt><Tr k="mkt.pool" /></dt><dd>{book.minerBps != null ? `${book.minerBps / 100}%` : '—'}</dd></div>
          </dl>
        )}
        {open && book.models.length === 0 && <p className="muted"><Tr k="mkt.none" /></p>}
        {open && book.models.length > 0 && (
          <ul className="epoch-list">
            {book.models.map((model) => (
              <li key={model.id}>
                <span>{model.name}</span>
                <span className="mono">{model.price} wNVDAx</span>
              </li>
            ))}
          </ul>
        )}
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
            <Tr k={book.read !== 'ok' ? 'mkt.wait' : open ? 'mkt.hold' : onChain ? 'mkt.shut' : 'mkt.closed'} />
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
