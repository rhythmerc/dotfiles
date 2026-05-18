#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const https = require('https');

const issueKey = process.argv[2];
const subcommand = process.argv[2];

// Path to Pi's auth.json
const AUTH_FILE = path.join(require('os').homedir(), '.pi', 'agent', 'auth.json');
const CONTEXT_DIR = path.join(require('os').homedir(), '.pi', 'agent', 'context');

function getJiraCredentials() {
  if (!fs.existsSync(AUTH_FILE)) {
    console.error(`Error: Could not find Pi auth file at ${AUTH_FILE}`);
    process.exit(1);
  }
  try {
    const authData = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
    const jira = authData.jira;
    if (!jira || !jira.domain || !jira.email || !jira.apiToken) {
      console.error('Error: Missing Jira credentials in ~/.pi/agent/auth.json');
      console.error('Expected format: { "jira": { "domain": "...", "email": "...", "apiToken": "..." } }');
      process.exit(1);
    }
    return jira;
  } catch (error) {
    console.error('Error parsing ~/.pi/agent/auth.json:', error.message);
    process.exit(1);
  }
}

function fetchIssue({ domain, email, apiToken }, issueKey) {
  return new Promise((resolve, reject) => {
    const url = `https://${domain}/rest/api/3/issue/${issueKey}`;
    const auth = Buffer.from(`${email}:${apiToken}`).toString('base64');

    const req = https.get(url, {
      headers: { 'Authorization': `Basic ${auth}`, 'Accept': 'application/json' }
    }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        if (res.statusCode !== 200) {
          const body = Buffer.concat(chunks).toString();
          reject(new Error(`Jira API error ${res.statusCode}: ${body}`));
          return;
        }
        resolve(JSON.parse(Buffer.concat(chunks).toString()));
      });
    });
    req.on('error', reject);
  });
}

// Recursively extract all text from Jira's nested content structure
function extractText(node) {
  if (!node) return '';
  if (node.text) return node.text;
  if (node.content) return node.content.map(child => extractText(child)).join('\n');
  return '';
}

// Recursively extract all URLs from Jira's rich text nodes (images, links, inlineCards, etc.)
function extractNodeUrls(node) {
  if (!node) return [];
  const urls = [];

  // Inline images (embedded Figma screenshots)
  if (node.type === 'inlineImage' || node.type === 'figure') {
    if (node.href) urls.push(node.href);
    if (node.src) urls.push(node.src);
    if (node.altText) { urls.push(...extractUrls(node.altText, /https?:\/\/[^\s]+/gi)); }
  }

  // Inline cards (Figma embeds, Notion links, etc.) — URL is in attrs
  if (node.type === 'inlineCard' && node.attrs && node.attrs.url) {
    urls.push(node.attrs.url);
  }

  // Hyperlinks
  if (node.type === 'link' && node.href) {
    urls.push(node.href);
  }

  // Media/attachment nodes
  if (node.mediaGroup && Array.isArray(node.mediaGroup)) {
    for (const m of node.mediaGroup) {
      if (m.href) urls.push(m.href);
      if (m.src) urls.push(m.src);
    }
  }

  // Recurse into content children
  if (node.content && Array.isArray(node.content)) {
    for (const child of node.content) {
      urls.push(...extractNodeUrls(child));
    }
  }

  // Recurse into children (for other rich text structures)
  if (node.children && Array.isArray(node.children)) {
    for (const child of node.children) {
      urls.push(...extractNodeUrls(child));
    }
  }

  return urls;
}

// Extract URLs of a given pattern from text content
function extractUrls(text, pattern) {
  const urls = [];
  let match;
  const regex = new RegExp(pattern, 'gi');
  while ((match = regex.exec(text)) !== null) {
    urls.push(match[0]);
  }
  return [...new Set(urls)]; // deduplicate
}

function organize_error(data) {
  return data && (data.errorMessages || data.errors);
}

// ── Commands ─────────────────────────────────────────────────────────────────

async function cmdFetch(args) {
  const issueKey = args[0] || process.argv[3];
  if (!issueKey) {
    console.error('Usage: node fetch_jira.js <TKEY>');
    console.error('Example: node fetch_jira.js PROJ-123');
    process.exit(1);
  }

  const { domain, email, apiToken } = getJiraCredentials();
  const data = await fetchIssue({ domain, email, apiToken }, issueKey);

  const summary = data.fields.summary;
  const status = data.fields.status.name;
  const assignee = data.fields.assignee ? data.fields.assignee.displayName : 'Unassigned';

  let description = 'No description';
  if (data.fields.description) {
    description = extractText(data.fields.description) || 'No text content';
  }

  console.log(`--- Jira Ticket: ${issueKey} ---`);
  console.log(`Summary:   ${summary}`);
  console.log(`Status:    ${status}`);
  console.log(`Assignee:  ${assignee}`);
  console.log(`Description: ${description}`);
  console.log(`----------------------------`);

  return data;
}

async function cmdSaveFigma(args) {
  const issueKey = args[0];
  if (!issueKey) {
    console.error('Usage: node fetch_jira.js save-figma <TKEY> [branch]');
    process.exit(1);
  }

  const branch = args[1] || require('child_process').execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
  const { domain, email, apiToken } = getJiraCredentials();

  // Fetch issue + all comments
  const issue = await fetchIssue({ domain, email, apiToken }, issueKey);

  // Collect all text sources
  const texts = [];
  const rawUrls = [];
  if (issue.fields.description) {
    texts.push(extractText(issue.fields.description));
    // Also walk raw nodes for embedded images/links (Figma embeds often live here)
    rawUrls.push(...extractNodeUrls(issue.fields.description));
  }

  // Get comments
  const commentEndpoint = `https://${domain}/rest/api/3/issue/${issueKey}/comment`;
  const commentAuth = Buffer.from(`${email}:${apiToken}`).toString('base64');
  const commentData = await new Promise((resolve, reject) => {
    https.get(commentEndpoint, {
      headers: { 'Authorization': `Basic ${commentAuth}`, 'Accept': 'application/json' }
    }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve(JSON.parse(Buffer.concat(chunks).toString())));
    }).on('error', reject);
  });

  for (const comment of (commentData.comments || [])) {
    if (comment.body) {
      // Comments can be rich text objects or plain strings
      if (typeof comment.body === 'object' && !Array.isArray(comment.body)) {
        texts.push(extractText(comment.body));
        rawUrls.push(...extractNodeUrls(comment.body));
      } else {
        texts.push(comment.body);
      }
    }
  }

  // Extract Figma URLs from all text
  // Node URLs (with node id as query param or path segment) take priority
  const figmaNodeRegex = /https?:\/\/(?:www\.)?figma\.com\/(file|design)\/([a-zA-Z0-9]+)(?:\/[a-zA-Z0-9-]+)?\?node-id=([a-zA-Z0-9-]+)/g;
  // File URLs (base link) — only match when not followed by more path segments
  const figmaFileRegex = /https?:\/\/(?:www\.)?figma\.com\/(file|design)\/([a-zA-Z0-9]+)(?=\s|$|"|'|`)/g;

  const allText = texts.join('\n');
  // Merge raw node URLs with text-extracted URLs
  const allFigmaUrls = [...rawUrls.filter(u => /figma\.com/.test(u)), ...extractUrls(allText, /https?:\/\/[^\s]+figma\.com[^\s]*/gi)];
  const deduped = [...new Set(allFigmaUrls)];

  const fileUrls = [];
  const seenKeys = new Set();
  let match;

  // First pass: extract node URLs (most specific)
  while ((match = figmaNodeRegex.exec(deduped.join('\n'))) !== null) {
    const key = match[2];
    const nodeId = match[3];
    const url = match[0];
    if (!seenKeys.has(nodeId)) {
      seenKeys.add(nodeId);
      fileUrls.push({ type: 'node', key, nodeId, url });
    }
  }

  // Second pass: extract base file URLs (only if not already seen via node URL)
  while ((match = figmaFileRegex.exec(deduped.join('\n'))) !== null) {
    const key = match[2];
    const url = match[0];
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      fileUrls.push({ type: 'file', key, url });
    }
  }

  if (fileUrls.length === 0) {
    console.log(`No Figma URLs found in ticket ${issueKey}.`);
    return;
  }

  // Load or create context for this branch
  const contextFile = path.join(CONTEXT_DIR, `${branch.replace(/\//g, '--')}.json`);
  let context = {};
  if (fs.existsSync(contextFile)) {
    context = JSON.parse(fs.readFileSync(contextFile, 'utf8'));
  }
  context.urls = context.urls || {};
  context.updated_at = new Date().toISOString();
  if (!context.created_at) context.created_at = context.updated_at;

  let added = 0;
  for (const f of fileUrls) {
    const name = f.type === 'node' ? `figma-${f.nodeId}` : 'figma-main';
    if (context.urls[name]) {
      console.log(`  ⚠  "${name}" already exists — skipping`);
      continue;
    }
    context.urls[name] = f.url;
    added++;
    console.log(`  ✓  Added "${name}" → ${f.url}`);
  }

  if (added === 0) {
    console.log(`  All Figma URLs already in context. No changes made.`);
  } else {
    fs.writeFileSync(contextFile, JSON.stringify(context, null, 2) + '\n');
    console.log(`\nSaved to ${contextFile}`);
  }
}

// ── CLI Router ───────────────────────────────────────────────────────────────

const commands = {
  fetch: cmdFetch,
  'save-figma': cmdSaveFigma,
};

const handler = commands[subcommand];
if (handler) {
  handler(process.argv.slice(3));
} else if (issueKey) {
  // Default: fetch the ticket
  cmdFetch([issueKey]).catch(err => { console.error('Error:', err.message); process.exit(1); });
} else {
  console.error('Usage: node fetch_jira.js <TKEY>');
  console.error('       node fetch_jira.js fetch <TKEY>');
  console.error('       node fetch_jira.js save-figma <TKEY> [branch]');
  process.exit(1);
}
