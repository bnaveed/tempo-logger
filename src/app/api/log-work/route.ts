import { NextResponse } from 'next/server';
import { loadItems, saveItems, loadSettings } from '@/lib/storage';
import { logWorklogToJira } from '@/lib/jira';
import { LogResult, WorkItem } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const targetItemIds: string[] | undefined = body.itemIds;

    const settings = loadSettings();
    const items = loadItems();

    const results: LogResult[] = [];
    const updatedItems: WorkItem[] = [];

    for (const item of items) {
      // If target IDs specified, only log those; otherwise log all not yet logged
      const shouldLog = targetItemIds
        ? targetItemIds.includes(item.id)
        : item.logStatus !== 'success';

      if (!shouldLog) {
        updatedItems.push(item);
        continue;
      }

      const hoursNum = parseFloat(String(item.hours));
      if (isNaN(hoursNum) || hoursNum <= 0) {
        item.logStatus = 'failed';
        item.errorMessage = 'Hours must be a positive number';
        results.push({ id: item.id, success: false, key: item.jiraKey, error: item.errorMessage });
        updatedItems.push(item);
        continue;
      }

      if (!item.jiraKey || !item.jiraKey.trim()) {
        item.logStatus = 'failed';
        item.errorMessage = 'Jira reference key is missing';
        results.push({ id: item.id, success: false, key: '', error: item.errorMessage });
        updatedItems.push(item);
        continue;
      }

      // Mark as logging
      item.logStatus = 'logging';

      const res = await logWorklogToJira(
        item.jiraKey,
        hoursNum,
        item.description,
        item.date,
        settings
      );

      if (res.success) {
        item.logStatus = 'success';
        item.errorMessage = undefined;
        item.loggedAt = new Date().toISOString();
        results.push({ id: item.id, success: true, key: item.jiraKey });
      } else {
        item.logStatus = 'failed';
        item.errorMessage = res.error || 'Failed to log worklog';
        results.push({ id: item.id, success: false, key: item.jiraKey, error: item.errorMessage });
      }

      updatedItems.push(item);
    }

    saveItems(updatedItems);

    return NextResponse.json({
      success: true,
      results,
      items: updatedItems,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
