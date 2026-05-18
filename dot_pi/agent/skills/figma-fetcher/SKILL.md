---
name: figma-fetcher
description: Fetches design details from Figma — file structure, frames, comments, components, and text styles — using the Figma REST API. Use when you need to read design specs, verify colors/layout, check design comments, or inspect component libraries.
---

# Figma Fetcher

## Setup

This skill requires a Figma Personal Access Token, configured in Pi's `auth.json` under the `figma` key.

### Generating a Personal Access Token

1. Go to [Figma Settings > Account](https://www.figma.com/settings/account)
2. Scroll to **Personal access tokens**
3. Click **Create new token**
4. Give it a name (e.g., "Pi Agent") and set an expiry
5. Copy the token — it starts with `fat_` or `figd_`

### Configuration

Add your token to `~/.pi/agent/auth.json`:

```json
{
  "figma": {
    "personalAccessToken": "fat_xxxxxxxxxxxxxxxxxxxxxxxx"
  }
}
```

## Usage

### Full file structure (layer tree)

```bash
node scripts/fetch_figma.js file <file_key>
```

Shows the complete layer hierarchy with colors, fonts, sizes, and text content.

Example:
```bash
node scripts/fetch_figma.js file aBcDeFgHiJkLmNoPqRsTuV
```

### File summary (pages, frames, components count)

```bash
node scripts/fetch_figma.js file-detail <file_key>
```

Quick overview of a file's contents.

### Specific frame/node details

```bash
node scripts/fetch_figma.js frame <file_key> <node_id>
```

Shows layout, background color, children, and properties of a specific frame.

Example:
```bash
node scripts/fetch_figma.js frame aBcDeFgHiJkLmNoPqRsTuV i:123;1:1;2:0
```

### Design comments

```bash
node scripts/fetch_figma.js comments <file_key> [frame_id]
```

Fetches all design comments on a file or specific frame.

Example:
```bash
node scripts/fetch_figma.js comments aBcDeFgHiJkLmNoPqRsTuV
```

### Export frame as image

```bash
node scripts/fetch_figma.js export <file_key> <node_id> [format: png|svg|pdf] [scale: 1-4]
```

Returns a URL to download a rendered image of the frame.

Example:
```bash
node scripts/fetch_figma.js export aBcDeFgHiJkLmNoPqRsTuV i:123;1:1;2:0 png 2
```

### Component library

```bash
node scripts/fetch_figma.js components <file_key>
```

Lists all components and component sets with their variants.

### Text style catalog

```bash
node scripts/fetch_figma.js styles <file_key>
```

Lists all text styles with font family, weight, size, and color.

## Figma File Key & Node ID Reference

- **File key**: The long identifier in the URL after `figma.com/file/` or `figma.com/design/`
  - Example URL: `https://www.figma.com/design/aBcDeFgHiJkLmNoPqRsTuV/My-File`
  - File key: `aBcDeFgHiJkLmNoPqRsTuV`

- **Node ID**: Found by selecting a frame in Figma and looking at the URL, or via the file-detail command.
  - Example: `i:123;1:1;2:0`
