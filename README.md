# Tempo Logger (Enterprise & Cloud Jira Worklog)

A fast, lightweight, and modern local web application for capturing ongoing daily work and logging it directly to your **Tempo / Jira Enterprise Server (Data Center)** or **Jira / Tempo Cloud**.

![Tempo Logger Main UI](docs/screenshot-main.png)

---

## Key Features

1. **Quick Data Entry:**
   - **Hours Worked:** Numeric input with decimal support (e.g. `1.5`, `2`, `0.75`).
   - **Single Jira Reference Key:** Pre-populated automatically with your configured default key (e.g. `PROJ-101`).
   - **Background Key Validation:** Automatically validates keys against Jira Server or Cloud in the background. Valid keys show a green checkmark and issue summary title; non-existent keys display a **distinct red border and error tooltip**.
   - **Work Description:** Text description attached to each entry.
   - **Configurable Timezone:** Select your local timezone (e.g. UTC, US Eastern/Pacific, Europe, etc.). Dates and Jira worklog timestamps automatically reflect this timezone.
2. **Explicit Sequential Submission & Live Tick Marks:**
   - Work items are **only logged upon clicking "Log to Tempo"**.
   - Items are submitted **one by one**, displaying a **live green tick mark (`Logged ✓`)** and locking each row immediately upon success.
   - Any failed row displays a red badge with the exact Jira error response.
3. **Pending Hours by Date:**
   - Clean subtotal beneath the items showing pending unlogged hours broken down by date.
4. **Cleanup:**
   - Click **"Cleanup Logged"** to clear all successfully logged (greyed-out) rows, keeping only pending or failed items for quick adjustment.
5. **Local Persistence:**
   - Entries and settings are saved locally in `./data/` (`items.json` and `settings.json`), ensuring crash-proof persistence.
6. **Multi-Platform Jira Compatibility:**
   - **Jira Server / Data Center:** Supports Personal Access Tokens (PAT) or Basic Auth, plus self-signed TLS cert bypass.
   - **Jira / Tempo Cloud:** Supports Atlassian Account Email + API Token with ADF / v3 worklog formatting.

---

## 🚀 Running Locally (Standalone Dev / Test)

```bash
pnpm install
pnpm dev
```
Navigate to [http://localhost:3000](http://localhost:3000).

To use a different local port:
```bash
pnpm dev -- -p 4000
# or for production:
pnpm start -- -p 4000
```

---

## 🐳 Running with Docker (Ongoing Local Deployment)

To rebuild with the latest updates:
```bash
docker compose up -d --build
```
Navigate to [http://localhost:3000](http://localhost:3000).

To override the host port (default `3000`), set `PORT` in your shell or a `.env` file:
```bash
PORT=8080 docker compose up -d --build
```

---

## ⚙️ Configuration in Settings

1. Click **Settings** in the top navigation bar.
2. Select your **Jira Platform**:
   - **Enterprise Server / DC:** Enter server URL + PAT or Username/Password.
   - **Jira / Tempo Cloud:** Enter your Atlassian Cloud URL (e.g. `https://yourdomain.atlassian.net`) + Atlassian Account Email and API Token.
3. Select your **Timezone** (e.g. *US Eastern*, *Australia*, *UTC*, etc.).
4. Enter your **Default Jira Reference Key** (e.g. `DEV-101`).
5. Click **Test Connection**, then **Save Settings**.

![Jira & Tempo Configuration Modal](docs/screenshot-settings.png)

---

## 🔒 Security & Usage Note

This application is designed for **local, single-user use only** (running on `localhost` or a private machine). It has no authentication layer, and Jira credentials/tokens are stored in `./data/settings.json` and returned to the local UI via `/api/settings`. Do **not** expose this service to the public internet or untrusted networks.
