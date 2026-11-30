/**
 * Utilities for Timezone and Jira timestamp conversions
 */

export interface TimezoneOption {
  value: string;
  label: string;
  offset: string;
}

export const COMMON_TIMEZONES: TimezoneOption[] = [
  { value: 'Asia/Riyadh', label: 'Saudi Arabia (KSA)', offset: 'GMT+3' },
  { value: 'Asia/Dubai', label: 'United Arab Emirates (UAE)', offset: 'GMT+4' },
  { value: 'UTC', label: 'UTC / Universal Time', offset: 'GMT+0' },
  { value: 'Europe/London', label: 'London / United Kingdom', offset: 'GMT/BST' },
  { value: 'Europe/Paris', label: 'Central European Time (CET/CEST)', offset: 'GMT+1/+2' },
  { value: 'Europe/Berlin', label: 'Germany / Berlin', offset: 'GMT+1/+2' },
  { value: 'America/New_York', label: 'US Eastern Time (New York)', offset: 'EST/EDT' },
  { value: 'America/Chicago', label: 'US Central Time (Chicago)', offset: 'CST/CDT' },
  { value: 'America/Denver', label: 'US Mountain Time (Denver)', offset: 'MST/MDT' },
  { value: 'America/Los_Angeles', label: 'US Pacific Time (Los Angeles)', offset: 'PST/PDT' },
  { value: 'Asia/Kolkata', label: 'India Standard Time (IST)', offset: 'GMT+5:30' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)', offset: 'GMT+8' },
  { value: 'Asia/Tokyo', label: 'Japan / Tokyo (JST)', offset: 'GMT+9' },
  { value: 'Australia/Sydney', label: 'Sydney / Melbourne (AEST/AEDT)', offset: 'GMT+10/+11' },
];

/**
 * Returns today's date formatted as YYYY-MM-DD in the specified timezone
 */
export function getTodayDateInTimezone(timeZone: string = 'Asia/Riyadh'): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    const fallback = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Riyadh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fallback.format(new Date());
  }
}

/**
 * Computes offset string such as "+0300" or "-0500" for a given timezone
 */
export function getTimezoneOffsetString(timeZone: string, date: Date = new Date()): string {
  try {
    const utcDate = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
    const tzDate = new Date(date.toLocaleString('en-US', { timeZone }));
    const diffMinutes = Math.round((tzDate.getTime() - utcDate.getTime()) / 60000);
    const sign = diffMinutes >= 0 ? '+' : '-';
    const absDiff = Math.abs(diffMinutes);
    const hours = String(Math.floor(absDiff / 60)).padStart(2, '0');
    const mins = String(absDiff % 60).padStart(2, '0');
    return `${sign}${hours}${mins}`;
  } catch {
    return '+0300';
  }
}

/**
 * Formats ISO-8601 string for Jira worklog 'started' field,
 * e.g. 2026-11-23T09:00:00.000+0300
 */
export function formatJiraStarted(
  dateStr: string,
  timeZone: string = 'Asia/Riyadh',
  timeStr: string = '09:00:00'
): string {
  const targetDate = new Date(`${dateStr}T12:00:00Z`);
  const offset = getTimezoneOffsetString(timeZone, targetDate);
  return `${dateStr}T${timeStr}.000${offset}`;
}

// Backwards compatibility helpers
export function getKsaTodayDate(): string {
  return getTodayDateInTimezone('Asia/Riyadh');
}

export function formatJiraKsaStarted(dateStr: string, timeStr: string = '09:00:00'): string {
  return formatJiraStarted(dateStr, 'Asia/Riyadh', timeStr);
}
