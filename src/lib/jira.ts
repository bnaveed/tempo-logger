import { AppSettings, JiraValidateResponse } from './types';
import { formatJiraStarted } from './time';

/**
 * Creates authentication headers based on configured settings
 */
function getAuthHeaders(settings: AppSettings): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  if (settings.jiraFlavor !== 'cloud' && settings.authType === 'pat' && settings.personalAccessToken) {
    headers['Authorization'] = `Bearer ${settings.personalAccessToken.trim()}`;
  } else if ((settings.jiraFlavor === 'cloud' || settings.authType === 'basic') && (settings.username || settings.passwordOrToken)) {
    const creds = Buffer.from(
      `${settings.username.trim()}:${settings.passwordOrToken.trim()}`
    ).toString('base64');
    headers['Authorization'] = `Basic ${creds}`;
  }

  return headers;
}

/**
 * Execute a fetch with optional TLS certificate bypass for corporate internal servers
 */
async function fetchWithTls(url: string, options: RequestInit, allowInsecureTls: boolean) {
  if (allowInsecureTls) {
    const previous = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    try {
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
      return await fetch(url, options);
    } finally {
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = previous;
    }
  }
  return await fetch(url, options);
}

/**
 * Check whether the configured Jira server is reachable (with a short timeout)
 */
export async function checkJiraServerReachable(
  settings: AppSettings
): Promise<{ online: boolean; error?: string }> {
  if (!settings.jiraBaseUrl) {
    return { online: false, error: 'Jira URL is not configured' };
  }

  const cleanBaseUrl = settings.jiraBaseUrl.replace(/\/+$/, '');
  const apiVersion = settings.jiraFlavor === 'cloud' ? '3' : '2';
  const url = `${cleanBaseUrl}/rest/api/${apiVersion}/myself`;

  try {
    const headers = getAuthHeaders(settings);
    const res = await fetchWithTls(
      url,
      {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(5000),
      },
      settings.allowInsecureTls
    );

    if (res.status >= 500) {
      return { online: false, error: `Server error (${res.status})` };
    }

    return { online: true };
  } catch (err: any) {
    return { online: false, error: err.message || 'Server unreachable' };
  }
}

/**
 * Test Jira connection and authentication via /myself endpoint
 */
export async function testJiraConnection(
  settings: AppSettings
): Promise<{ success: boolean; user?: string; error?: string }> {
  if (!settings.jiraBaseUrl) {
    return { success: false, error: 'Jira URL is not configured' };
  }

  const cleanBaseUrl = settings.jiraBaseUrl.replace(/\/+$/, '');
  const apiVersion = settings.jiraFlavor === 'cloud' ? '3' : '2';
  const url = `${cleanBaseUrl}/rest/api/${apiVersion}/myself`;

  try {
    const headers = getAuthHeaders(settings);
    const res = await fetchWithTls(
      url,
      {
        method: 'GET',
        headers,
      },
      settings.allowInsecureTls
    );

    if (res.status === 200) {
      const data = await res.json();
      const user = data?.displayName || data?.emailAddress || data?.name || 'Authenticated User';
      return { success: true, user };
    } else if (res.status === 401 || res.status === 403) {
      return {
        success: false,
        error: `Authentication failed (${res.status}). Check your credentials/token.`,
      };
    } else {
      const errText = await res.text();
      return {
        success: false,
        error: `Jira error (${res.status}): ${errText.slice(0, 120)}`,
      };
    }
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error connecting to Jira' };
  }
}

/**
 * Validate a single Jira issue key against Jira Server or Cloud REST API
 */
export async function validateJiraIssueKey(
  key: string,
  settings: AppSettings
): Promise<JiraValidateResponse> {
  const cleanKey = key.trim().toUpperCase();
  if (!cleanKey) {
    return { valid: false, key: cleanKey, error: 'Empty issue key' };
  }

  if (!settings.jiraBaseUrl) {
    return { valid: false, key: cleanKey, error: 'Jira URL is not configured' };
  }

  const cleanBaseUrl = settings.jiraBaseUrl.replace(/\/+$/, '');
  const apiVersion = settings.jiraFlavor === 'cloud' ? '3' : '2';
  const url = `${cleanBaseUrl}/rest/api/${apiVersion}/issue/${encodeURIComponent(cleanKey)}?fields=summary,status`;

  try {
    const headers = getAuthHeaders(settings);
    const res = await fetchWithTls(
      url,
      {
        method: 'GET',
        headers,
      },
      settings.allowInsecureTls
    );

    if (res.status === 200) {
      const data = await res.json();
      const summary = data?.fields?.summary || 'Valid Issue';
      return { valid: true, key: cleanKey, summary };
    } else if (res.status === 404) {
      return { valid: false, key: cleanKey, error: `Issue '${cleanKey}' not found in Jira` };
    } else if (res.status === 401 || res.status === 403) {
      return { valid: false, key: cleanKey, error: `Authentication failed (${res.status}). Check credentials.` };
    } else if (res.status >= 500) {
      const errText = await res.text();
      return { valid: false, key: cleanKey, error: `Jira error (${res.status}): ${errText.slice(0, 100)}`, unreachable: true };
    } else {
      const errText = await res.text();
      return { valid: false, key: cleanKey, error: `Jira error (${res.status}): ${errText.slice(0, 100)}` };
    }
  } catch (err: any) {
    return { valid: false, key: cleanKey, error: err.message || 'Network error connecting to Jira', unreachable: true };
  }
}

/**
 * Log work to Jira Enterprise Server or Jira Cloud
 */
export async function logWorklogToJira(
  key: string,
  hours: number,
  description: string,
  dateStr: string,
  settings: AppSettings
): Promise<{ success: boolean; error?: string }> {
  const cleanKey = key.trim().toUpperCase();
  const cleanBaseUrl = settings.jiraBaseUrl.replace(/\/+$/, '');
  const apiVersion = settings.jiraFlavor === 'cloud' ? '3' : '2';
  const url = `${cleanBaseUrl}/rest/api/${apiVersion}/issue/${encodeURIComponent(cleanKey)}/worklog`;

  const timeSpentSeconds = Math.round(hours * 3600);
  if (timeSpentSeconds <= 0) {
    return { success: false, error: 'Hours worked must be greater than 0' };
  }

  const started = formatJiraStarted(dateStr, settings.timezone || 'Asia/Riyadh');

  // For Jira Cloud v3, comment is structured Atlassian Document Format (ADF)
  // For Jira Server v2, comment is a plain text string
  const commentPayload =
    settings.jiraFlavor === 'cloud'
      ? {
          type: 'doc',
          version: 1,
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: description || 'Work logged via Tempo Logger',
                },
              ],
            },
          ],
        }
      : description || 'Work logged via Tempo Logger';

  const payload = {
    timeSpentSeconds,
    started,
    comment: commentPayload,
  };

  try {
    const headers = getAuthHeaders(settings);
    const res = await fetchWithTls(
      url,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      },
      settings.allowInsecureTls
    );

    if (res.status === 201 || res.status === 200) {
      return { success: true };
    } else {
      let errorDetail = `Status ${res.status}`;
      try {
        const errJson = await res.json();
        if (errJson.errorMessages && errJson.errorMessages.length > 0) {
          errorDetail = errJson.errorMessages.join('; ');
        } else if (errJson.errors) {
          errorDetail = Object.values(errJson.errors).join('; ');
        }
      } catch {
        const text = await res.text();
        if (text) errorDetail = text.slice(0, 150);
      }
      return { success: false, error: errorDetail };
    }
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error when submitting worklog' };
  }
}
