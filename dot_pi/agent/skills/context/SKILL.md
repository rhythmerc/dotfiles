---
name: context
description: A persistent context store for URLs, notes, and tokens — both branch-scoped and repo-wide. Use to track design links, documentation, API endpoints, or any references relevant to the current branch or project. Data persists across conversations under ~/.pi/agent/context/ (branch) and .pi-context.json (repo).
---

# Context

A dual-scope context store for tracking URLs, notes, and tokens across conversations:

- **Branch-scoped** — per-branch data under `~/.pi/agent/context/<branch>.json`
- **Repo-wide** — project-level data in `.pi-context.json` at the repo root

Use branch-scoped for things tied to a specific feature. Use repo-wide for shared references (design systems, API docs, component libraries) that span multiple branches.

## Storage

Files live in `~/.pi/agent/context/`, one per branch (branch `/` replaced with `--`).

```
~/.pi/agent/context/
├── horizon--123-login-redesign.json
├── horizon--456-api-refactor.json
└── ...
```

## Usage

### Initialize a branch's context

```bash
node scripts/context.js init <branch>
```

Example:
```bash
node scripts/context.js init horizon-123-login-redesign
```

### Add a URL reference

```bash
node scripts/context.js add <branch> <name> <url>
```

Example:
```bash
node scripts/context.js add horizon-123-login-redesign figma-main https://figma.com/file/abc123/Main-Design
node scripts/context.js add horizon-123-login-redesign figma-mobile https://figma.com/file/abc123/Mobile-Design
```

### List all URLs for a branch

```bash
node scripts/context.js list <branch>
```

### Get a specific URL (prints to stdout)

```bash
node scripts/context.js get <branch> <name>
```

### Remove a URL

```bash
node scripts/context.js rm <branch> <name>
```

### Show full context (URLs, notes, tokens)

```bash
node scripts/context.js show <branch>
```

### Set a note or token

```bash
node scripts/context.js set <branch> <notes|tokens> <name> <value>
```

Examples:
```bash
node scripts/context.js set horizon-123-login-redesign notes primary-color "#1A73E8"
node scripts/context.js set horizon-123-login-redesign notes design-system-v3 "Migrate to v3 tokens by Q3"
node scripts/context.js set horizon-123-login-redesign tokens spacing-base 8
```

### Delete a note or token

```bash
node scripts/context.js del <branch> <notes|tokens> <name>
```

### List all context files

```bash
node scripts/context.js paths
```

## Tips

- **Name URLs descriptively**: `figma-main`, `figma-mobile`, `figma-spec`, `api-docs`, `staging`, etc.
- **Use `show`** to get the full picture before starting implementation work.
- **Use `get`** when you need just one URL (e.g., to paste into a browser or share).
- **Branch names with `/`** are sanitized automatically (e.g., `feature/HORIZON-123` → `feature--HORIZON-123`).

## Repo-Wide Context

For references that span the entire project (design system docs, component library, shared API specs), use repo-wide commands instead. Data is stored in `.pi-context.json` at the repo root.

### Initialize repo context

```bash
node scripts/context.js repo-init
```

### Add a URL reference

```bash
node scripts/context.js repo-add <name> <url>
```

Example:
```bash
node scripts/context.js repo-add figma-design-system https://figma.com/file/abc123/Design-System
node scripts/context.js repo-add api-spec https://api-docs.example.com/v2
node scripts/context.js repo-add storybook https://storybook.example.com
```

### List, get, remove repo URLs

```bash
node scripts/context.js repo-list
node scripts/context.js repo-get <name>
node scripts/context.js repo-rm <name>
```

### Show full repo context

```bash
node scripts/context.js repo-show
```

### Set notes and tokens repo-wide

```bash
node scripts/context.js repo-set notes primary-color "#1A73E8"
node scripts/context.js repo-set tokens spacing-base 8
```

### Delete repo notes/tokens

```bash
node scripts/context.js repo-del notes primary-color
```

### Tips

- Use `repo-add` for shared references (design systems, API docs, component libraries)
- Use `repo-set` for project-level notes (e.g., brand colors, spacing tokens, env URLs)
- `paths` now shows both branch files and the repo context file
