'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Re-runs the server component's data fetch on an interval — live chain reads
// without a full page reload.
export default function AutoRefresh({ interval = 15_000 }: { interval?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), interval);
    return () => clearInterval(id);
  }, [interval, router]);
  return null;
}
