'use client';

import { useState } from 'react';

// Shows the token contract address and copies it on click.
export default function CopyCA({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard can be blocked (insecure context, permissions); the address stays visible to copy by hand.
    }
  };
  return (
    <button type="button" className="ca-btn" onClick={copy} aria-label={`Copy contract address ${address}`}>
      <span className="ca-tag">CA</span>
      <span className="mono ca-addr">{address}</span>
      <span className="ca-copy" aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}
