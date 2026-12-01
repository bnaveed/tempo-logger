'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Send,
  Sparkles,
  Settings as SettingsIcon,
  CheckCircle2,
  AlertCircle,
  Clock,
  Calendar,
  Lock,
  Loader2,
  RefreshCw,
  Info,
  Globe,
  Cloud,
  Server,
  WifiOff,
} from 'lucide-react';
import { WorkItem, AppSettings } from '@/lib/types';
import { getTodayDateInTimezone } from '@/lib/time';
import SettingsModal from '@/components/SettingsModal';

const ONLINE_CHECK_INTERVAL_MS = 3 * 60 * 1000; // Check every 3 minutes

function getServerHostname(url?: string): string {
  if (!url) return 'Not configured';
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export default function HomePage() {
  const [items, setItems] = useState<WorkItem[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLogging, setIsLogging] = useState(false);
  const [logSummary, setLogSummary] = useState<{
    successCount: number;
    failedCount: number;
    lastRun?: string;
  } | null>(null);

  // Time in configured timezone for live header display
  const [currentDate, setCurrentDate] = useState<string>('');

  // Server reachability / offline mode state
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const isOnlineRef = useRef<boolean>(true);
  const [isCheckingServer, setIsCheckingServer] = useState<boolean>(false);
  const [lastServerCheck, setLastServerCheck] = useState<string | null>(null);

  // Validation debounce tracker
  const validationTimeouts = useRef<Record<string, NodeJS.Timeout>>({});

  const clearAllValidationTimeouts = useCallback(() => {
    Object.values(validationTimeouts.current).forEach((t) => clearTimeout(t));
    validationTimeouts.current = {};
  }, []);

  const checkServerStatus = useCallback(async (): Promise<boolean> => {
    setIsCheckingServer(true);
    try {
      const res = await fetch('/api/server-status', { cache: 'no-store' });
      const data = await res.json();
      const online = Boolean(data.online);
      isOnlineRef.current = online;
      setIsOnline(online);
      setLastServerCheck(new Date().toLocaleTimeString());
      if (!online) {
        clearAllValidationTimeouts();
      }
      return online;
    } catch {
      isOnlineRef.current = false;
      setIsOnline(false);
      setLastServerCheck(new Date().toLocaleTimeString());
      clearAllValidationTimeouts();
      return false;
    } finally {
      setIsCheckingServer(false);
    }
  }, [clearAllValidationTimeouts]);

  // Fetch initial data & server status
  useEffect(() => {
    async function init() {
      try {
        const [settingsRes, itemsRes, serverStatusRes] = await Promise.all([
          fetch('/api/settings'),
          fetch('/api/items'),
          fetch('/api/server-status', { cache: 'no-store' }).catch(() => null),
        ]);
        const settingsData: AppSettings = await settingsRes.json();
        const itemsData = await itemsRes.json();

        let online = false;
        if (serverStatusRes) {
          try {
            const statusData = await serverStatusRes.json();
            online = Boolean(statusData.online);
          } catch {
            online = false;
          }
        }
        isOnlineRef.current = online;
        setIsOnline(online);
        setLastServerCheck(new Date().toLocaleTimeString());

        setSettings(settingsData);
        const tz = settingsData.timezone || 'Asia/Riyadh';
        setCurrentDate(getTodayDateInTimezone(tz));

        if (Array.isArray(itemsData) && itemsData.length > 0) {
          setItems(itemsData);
        } else {
          // Pre-populate with one clean initial item with default key and current date
          const initialKey = settingsData.defaultJiraKey || 'DEV-101';
          const defaultItem: WorkItem = {
            id: crypto.randomUUID(),
            hours: 1,
            jiraKey: initialKey,
            description: '',
            date: getTodayDateInTimezone(tz),
            validationStatus: 'idle',
            logStatus: 'idle',
          };
          setItems([defaultItem]);
          if (online) {
            validateKey(defaultItem.id, initialKey);
          }
        }
      } catch (err) {
        console.error('Initialization error:', err);
      } finally {
        setIsLoading(false);
      }
    }

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic background server reachability check (every few minutes)
  useEffect(() => {
    const interval = setInterval(() => {
      checkServerStatus();
    }, ONLINE_CHECK_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [checkServerStatus]);

  // Debounced auto-save items to backend
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const persistItems = useCallback((currentItems: WorkItem[]) => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentItems),
      }).catch((e) => console.error('Failed to auto-save items:', e));
    }, 400);
  }, []);

  const validateKey = useCallback((itemId: string, key: string) => {
    // Skip key validation completely in offline mode
    if (!isOnlineRef.current) {
      return;
    }

    const cleanKey = key.trim().toUpperCase();
    if (!cleanKey) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? { ...it, validationStatus: 'invalid', errorMessage: 'Jira key cannot be empty' }
            : it
        )
      );
      return;
    }

    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? { ...it, validationStatus: 'validating', errorMessage: undefined }
          : it
      )
    );

    if (validationTimeouts.current[itemId]) {
      clearTimeout(validationTimeouts.current[itemId]);
    }

    validationTimeouts.current[itemId] = setTimeout(async () => {
      if (!isOnlineRef.current) {
        setItems((prev) =>
          prev.map((it) =>
            it.id === itemId && it.validationStatus === 'validating'
              ? { ...it, validationStatus: 'idle', errorMessage: undefined }
              : it
          )
        );
        return;
      }

      try {
        const res = await fetch('/api/validate-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: cleanKey }),
        });
        const data = await res.json();

        if (data.unreachable) {
          isOnlineRef.current = false;
          setIsOnline(false);
          setLastServerCheck(new Date().toLocaleTimeString());
          clearAllValidationTimeouts();
          setItems((prev) => {
            const updated = prev.map((it) =>
              it.id === itemId
                ? { ...it, validationStatus: 'idle' as const, issueSummary: undefined, errorMessage: undefined }
                : it
            );
            persistItems(updated);
            return updated;
          });
          return;
        }

        setItems((prev) => {
          const updated = prev.map((it) => {
            if (it.id === itemId) {
              return {
                ...it,
                validationStatus: data.valid ? ('valid' as const) : ('invalid' as const),
                issueSummary: data.summary,
                errorMessage: data.valid ? undefined : data.error || 'Invalid issue key',
              };
            }
            return it;
          });
          persistItems(updated);
          return updated;
        });
      } catch {
        isOnlineRef.current = false;
        setIsOnline(false);
        setLastServerCheck(new Date().toLocaleTimeString());
        clearAllValidationTimeouts();
        setItems((prev) =>
          prev.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  validationStatus: 'idle',
                  issueSummary: undefined,
                  errorMessage: undefined,
                }
              : it
          )
        );
      }
    }, 500);
  }, [persistItems, clearAllValidationTimeouts]);

  // Add Item
  const handleAddItem = () => {
    const defaultKey = settings?.defaultJiraKey || '';
    const tz = settings?.timezone || 'Asia/Riyadh';
    const newItem: WorkItem = {
      id: crypto.randomUUID(),
      hours: 1,
      jiraKey: defaultKey,
      description: '',
      date: getTodayDateInTimezone(tz),
      validationStatus: isOnlineRef.current ? (defaultKey ? 'idle' : 'invalid') : 'idle',
      logStatus: 'idle',
    };
    const nextItems = [...items, newItem];
    setItems(nextItems);
    persistItems(nextItems);

    if (isOnlineRef.current && defaultKey) {
      validateKey(newItem.id, defaultKey);
    }
  };

  // Remove Item
  const handleRemoveItem = (id: string) => {
    const nextItems = items.filter((it) => it.id !== id);
    setItems(nextItems);
    persistItems(nextItems);
  };

  // Update Field
  const handleUpdateItem = (
    id: string,
    field: keyof WorkItem,
    value: any
  ) => {
    const nextItems = items.map((it) => {
      if (it.id === id) {
        const updated = { ...it, [field]: value };
        if (field === 'hours' || field === 'jiraKey' || field === 'description' || field === 'date') {
          if (it.logStatus === 'failed') {
            updated.logStatus = 'idle';
            updated.errorMessage = undefined;
          }
        }
        if (field === 'jiraKey' && !isOnlineRef.current) {
          updated.validationStatus = 'idle';
          updated.issueSummary = undefined;
          updated.errorMessage = undefined;
        }
        return updated;
      }
      return it;
    });

    setItems(nextItems);
    persistItems(nextItems);

    if (field === 'jiraKey' && isOnlineRef.current) {
      validateKey(id, value);
    }
  };

  // Log All to Tempo action - posting one by one with live tick marks
  const handleLogToTempo = async () => {
    if (!isOnlineRef.current) return;
    const unloggedItems = items.filter((it) => it.logStatus !== 'success');
    if (unloggedItems.length === 0) return;

    // Check if there are invalid keys
    const invalidCount = unloggedItems.filter((it) => it.validationStatus === 'invalid').length;
    if (invalidCount > 0) {
      const proceed = window.confirm(
        `Warning: ${invalidCount} item(s) have invalid Jira keys (highlighted in red). Do you still want to proceed with logging?`
      );
      if (!proceed) return;
    }

    setIsLogging(true);
    setLogSummary(null);

    let successes = 0;
    let failures = 0;

    // Post items one by one so user sees the tick mark immediately as each item is logged
    for (const item of unloggedItems) {
      // 1. Mark this specific item as 'logging' to show active spinner
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id ? { ...it, logStatus: 'logging', errorMessage: undefined } : it
        )
      );

      try {
        const res = await fetch('/api/log-work', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemIds: [item.id] }),
        });
        const data = await res.json();
        const resItem = data.results?.find((r: any) => r.id === item.id);

        if (resItem?.success) {
          successes += 1;
          // Immediately show tick mark (success) and lock row
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? {
                    ...it,
                    logStatus: 'success',
                    errorMessage: undefined,
                    loggedAt: new Date().toISOString(),
                  }
                : it
            )
          );
        } else {
          failures += 1;
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? {
                    ...it,
                    logStatus: 'failed',
                    errorMessage: resItem?.error || 'Failed to log to Jira',
                  }
                : it
            )
          );
        }
      } catch (err: any) {
        failures += 1;
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? {
                  ...it,
                  logStatus: 'failed',
                  errorMessage: err.message || 'Network request failed',
                }
              : it
          )
        );
      }
    }

    setLogSummary({
      successCount: successes,
      failedCount: failures,
      lastRun: new Date().toLocaleTimeString(),
    });
    setIsLogging(false);
  };

  // Cleanup greyed-out (logged) items
  const handleCleanupLogged = () => {
    const remaining = items.filter((it) => it.logStatus !== 'success');
    setItems(remaining);
    persistItems(remaining);
  };

  // Save Settings
  const handleSaveSettings = async (updated: AppSettings) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    setSettings(updated);
    setCurrentDate(getTodayDateInTimezone(updated.timezone || 'Asia/Riyadh'));
    await checkServerStatus();
  };

  // Derived metrics
  const totalHours = items.reduce((sum, it) => sum + (parseFloat(String(it.hours)) || 0), 0);
  const loggedCount = items.filter((it) => it.logStatus === 'success').length;
  const unloggedCount = items.filter((it) => it.logStatus !== 'success').length;
  const invalidCount = items.filter((it) => it.validationStatus === 'invalid').length;

  // Subtotal for hours per day (only for unlogged items)
  const pendingHoursByDay = items
    .filter((it) => it.logStatus !== 'success')
    .reduce<Record<string, number>>((acc, it) => {
      const dateKey = it.date || 'Unspecified';
      const h = parseFloat(String(it.hours)) || 0;
      acc[dateKey] = (acc[dateKey] || 0) + (isNaN(h) ? 0 : h);
      return acc;
    }, {});

  const sortedPendingDays = Object.entries(pendingHoursByDay).sort(([a], [b]) => a.localeCompare(b));

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="text-sm font-medium">Loading Tempo Logger...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/70 pb-16">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-6 py-3.5 backdrop-blur shadow-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm font-bold text-lg">
              TL
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 tracking-tight">Tempo Logger</h1>
                {/* Jira Flavor Badge */}
                {settings?.jiraFlavor === 'cloud' ? (
                  <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 border border-sky-200/60 flex items-center gap-1">
                    <Cloud className="h-3 w-3" />
                    Jira / Tempo Cloud
                  </span>
                ) : (
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200/60 flex items-center gap-1">
                    <Server className="h-3 w-3" />
                    Enterprise Server / DC
                  </span>
                )}
                {/* Configured Timezone Badge */}
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200/60 flex items-center gap-1">
                  <Globe className="h-3 w-3" />
                  {settings?.timezoneLabel || settings?.timezone || 'Asia/Riyadh'} ({currentDate})
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Log work items directly to corporate Tempo / Jira
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Server endpoint quick badge (clickable for on-demand online check) */}
            <button
              type="button"
              onClick={() => checkServerStatus()}
              disabled={isCheckingServer}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition cursor-pointer disabled:cursor-wait ${
                isOnline
                  ? 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                  : 'bg-slate-100/80 text-slate-400 border border-rose-200/70 hover:bg-slate-200/60'
              }`}
              title={
                isCheckingServer
                  ? 'Checking server connection...'
                  : isOnline
                  ? `Connected to ${getServerHostname(settings?.jiraBaseUrl)} — Click to re-check${lastServerCheck ? ` (last checked ${lastServerCheck})` : ''}`
                  : `Server unreachable (Offline mode) — Click to check connection${lastServerCheck ? ` (last checked ${lastServerCheck})` : ''}`
              }
            >
              {isCheckingServer ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400 shrink-0" />
              ) : isOnline ? (
                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-rose-500 shrink-0" />
              )}
              <span>{getServerHostname(settings?.jiraBaseUrl)}</span>
            </button>

            <button
              onClick={() => setIsSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900 transition"
              title="Configure Jira Platform, Timezone & Auth"
            >
              <SettingsIcon className="h-3.5 w-3.5 text-slate-500" />
              Settings
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto max-w-7xl px-6 pt-6">
        {/* Metric Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 mb-6">
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Total Hours</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900">{totalHours.toFixed(2)} hrs</span>
              <Clock className="h-5 w-5 text-blue-500/70" />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Total Items</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900">{items.length}</span>
              <span className="text-xs text-slate-500 font-medium">rows</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Logged to Jira</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-emerald-600">{loggedCount}</span>
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Pending to Log</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-amber-600">{unloggedCount}</span>
              <span className="text-xs text-slate-400">ready</span>
            </div>
          </div>
        </div>

        {/* Action Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={handleAddItem}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 active:bg-blue-800 transition"
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>

            <button
              onClick={handleCleanupLogged}
              disabled={loggedCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
              title="Remove greyed-out, successfully logged items"
            >
              <Sparkles className="h-4 w-4 text-purple-600" />
              Cleanup Logged ({loggedCount})
            </button>
          </div>

          <div className="flex items-center gap-3">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-200">
                <WifiOff className="h-3.5 w-3.5 text-rose-500" />
                Offline mode — data entry only
              </span>
            )}

            {logSummary && (
              <span className="text-xs text-slate-600">
                Logged <strong className="text-emerald-600">{logSummary.successCount}</strong>,{' '}
                Failed <strong className="text-rose-600">{logSummary.failedCount}</strong> at{' '}
                {logSummary.lastRun}
              </span>
            )}

            <button
              onClick={handleLogToTempo}
              disabled={!isOnline || isLogging || unloggedCount === 0}
              title={
                !isOnline
                  ? 'Logging is disabled in offline mode until the server is back online'
                  : 'Log pending items to Tempo / Jira'
              }
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {isLogging ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Logging item by item...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Log to Tempo ({unloggedCount})
                </>
              )}
            </button>
          </div>
        </div>

        {/* Data Entry Grid / Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4 w-40">Date</th>
                <th className="py-3 px-4 w-28">Hours</th>
                <th className="py-3 px-4 w-48">Jira Reference Key</th>
                <th className="py-3 px-4">Work Description</th>
                <th className="py-3 px-4 w-36 text-center">Status</th>
                <th className="py-3 px-4 w-16 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <p className="text-sm font-medium">No work items entered yet.</p>
                    <p className="text-xs mt-1">Click &quot;+ Add Item&quot; above to create your first worklog entry.</p>
                  </td>
                </tr>
              ) : (
                items.map((item, index) => {
                  const isLogged = item.logStatus === 'success';
                  const isLoggingThis = item.logStatus === 'logging';
                  const isInvalid = item.validationStatus === 'invalid';
                  const isValidating = item.validationStatus === 'validating';
                  const isValidKey = item.validationStatus === 'valid';
                  const isFailed = item.logStatus === 'failed';

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isLogged
                          ? 'bg-slate-100/70 opacity-60 text-slate-400 select-none'
                          : isLoggingThis
                          ? 'bg-blue-50/40'
                          : isFailed
                          ? 'bg-rose-50/30 hover:bg-rose-50/50'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* Index / Lock icon */}
                      <td className="py-3 px-4 text-center text-xs font-mono text-slate-400">
                        {isLogged ? (
                          <Lock className="h-4 w-4 text-slate-400 mx-auto" />
                        ) : isLoggingThis ? (
                          <Loader2 className="h-4 w-4 animate-spin text-blue-600 mx-auto" />
                        ) : (
                          index + 1
                        )}
                      </td>

                      {/* Date */}
                      <td className="py-2 px-3">
                        <div className="relative">
                          <input
                            type="date"
                            disabled={isLogged || isLoggingThis}
                            value={item.date}
                            onChange={(e) => handleUpdateItem(item.id, 'date', e.target.value)}
                            className={`w-full rounded-md border py-1.5 px-2.5 text-xs text-slate-800 transition focus:outline-none ${
                              isLogged
                                ? 'border-transparent bg-transparent cursor-not-allowed'
                                : 'border-slate-200 bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                            }`}
                          />
                        </div>
                      </td>

                      {/* Hours */}
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="0.25"
                          min="0.1"
                          max="24"
                          disabled={isLogged || isLoggingThis}
                          value={item.hours}
                          onChange={(e) => handleUpdateItem(item.id, 'hours', e.target.value)}
                          placeholder="e.g. 1.5"
                          className={`w-full rounded-md border py-1.5 px-2.5 text-xs text-slate-900 font-mono font-medium focus:outline-none ${
                            isLogged
                              ? 'border-transparent bg-transparent cursor-not-allowed'
                              : 'border-slate-200 bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                          }`}
                        />
                      </td>

                      {/* Jira Key */}
                      <td className="py-2 px-3">
                        <div className="relative flex items-center">
                          <input
                            type="text"
                            disabled={isLogged || isLoggingThis}
                            value={item.jiraKey}
                            onChange={(e) =>
                              handleUpdateItem(item.id, 'jiraKey', e.target.value.toUpperCase())
                            }
                            placeholder="e.g. PROJ-101"
                            className={`w-full rounded-md border py-1.5 pr-8 pl-2.5 text-xs font-mono font-semibold uppercase tracking-wider transition focus:outline-none ${
                              isLogged
                                ? 'border-transparent bg-transparent text-slate-400 cursor-not-allowed'
                                : isInvalid
                                ? 'border-rose-400 bg-rose-50 text-rose-900 focus:border-rose-600 focus:ring-1 focus:ring-rose-500'
                                : isValidKey
                                ? 'border-emerald-300 bg-white text-slate-900 focus:border-blue-500'
                                : 'border-slate-200 bg-white text-slate-900 focus:border-blue-500'
                            }`}
                          />
                          <div className="absolute right-2.5 pointer-events-none">
                            {isValidating && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                            )}
                            {!isValidating && isInvalid && !isLogged && (
                              <span title={item.errorMessage || 'Invalid issue key'}>
                                <AlertCircle className="h-4 w-4 text-rose-500" />
                              </span>
                            )}
                            {!isValidating && isValidKey && !isLogged && (
                              <span title={item.issueSummary || 'Valid Jira issue'}>
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              </span>
                            )}
                          </div>
                        </div>

                        {isValidKey && item.issueSummary && !isLogged && (
                          <p className="mt-1 text-[10px] text-slate-400 truncate max-w-[200px]" title={item.issueSummary}>
                            {item.issueSummary}
                          </p>
                        )}
                        {isInvalid && item.errorMessage && !isLogged && (
                          <p className="mt-1 text-[10px] text-rose-600 font-medium truncate max-w-[200px]" title={item.errorMessage}>
                            {item.errorMessage}
                          </p>
                        )}
                      </td>

                      {/* Description */}
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          disabled={isLogged || isLoggingThis}
                          value={item.description}
                          onChange={(e) =>
                            handleUpdateItem(item.id, 'description', e.target.value)
                          }
                          placeholder="Describe work completed (e.g. Refactored authentication module)"
                          className={`w-full rounded-md border py-1.5 px-2.5 text-xs text-slate-800 transition focus:outline-none ${
                            isLogged
                              ? 'border-transparent bg-transparent cursor-not-allowed text-slate-400'
                              : 'border-slate-200 bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                          }`}
                        />
                      </td>

                      {/* Status */}
                      <td className="py-2 px-3 text-center">
                        {isLogged ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-semibold border border-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Logged ✓
                          </span>
                        ) : isLoggingThis ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 text-blue-800 px-2.5 py-0.5 text-[11px] font-medium border border-blue-200">
                            <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                            Logging...
                          </span>
                        ) : isFailed ? (
                          <div className="group relative inline-block">
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 cursor-help">
                              <AlertCircle className="h-3 w-3 text-rose-600" />
                              Failed ✗
                            </span>
                            {item.errorMessage && (
                              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block z-50 w-52 rounded-md bg-slate-900 p-2 text-[11px] text-white shadow-lg text-left">
                                {item.errorMessage}
                              </div>
                            )}
                          </div>
                        ) : isInvalid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                            Invalid Key
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                            Ready
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-2 px-3 text-center">
                        {isLogged ? (
                          <span className="text-slate-300 text-xs">—</span>
                        ) : (
                          <button
                            onClick={() => handleRemoveItem(item.id)}
                            disabled={isLoggingThis}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 transition"
                            title="Remove entry"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Subtotal for hours per day (only for unlogged items) */}
        <div className="mt-2.5 px-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500">
          <span className="font-medium text-slate-500 flex items-center gap-1">
            <Calendar className="h-3 w-3 text-slate-400" />
            Pending hours by date:
          </span>
          {sortedPendingDays.length > 0 ? (
            sortedPendingDays.map(([day, hours]) => (
              <span
                key={day}
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-2 py-0.5 font-mono text-slate-700 border border-slate-200 shadow-2xs"
              >
                <span className="text-slate-500">{day}:</span>
                <strong className="font-semibold text-slate-800">{hours.toFixed(2)}h</strong>
              </span>
            ))
          ) : (
            <span className="text-slate-400 italic">No unlogged items</span>
          )}
        </div>

        {/* Helpful Tips Card */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs text-slate-600 flex items-start gap-3">
          <Info className="h-4 w-4 text-blue-500 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold text-slate-800">Quick Tips & Workflow</p>
            <ul className="list-disc list-inside space-y-0.5 text-slate-500">
              <li>
                <strong>Platform & Timezone:</strong> Configured in <em>Settings</em> (supports Jira Cloud & Enterprise Server / DC).
              </li>
              <li>
                <strong>Sequential Logging:</strong> Clicking <em>Log to Tempo</em> posts items one by one, immediately ticking off and locking each successful item.
              </li>
              <li>
                <strong>Background Key Validation:</strong> Valid Jira issue keys display a green checkmark; non-existent keys display a red alert.
              </li>
              <li>
                <strong>Lock & Cleanup:</strong> Successfully logged entries are greyed out to prevent duplicate logging. Use <em>Cleanup Logged</em> to clear them.
              </li>
            </ul>
          </div>
        </div>
      </main>

      {/* Settings Modal */}
      {settings && (
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onSave={handleSaveSettings}
        />
      )}
    </div>
  );
}
