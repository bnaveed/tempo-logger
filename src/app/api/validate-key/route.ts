import { NextResponse } from 'next/server';
import { loadSettings } from '@/lib/storage';
import { validateJiraIssueKey } from '@/lib/jira';

export async function POST(req: Request) {
  try {
    const { key } = await req.json();
    if (!key) {
      return NextResponse.json({ valid: false, error: 'Key is required' }, { status: 400 });
    }

    const settings = loadSettings();
    const result = await validateJiraIssueKey(key, settings);
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { valid: false, key: '', error: err.message || 'Validation request failed' },
      { status: 500 }
    );
  }
}
