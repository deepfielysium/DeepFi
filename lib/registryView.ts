import { ethers } from 'ethers';

export type RegistryModel = {
  id: number;
  lister: string;
  name: string;
  price: string;
  listed: boolean;
};

export type RegistryRig = {
  id: number;
  operator: string;
  label: string;
  serving: boolean;
};

export type RegistryView = {
  deployed: boolean;
  address: string | null;
  chainId: number;
  models: RegistryModel[];
  rigs: RegistryRig[];
  calls: number | null;
  operatorBps: number | null;
  minerBps: number | null;
  armed: boolean;
  read: 'ok' | 'failed';
};

export function blankRegistry(chainId: number, address: string | null): RegistryView {
  return {
    deployed: false,
    address,
    chainId,
    models: [],
    rigs: [],
    calls: null,
    operatorBps: null,
    minerBps: null,
    armed: false,
    read: 'ok',
  };
}

export function failedRegistry(chainId: number, address: string | null): RegistryView {
  return { ...blankRegistry(chainId, address), read: 'failed' };
}

export function labelOf(word: string): string {
  if (!word || word === ethers.ZeroHash) return '';
  try {
    const text = ethers.decodeBytes32String(word).replace(/\0/g, '').trim();
    if (text) return text;
  } catch { /* a raw hash stays below */ }
  return `${word.slice(0, 10)}…`;
}
