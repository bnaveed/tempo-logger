import fs from 'fs';
import path from 'path';
import { AppSettings, WorkItem } from './types';

const DATA_DIR = path.join(process.cwd(), 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const ITEMS_FILE = path.join(DATA_DIR, 'items.json');

const DEFAULT_SETTINGS: AppSettings = {
  jiraFlavor: 'server',
  jiraBaseUrl: 'https://jira.corporate.local',
  authType: 'pat',
  personalAccessToken: '',
  username: '',
  passwordOrToken: '',
  defaultJiraKey: 'DEV-101',
  allowInsecureTls: false,
  timezone: 'UTC',
  timezoneLabel: 'UTC / Universal Time (GMT+0)',
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadSettings(): AppSettings {
  ensureDataDir();
  if (!fs.existsSync(SETTINGS_FILE)) {
    saveSettings(DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  }
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (err) {
    console.error('Failed to read settings file, returning defaults:', err);
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  ensureDataDir();
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
}

export function loadItems(): WorkItem[] {
  ensureDataDir();
  if (!fs.existsSync(ITEMS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(ITEMS_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to read items file:', err);
    return [];
  }
}

export function saveItems(items: WorkItem[]): void {
  ensureDataDir();
  fs.writeFileSync(ITEMS_FILE, JSON.stringify(items, null, 2), 'utf-8');
}
