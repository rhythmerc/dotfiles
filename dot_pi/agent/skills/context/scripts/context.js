#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const CONTEXT_DIR = path.join(require('os').homedir(), '.pi', 'agent', 'context');
const subcommand = process.argv[2];

function ensureDir() {
  if (!fs.existsSync(CONTEXT_DIR)) {
    fs.mkdirSync(CONTEXT_DIR, { recursive: true });
  }
}

function contextPath(branch) {
  // Sanitize branch name: replace / with --, strip unsafe chars
  const safe = branch.replace(/\//g, '--').replace(/[^a-zA-Z0-9_\-]/g, '');
  return path.join(CONTEXT_DIR, `${safe}.json`);
}

function load(branch) {
  ensureDir();
  const p = contextPath(branch);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function save(branch, data) {
  ensureDir();
  data.updated_at = new Date().toISOString();
  if (!data.created_at) data.created_at = data.updated_at;
  fs.writeFileSync(contextPath(branch), JSON.stringify(data, null, 2) + '\n');
}

// ── Commands ─────────────────────────────────────────────────────────────────

function cmdAdd(args) {
  const branch = args[0];
  const name = args[1];
  const url = args[2];
  if (!branch || !name || !url) {
    console.error('Usage: node context.js add <branch> <name> <url>');
    process.exit(1);
  }

  const data = load(branch) || {};
  data.urls = data.urls || {};
  data.urls[name] = url;
  save(branch, data);
  console.log(`Added "${name}" → ${url}`);
}

function cmdList(args) {
  const branch = args[0];
  if (!branch) {
    console.error('Usage: node context.js list <branch>');
    process.exit(1);
  }

  const data = load(branch);
  if (!data) {
    console.log(`No context for branch "${branch}".`);
    return;
  }

  const urls = data.urls || {};
  const keys = Object.keys(urls);
  if (keys.length === 0) {
    console.log(`No URLs for branch "${branch}".`);
    return;
  }

  console.log(`=== URLs for "${branch}" ===`);
  const maxName = Math.max(...keys.map(k => k.length));
  for (const name of keys) {
    const padded = name.padEnd(maxName);
    console.log(`  ${padded} → ${urls[name]}`);
  }
}

function cmdGet(args) {
  const branch = args[0];
  const name = args[1];
  if (!branch || !name) {
    console.error('Usage: node context.js get <branch> <name>');
    process.exit(1);
  }

  const data = load(branch);
  if (!data) { console.error(`No context for branch "${branch}".`); process.exit(1); }
  const url = (data.urls || {})[name];
  if (!url) { console.error(`No URL named "${name}" for branch "${branch}".`); process.exit(1); }
  console.log(url);
}

function cmdRm(args) {
  const branch = args[0];
  const name = args[1];
  if (!branch || !name) {
    console.error('Usage: node context.js rm <branch> <name>');
    process.exit(1);
  }

  const data = load(branch);
  if (!data) { console.error(`No context for branch "${branch}".`); process.exit(1); }
  if (!(data.urls || {})[name]) { console.error(`No URL named "${name}" for branch "${branch}".`); process.exit(1); }
  delete data.urls[name];
  save(branch, data);
  console.log(`Removed "${name}".`);
}

function cmdShow(args) {
  const branch = args[0];
  if (!branch) {
    console.error('Usage: node context.js show <branch>');
    process.exit(1);
  }

  const data = load(branch);
  if (!data) { console.log(`No context for branch "${branch}".`); return; }

  console.log(`=== Context for "${branch}" ===`);
  console.log(`  Created: ${data.created_at || '—'}`);
  console.log(`  Updated: ${data.updated_at || '—'}`);

  const urls = data.urls || {};
  if (Object.keys(urls).length > 0) {
    console.log(`\n--- URLs (${Object.keys(urls).length}) ---`);
    for (const [name, url] of Object.entries(urls)) {
      console.log(`  ${name}: ${url}`);
    }
  }

  if (data.notes && Object.keys(data.notes).length > 0) {
    console.log(`\n--- Notes (${Object.keys(data.notes).length}) ---`);
    for (const [name, note] of Object.entries(data.notes)) {
      const lines = String(note).split('\n');
      for (let i = 0; i < lines.length; i++) {
        console.log(`  ${name}${i === 0 ? ':' : '   '} ${lines[i]}`);
      }
    }
  }

  if (data.tokens && Object.keys(data.tokens).length > 0) {
    console.log(`\n--- Tokens (${Object.keys(data.tokens).length}) ---`);
    for (const [name, val] of Object.entries(data.tokens)) {
      console.log(`  ${name}: ${typeof val === 'object' ? JSON.stringify(val) : val}`);
    }
  }
}

function cmdSet(args) {
  const branch = args[0];
  const section = args[1];
  const name = args[2];
  const value = args.slice(3).join(' ');
  if (!branch || !section || !name || value === undefined) {
    console.error('Usage: node context.js set <branch> <notes|tokens> <name> <value>');
    process.exit(1);
  }

  if (!['notes', 'tokens'].includes(section)) {
    console.error(`Unknown section "${section}". Use "notes" or "tokens".`);
    process.exit(1);
  }

  const data = load(branch) || {};
  data[section] = data[section] || {};
  data[section][name] = value;
  save(branch, data);
  console.log(`Saved "${section}.${name}".`);
}

function cmdDel(args) {
  const branch = args[0];
  const section = args[1];
  const name = args[2];
  if (!branch || !section || !name) {
    console.error('Usage: node context.js del <branch> <notes|tokens> <name>');
    process.exit(1);
  }

  if (!['notes', 'tokens'].includes(section)) {
    console.error(`Unknown section "${section}". Use "notes" or "tokens".`);
    process.exit(1);
  }

  const data = load(branch);
  if (!data) { console.error(`No context for branch "${branch}".`); process.exit(1); }
  if (!data[section] || !data[section][name]) { console.error(`No "${section}.${name}" for branch "${branch}".`); process.exit(1); }
  delete data[section][name];
  save(branch, data);
  console.log(`Deleted "${section}.${name}".`);
}

function cmdInit(args) {
  const branch = args[0];
  if (!branch) {
    console.error('Usage: node context.js init <branch>');
    process.exit(1);
  }

  if (load(branch)) {
    console.log(`Context for "${branch}" already exists.`);
    return;
  }

  save(branch, {});
  console.log(`Initialized empty context for "${branch}".`);
}

// ── Repo-wide context ────────────────────────────────────────────────────────

function repoContextPath() {
  return path.join(process.cwd(), '.pi-context.json');
}

function loadRepo() {
  const p = repoContextPath();
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function saveRepo(data) {
  data.updated_at = new Date().toISOString();
  if (!data.created_at) data.created_at = data.updated_at;
  fs.writeFileSync(repoContextPath(), JSON.stringify(data, null, 2) + '\n');
}

function cmdRepoInit(args) {
  if (loadRepo()) {
    console.log('Repo context already exists.');
    return;
  }
  saveRepo({});
  console.log('Initialized empty repo-wide context.');
}

function cmdRepoAdd(args) {
  const name = args[0];
  const url = args[1];
  if (!name || !url) {
    console.error('Usage: node context.js repo-add <name> <url>');
    process.exit(1);
  }
  const data = loadRepo() || {};
  data.urls = data.urls || {};
  data.urls[name] = url;
  saveRepo(data);
  console.log(`Added "${name}" → ${url}`);
}

function cmdRepoList(args) {
  const data = loadRepo();
  if (!data) { console.log('No repo context initialized.'); return; }
  const urls = data.urls || {};
  const keys = Object.keys(urls);
  if (keys.length === 0) { console.log('No URLs in repo context.'); return; }
  console.log('=== Repo-wide URLs ===');
  const maxName = Math.max(...keys.map(k => k.length));
  for (const name of keys) {
    console.log(`  ${name.padEnd(maxName)} → ${urls[name]}`);
  }
}

function cmdRepoGet(args) {
  const name = args[0];
  if (!name) { console.error('Usage: node context.js repo-get <name>'); process.exit(1); }
  const data = loadRepo();
  if (!data) { console.error('No repo context initialized.'); process.exit(1); }
  const url = (data.urls || {})[name];
  if (!url) { console.error(`No URL named "${name}" in repo context.`); process.exit(1); }
  console.log(url);
}

function cmdRepoRm(args) {
  const name = args[0];
  if (!name) { console.error('Usage: node context.js repo-rm <name>'); process.exit(1); }
  const data = loadRepo();
  if (!data) { console.error('No repo context initialized.'); process.exit(1); }
  if (!(data.urls || {})[name]) { console.error(`No URL named "${name}" in repo context.`); process.exit(1); }
  delete data.urls[name];
  saveRepo(data);
  console.log(`Removed "${name}" from repo context.`);
}

function cmdRepoShow(args) {
  const data = loadRepo();
  if (!data) { console.log('No repo context initialized.'); return; }
  console.log('=== Repo-wide Context ===');
  console.log(`  Created: ${data.created_at || '—'}`);
  console.log(`  Updated: ${data.updated_at || '—'}`);
  const urls = data.urls || {};
  if (Object.keys(urls).length > 0) {
    console.log(`\n--- URLs (${Object.keys(urls).length}) ---`);
    for (const [name, url] of Object.entries(urls)) { console.log(`  ${name}: ${url}`); }
  }
  if (data.notes && Object.keys(data.notes).length > 0) {
    console.log(`\n--- Notes (${Object.keys(data.notes).length}) ---`);
    for (const [name, note] of Object.entries(data.notes)) {
      const lines = String(note).split('\n');
      for (let i = 0; i < lines.length; i++) {
        console.log(`  ${name}${i === 0 ? ':' : '   '} ${lines[i]}`);
      }
    }
  }
  if (data.tokens && Object.keys(data.tokens).length > 0) {
    console.log(`\n--- Tokens (${Object.keys(data.tokens).length}) ---`);
    for (const [name, val] of Object.entries(data.tokens)) {
      console.log(`  ${name}: ${typeof val === 'object' ? JSON.stringify(val) : val}`);
    }
  }
}

function cmdRepoSet(args) {
  const section = args[0];
  const name = args[1];
  const value = args.slice(2).join(' ');
  if (!section || !name || value === undefined) {
    console.error('Usage: node context.js repo-set <notes|tokens> <name> <value>');
    process.exit(1);
  }
  if (!['notes', 'tokens'].includes(section)) {
    console.error(`Unknown section "${section}". Use "notes" or "tokens".`);
    process.exit(1);
  }
  const data = loadRepo() || {};
  data[section] = data[section] || {};
  data[section][name] = value;
  saveRepo(data);
  console.log(`Saved "${section}.${name}" to repo context.`);
}

function cmdRepoDel(args) {
  const section = args[0];
  const name = args[1];
  if (!section || !name) {
    console.error('Usage: node context.js repo-del <notes|tokens> <name>');
    process.exit(1);
  }
  if (!['notes', 'tokens'].includes(section)) {
    console.error(`Unknown section "${section}". Use "notes" or "tokens".`);
    process.exit(1);
  }
  const data = loadRepo();
  if (!data) { console.error('No repo context initialized.'); process.exit(1); }
  if (!data[section] || !data[section][name]) { console.error(`No "${section}.${name}" in repo context.`); process.exit(1); }
  delete data[section][name];
  saveRepo(data);
  console.log(`Deleted "${section}.${name}" from repo context.`);
}

function cmdPaths() {
  ensureDir();
  const files = fs.readdirSync(CONTEXT_DIR).filter(f => f.endsWith('.json'));
  if (files.length === 0) {
    console.log('No context files found.');
    return;
  }

  console.log(`=== Context files (${files.length}) ===`);
  for (const f of files.sort()) {
    const data = JSON.parse(fs.readFileSync(path.join(CONTEXT_DIR, f), 'utf8'));
    const name = f.replace('.json', '');
    const updated = data.updated_at ? new Date(data.updated_at).toLocaleDateString() : '?';
    const urlCount = Object.keys(data.urls || {}).length;
    console.log(`  ${name.padEnd(40)} ${updated}  (${urlCount} URLs)`);
  }

  // Also show repo context if it exists
  const repo = loadRepo();
  if (repo) {
    const urlCount = Object.keys(repo.urls || {}).length;
    console.log(`\n  .pi-context.json${' '.repeat(34)} ${new Date(repo.updated_at).toLocaleDateString()}  (${urlCount} URLs) [repo-wide]`);
  }
}

// ── CLI Router ───────────────────────────────────────────────────────────────

const commands = {
  add: cmdAdd,
  list: cmdList,
  get: cmdGet,
  rm: cmdRm,
  show: cmdShow,
  set: cmdSet,
  del: cmdDel,
  init: cmdInit,
  paths: cmdPaths,
  // Repo-wide commands
  'repo-init': cmdRepoInit,
  'repo-add': cmdRepoAdd,
  'repo-list': cmdRepoList,
  'repo-get': cmdRepoGet,
  'repo-rm': cmdRepoRm,
  'repo-show': cmdRepoShow,
  'repo-set': cmdRepoSet,
  'repo-del': cmdRepoDel,
};

if (!subcommand || !commands[subcommand]) {
  console.error(`Unknown subcommand: "${subcommand}"`);
  console.error('\nUsage: node context.js <command> [args...]');
  console.error('\nCommands:');
  console.error('  init <branch>        — Initialize empty context for a branch');
  console.error('  add <branch> <name> <url>  — Add a URL reference');
  console.error('  list <branch>        — List all URLs for a branch');
  console.error('  get <branch> <name>  — Get a specific URL (prints to stdout)');
  console.error('  rm <branch> <name>   — Remove a URL');
  console.error('  show <branch>        — Show full context (URLs, notes, tokens)');
  console.error('  set <branch> <sec> <name> <val>  — Set a note or token');
  console.error('  del <branch> <sec> <name>  — Delete a note or token');
  console.error('  paths                — List all context files');
  console.error('\n--- Repo-wide commands (project-level) ---');
  console.error('  repo-init            — Initialize empty repo-wide context');
  console.error('  repo-add <name> <url>  — Add a URL reference');
  console.error('  repo-list            — List all repo-wide URLs');
  console.error('  repo-get <name>      — Get a specific URL (prints to stdout)');
  console.error('  repo-rm <name>       — Remove a URL');
  console.error('  repo-show            — Show full repo context');
  console.error('  repo-set <sec> <name> <val>  — Set a note or token');
  console.error('  repo-del <sec> <name>  — Delete a note or token');
  process.exit(1);
}

commands[subcommand](process.argv.slice(3));
