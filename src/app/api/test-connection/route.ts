import { NextResponse } from 'next/server';
import { testJiraConnection, validateJiraIssueKey } from '@/lib/jira';
import { AppSettings } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const settings: AppSettings = await req.json();
    const authResult = await testJiraConnection(settings);

    if (!authResult.success) {
      return NextResponse.json(authResult);
    }

    const keyToTest = settings.defaultJiraKey?.trim();
    if (keyToTest) {
      const keyResult = await validateJiraIssueKey(keyToTest, settings);
      return NextResponse.json({
        ...authResult,
        keyValidation: keyResult,
      });
    }

    return NextResponse.json(authResult);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Connection test failed' },
      { status: 500 }
    );
  }
}
