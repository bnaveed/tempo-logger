'use client';

import React, { useState } from 'react';
import { AppSettings } from '@/lib/types';
import { COMMON_TIMEZONES } from '@/lib/time';
import { X, Check, AlertCircle, Loader2, ShieldAlert, Server, Cloud, Globe } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSave: (updated: AppSettings) => Promise<void>;
}

export default function SettingsModal({
  isOpen,
  onClose,
  settings: initialSettings,
  onSave,
}: SettingsModalProps) {
  const [form, setForm] = useState<AppSettings>({
    ...initialSettings,
    jiraFlavor: initialSettings.jiraFlavor || 'server',
    timezone: initialSettings.timezone || 'Asia/Riyadh',
    timezoneLabel: initialSettings.timezoneLabel || 'Saudi Arabia (KSA / GMT+3)',
  });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: 'idle' | 'success' | 'error';
    message?: string;
  }>({ status: 'idle' });

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult({ status: 'idle' });
    try {
      const keyToTest = form.defaultJiraKey || 'TEST-1';
      // Temporarily save to backend so validate-key uses current inputs
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      const res = await fetch('/api/validate-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: keyToTest }),
      });
      const data = await res.json();

      if (data.valid) {
        setTestResult({
          status: 'success',
          message: `Connected successfully! Key '${keyToTest}' validated: "${data.summary}"`,
        });
      } else {
        if (data.error && data.error.includes('not found in Jira')) {
          setTestResult({
            status: 'success',
            message: `Connected to Jira successfully! (Note: sample key '${keyToTest}' does not exist, but authentication reached Jira).`,
          });
        } else {
          setTestResult({
            status: 'error',
            message: data.error || 'Connection failed.',
          });
        }
      }
    } catch (err: any) {
      setTestResult({
        status: 'error',
        message: err.message || 'Network request failed',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-xl bg-white shadow-2xl border border-slate-200 my-8">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Jira & Tempo Configuration</h2>
            <p className="text-xs text-slate-500">Configure connection, timezone, and defaults</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Jira Environment Flavor */}
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1.5">
              Jira Platform / Flavor
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    jiraFlavor: 'server',
                    authType: 'pat',
                    jiraBaseUrl: form.jiraBaseUrl.includes('atlassian.net')
                      ? 'https://jira.corporate.local'
                      : form.jiraBaseUrl,
                  })
                }
                className={`py-2 px-3 text-xs font-medium rounded-lg border text-center transition flex items-center justify-center gap-1.5 ${
                  form.jiraFlavor === 'server'
                    ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Server className="h-3.5 w-3.5" />
                Enterprise Server / DC
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    jiraFlavor: 'cloud',
                    authType: 'basic',
                    jiraBaseUrl: form.jiraBaseUrl.includes('corporate.local')
                      ? 'https://your-company.atlassian.net'
                      : form.jiraBaseUrl,
                  })
                }
                className={`py-2 px-3 text-xs font-medium rounded-lg border text-center transition flex items-center justify-center gap-1.5 ${
                  form.jiraFlavor === 'cloud'
                    ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                Jira / Tempo Cloud
              </button>
            </div>
          </div>

          {/* Timezone Selection */}
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
              Timezone
            </label>
            <div className="relative">
              <select
                value={form.timezone || 'Asia/Riyadh'}
                onChange={(e) => {
                  const selected = COMMON_TIMEZONES.find((tz) => tz.value === e.target.value);
                  setForm({
                    ...form,
                    timezone: e.target.value,
                    timezoneLabel: selected ? `${selected.label} (${selected.offset})` : e.target.value,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label} ({tz.offset})
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Selected timezone will be displayed in header and used for worklog dates and timestamps.
            </p>
          </div>

          {/* Jira Base URL */}
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
              {form.jiraFlavor === 'cloud' ? 'Jira Cloud Base URL' : 'Jira Server Base URL'}
            </label>
            <input
              type="url"
              required
              value={form.jiraBaseUrl}
              onChange={(e) => setForm({ ...form, jiraBaseUrl: e.target.value })}
              placeholder={
                form.jiraFlavor === 'cloud'
                  ? 'https://your-company.atlassian.net'
                  : 'https://jira.corporate.com'
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {form.jiraFlavor === 'cloud'
                ? 'Your Atlassian Cloud URL (e.g. https://your-domain.atlassian.net)'
                : 'The internal enterprise URL of your Jira Server or Data Center instance.'}
            </p>
          </div>

          {/* Authentication Section */}
          {form.jiraFlavor === 'server' ? (
            <>
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
                  Server Authentication Method
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, authType: 'pat' })}
                    className={`py-2 px-3 text-xs font-medium rounded-lg border text-center transition ${
                      form.authType === 'pat'
                        ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Personal Access Token (PAT)
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, authType: 'basic' })}
                    className={`py-2 px-3 text-xs font-medium rounded-lg border text-center transition ${
                      form.authType === 'basic'
                        ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Basic Auth (User / Pass)
                  </button>
                </div>
              </div>

              {form.authType === 'pat' ? (
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
                    Personal Access Token (PAT)
                  </label>
                  <input
                    type="password"
                    value={form.personalAccessToken}
                    onChange={(e) => setForm({ ...form, personalAccessToken: e.target.value })}
                    placeholder="Bearer token from Jira Profile > Personal Access Tokens"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                      placeholder="corp.username"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
                      Password or Token
                    </label>
                    <input
                      type="password"
                      value={form.passwordOrToken}
                      onChange={(e) => setForm({ ...form, passwordOrToken: e.target.value })}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
                  Atlassian Account Email
                </label>
                <input
                  type="email"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value, authType: 'basic' })}
                  placeholder="your.email@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
                  Atlassian API Token
                </label>
                <input
                  type="password"
                  value={form.passwordOrToken}
                  onChange={(e) => setForm({ ...form, passwordOrToken: e.target.value, authType: 'basic' })}
                  placeholder="API Token generated from Atlassian Account"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Generate from Atlassian Account Settings &gt; Security &gt; API tokens.
                </p>
              </div>
            </div>
          )}

          {/* Default Jira Reference Key */}
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 mb-1">
              Default Jira Reference Key
            </label>
            <input
              type="text"
              required
              value={form.defaultJiraKey}
              onChange={(e) => setForm({ ...form, defaultJiraKey: e.target.value.toUpperCase() })}
              placeholder="e.g. BAU-101 or INTERNAL-42"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 font-mono font-medium focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Every newly added work item will auto-populate with this key.
            </p>
          </div>

          {/* Corporate TLS Bypass */}
          <div className="flex items-center justify-between rounded-lg bg-amber-50/70 p-3 border border-amber-200/60">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <span className="text-xs font-medium text-slate-800">
                  Allow Internal / Self-Signed TLS Certificates
                </span>
                <p className="text-[11px] text-slate-500">
                  Enable if internal corporate Jira uses custom CA certs that cause SSL errors.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              id="allowInsecureTls"
              checked={form.allowInsecureTls}
              onChange={(e) => setForm({ ...form, allowInsecureTls: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
          </div>

          {/* Test Status feedback */}
          {testResult.status !== 'idle' && (
            <div
              className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
                testResult.status === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {testResult.status === 'success' ? (
                <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 break-words">{testResult.message}</div>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Test Connection
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 shadow-sm disabled:opacity-50 transition"
              >
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
