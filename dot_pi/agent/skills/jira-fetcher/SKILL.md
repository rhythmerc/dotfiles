---
name: jira-fetcher
description: Fetches details of a Jira ticket (e.g., PROJ-123) using the Jira REST API. Use when you need information about a specific Jira issue like summary, status, description, or assignee. Also supports extracting and saving Figma URLs from tickets to the context store.
---

# Jira Fetcher

## Setup

This skill requires Jira credentials to be configured in Pi's `auth.json` under the `jira` key.

### Configuration

Add your credentials to `~/.pi/agent/auth.json`:

```json
{
  "jira": {
    "domain": "your-company.atlassian.net",
    "email": "your-email@example.com",
    "apiToken": "your-api-token"
  }
}
```

## Usage

### Fetch a ticket

```bash
node scripts/fetch_jira.js <TKEY>
```

Example:
```bash
node scripts/fetch_jira.js PROJ-123
```

Outputs the ticket's summary, status, assignee, and description.

### Save Figma URLs from a ticket to context

```bash
node scripts/fetch_jira.js save-figma <TKEY> [branch]
```

Example:
```bash
node scripts/fetch_jira.js save-figma PROJ-123
```

Scans the ticket's description and all comments for Figma URLs, then adds them to the branch-scoped context store (`~/.pi/agent/context/<branch>.json`). If no branch is provided, it uses the current git branch.

The first Figma file URL is saved as `figma-main`; additional Figma file URLs are saved as `figma-<node_id>`.
