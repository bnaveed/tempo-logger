import { NextResponse } from 'next/server';
import { loadSettings, saveSettings } from '@/lib/storage';
import { AppSettings } from '@/lib/types';

export async function GET() {
  const settings = loadSettings();
  return NextResponse.json(settings);
}

export async function POST(req: Request) {
  try {
    const body: AppSettings = await req.json();
    saveSettings(body);
    return NextResponse.json({ success: true, settings: body });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
