export const REPO = 'https://github.com/deepfielysium/DeepFi';
export const X_URL = 'https://x.com/DeepFi_Elysium';

export const SOCIAL = [
  { label: 'X', href: X_URL },
  { label: 'GitHub', href: REPO },
] as const;

export const NAV = ['Protocol', 'Mining', 'Foreman', 'Docs', 'Transparency'] as const;

export const NAV_HREF: Record<string, string> = {
  Protocol: '/#protocol',
  Mining: '/app',
  Foreman: '/#foreman',
  Docs: '/docs',
  Transparency: '/app/treasury',
};

export const FOOTER: Record<string, { label: string; href?: string }[]> = {
  Protocol: [
    { label: 'Mining', href: '/app' },
    { label: 'Foreman agent', href: '/#foreman' },
    { label: 'Tokenomics', href: '/app/treasury' },
    { label: 'Roadmap', href: '/app/treasury' },
  ],
  Developers: [
    { label: 'Source', href: REPO },
    { label: 'Contracts', href: `${REPO}/tree/main/contracts` },
    { label: 'Montra docs', href: 'https://montramarkets.xyz/docs' },
    { label: 'Elysium explorer', href: 'https://elysium.kinetiq.xyz' },
  ],
  Transparency: [
    { label: 'Treasury', href: '/app/treasury' },
    { label: 'Burns', href: '/app/treasury#burn' },
    { label: 'Epoch receipts', href: '/app/treasury' },
    { label: 'Contract tests', href: `${REPO}/tree/main/test` },
  ],
  Ecosystem: [
    { label: 'Montra', href: 'https://montramarkets.xyz' },
    { label: 'Elysium', href: 'https://elysium.kinetiq.xyz' },
  ],
  Community: [
    { label: 'X', href: X_URL },
    { label: 'Telegram' },
    { label: 'GitHub', href: REPO },
    { label: 'Blog' },
  ],
};
