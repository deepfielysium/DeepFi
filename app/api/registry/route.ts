import { NextResponse } from 'next/server';
import { fetchRegistry } from '@/lib/registry';

export const dynamic = 'force-dynamic';

export async function GET() {
  const body = await fetchRegistry();
  return NextResponse.json(body, {
    status: body.read === 'ok' ? 200 : 503,
    headers: { 'cache-control': 'no-store' },
  });
}
