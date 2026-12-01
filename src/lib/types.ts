export type JiraFlavor = 'server' | 'cloud';

export interface WorkItem {
  id: string;
  hours: number | string;
  jiraKey: string;
  description: string;
  date: string; // YYYY-MM-DD
  validationStatus: 'idle' | 'validating' | 'valid' | 'invalid';
  issueSummary?: string;
  logStatus: 'idle' | 'logging' | 'success' | 'failed';
  errorMessage?: string;
  loggedAt?: string;
}

export interface AppSettings {
  jiraFlavor: JiraFlavor; // 'server' (Data Center / Enterprise) or 'cloud' (Atlassian Cloud)
  jiraBaseUrl: string; // e.g. https://jira.corporate.com or https://yourcompany.atlassian.net
  authType: 'pat' | 'basic';
  personalAccessToken: string; // Jira PAT (Server)
  username: string; // Username (Server) or Atlassian Email (Cloud)
  passwordOrToken: string; // Password (Server) or Atlassian API Token (Cloud)
  defaultJiraKey: string;
  allowInsecureTls: boolean;
  timezone: string; // IANA timezone e.g. 'Asia/Riyadh', 'UTC', 'America/New_York'
  timezoneLabel?: string; // Display label e.g. 'KSA (GMT+3)'
}

export interface JiraValidateResponse {
  valid: boolean;
  key: string;
  summary?: string;
  error?: string;
  unreachable?: boolean;
}

export interface LogResult {
  id: string;
  success: boolean;
  key: string;
  error?: string;
}
