import { NextResponse } from 'next/server';
import { loadSettings } from '@/lib/storage';
import { checkJiraServerReachable } from '@/lib/jira';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const settings = loadSettings();
    const status = await checkJiraServerReachable(settings);
    return NextResponse.json({
      ...status,
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        online: false,
        error: err.message || 'Failed to check server status',
        checkedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  }
}
