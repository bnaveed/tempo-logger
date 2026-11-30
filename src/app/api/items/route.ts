import { NextResponse } from 'next/server';
import { loadItems, saveItems } from '@/lib/storage';
import { WorkItem } from '@/lib/types';

export async function GET() {
  const items = loadItems();
  return NextResponse.json(items);
}

export async function POST(req: Request) {
  try {
    const items: WorkItem[] = await req.json();
    saveItems(items);
    return NextResponse.json({ success: true, count: items.length });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
