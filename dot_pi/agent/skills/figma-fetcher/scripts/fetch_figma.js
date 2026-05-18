#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const https = require('https');

const subcommand = process.argv[2];
const AUTH_FILE = path.join(require('os').homedir(), '.pi', 'agent', 'auth.json');

// ── Helpers ──────────────────────────────────────────────────────────────────

function getFigmaCredentials() {
  if (!fs.existsSync(AUTH_FILE)) {
    console.error(`Error: Could not find Pi auth file at ${AUTH_FILE}`);
    process.exit(1);
  }
  try {
    const authData = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
    const figma = authData.figma;
    if (!figma || !figma.personalAccessToken) {
      console.error('Error: Missing Figma credentials in ~/.pi/agent/auth.json');
      console.error('Expected format: { "figma": { "personalAccessToken": "fat_..." or "figd_..." } }');
      process.exit(1);
    }
    return figma;
  } catch (error) {
    console.error('Error parsing ~/.pi/agent/auth.json:', error.message);
    process.exit(1);
  }
}

function parseRetryAfter(header) {
  if (!header) return null;
  const seconds = parseInt(header, 10);
  return isNaN(seconds) ? null : seconds;
}

function formatDuration(seconds) {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 86400)}d ${Math.floor((seconds % 86400) / 3600)}h`;
}

function figmaGet(credentials, endpoint) {
  return new Promise((resolve, reject) => {
    const url = `https://api.figma.com/v1${endpoint}`;
    const req = https.get(url, {
      headers: { 'X-Figma-Token': credentials.personalAccessToken }
    }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', async () => {
        if (res.statusCode === 429) {
          const retryAfter = parseRetryAfter(res.headers['retry-after']);
          const planTier = res.headers['x-figma-plan-tier'] || 'unknown';
          const rateLimitType = res.headers['x-figma-rate-limit-type'] || 'unknown';
          const upgradeLink = res.headers['x-figma-upgrade-link'] || null;

          console.error(`⚠️  Figma API rate limit exceeded (HTTP 429)`);
          console.error(`   Plan tier: ${planTier} | Rate limit type: ${rateLimitType}`);

          if (retryAfter && retryAfter > 0) {
            const duration = formatDuration(retryAfter);
            if (retryAfter <= 300) {
              // Short delay — wait and retry automatically
              console.error(`   Retry-After: ${retryAfter}s (${duration})`);
              console.error(`   Waiting ${duration} before retrying...`);
              await new Promise(r => setTimeout(r, retryAfter * 1000));
              return figmaGet(credentials, endpoint).then(resolve, reject);
            } else {
              // Long delay — report and abort
              console.error(`   Retry-After: ${retryAfter}s (${duration})`);
              const msg = `Figma API rate limit exceeded (HTTP 429). Retry-After: ${retryAfter}s (${duration}). Plan: ${planTier}, Type: ${rateLimitType}${upgradeLink ? `\n   Upgrade link: ${upgradeLink}` : ''}`;
              return reject(new Error(msg));
            }
          } else {
            console.error(`   No Retry-After header — falling back to exponential backoff.`);
            // Retry with exponential backoff (up to 3 attempts)
            let attempt = 0;
            while (attempt < 3) {
              const delay = Math.pow(2, attempt) * 1000; // 1s, 2s, 4s
              console.error(`   Retry ${attempt + 1}/3 in ${delay / 1000}s...`);
              await new Promise(r => setTimeout(r, delay));
              try {
                const result = await figmaGet(credentials, endpoint);
                return resolve(result);
              } catch (e) {
                if (e.message.includes('429')) {
                  attempt++;
                  continue;
                }
                return reject(e);
              }
            }
            console.error(`   All retries exhausted.`);
            return reject(new Error(`Figma API rate limit exceeded (HTTP 429) after 3 retries. Plan: ${planTier}, Type: ${rateLimitType}${upgradeLink ? `\n   Upgrade link: ${upgradeLink}` : ''}`));
          }
        }
        if (res.statusCode !== 200) {
          const body = Buffer.concat(chunks).toString();
          reject(new Error(`Figma API error ${res.statusCode}: ${body}`));
          return;
        }
        resolve(JSON.parse(Buffer.concat(chunks).toString()));
      });
    });
    req.on('error', reject);
  });
}

function figmaGetImage(credentials, fileKey, nodeId, format = 'png', scale = 2) {
  return new Promise((resolve, reject) => {
    const url = `https://api.figma.com/v1/images/figma/files/${fileKey}?ids=${encodeURIComponent(nodeId)}&format=${format}&scale=${scale}`;
    const req = https.get(url, {
      headers: { 'X-Figma-Token': credentials.personalAccessToken }
    }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', async () => {
        if (res.statusCode === 429) {
          const retryAfter = parseRetryAfter(res.headers['retry-after']);
          const planTier = res.headers['x-figma-plan-tier'] || 'unknown';
          const rateLimitType = res.headers['x-figma-rate-limit-type'] || 'unknown';

          console.error(`⚠️  Figma API rate limit exceeded (HTTP 429)`);
          console.error(`   Plan tier: ${planTier} | Rate limit type: ${rateLimitType}`);

          if (retryAfter && retryAfter > 0) {
            const duration = formatDuration(retryAfter);
            if (retryAfter <= 300) {
              console.error(`   Retry-After: ${retryAfter}s (${duration})`);
              console.error(`   Waiting ${duration} before retrying...`);
              await new Promise(r => setTimeout(r, retryAfter * 1000));
              return figmaGetImage(credentials, fileKey, nodeId, format, scale).then(resolve, reject);
            } else {
              console.error(`   Retry-After: ${retryAfter}s (${duration})`);
              return reject(new Error(`Figma API rate limit exceeded (HTTP 429). Retry-After: ${retryAfter}s (${duration}). Plan: ${planTier}, Type: ${rateLimitType}`));
            }
          } else {
            console.error(`   No Retry-After header — falling back to exponential backoff.`);
            let attempt = 0;
            while (attempt < 3) {
              const delay = Math.pow(2, attempt) * 1000;
              console.error(`   Retry ${attempt + 1}/3 in ${delay / 1000}s...`);
              await new Promise(r => setTimeout(r, delay));
              try {
                const result = await figmaGetImage(credentials, fileKey, nodeId, format, scale);
                return resolve(result);
              } catch (e) {
                if (e.message.includes('429')) {
                  attempt++;
                  continue;
                }
                return reject(e);
              }
            }
            console.error(`   All retries exhausted.`);
            return reject(new Error(`Figma API rate limit exceeded (HTTP 429) after 3 retries. Plan: ${planTier}, Type: ${rateLimitType}`));
          }
        }
        if (res.statusCode !== 200) {
          const body = Buffer.concat(chunks).toString();
          reject(new Error(`Figma API error ${res.statusCode}: ${body}`));
          return;
        }
        resolve(JSON.parse(Buffer.concat(chunks).toString()));
      });
    });
    req.on('error', reject);
  });
}

// ── Format node as tree ──────────────────────────────────────────────────────

function formatNode(node, indent = 0, visited = new Set()) {
  const prefix = '  '.repeat(indent);
  const id = node.id || node.name || '(no id)';
  const type = node.type ? ` [${node.type}]` : '';
  const name = node.name ? `"${node.name}"` : '';

  if (visited.has(node.id)) {
    return `${prefix}${id}${type} ${name} … (circular ref)`;
  }
  visited.add(node.id);

  const parts = [`${prefix}${id}${type} ${name}`];

  const props = [];
  if (node.characters && typeof node.characters === 'string') {
    const text = node.characters.length > 120
      ? node.characters.slice(0, 120) + '…'
      : node.characters;
    props.push(`text: "${text}"`);
  }
  if (node.fills && node.fills.length > 0) {
    const colors = node.fills
      .filter(f => f.visible !== false)
      .map(f => {
        const c = f.color;
        return c ? `#${Math.round(c.r*255).toString(16).padStart(2,'0')}${Math.round(c.g*255).toString(16).padStart(2,'0')}${Math.round(c.b*255).toString(16).padStart(2,'0')}` : null;
      })
      .filter(Boolean);
    if (colors.length) props.push(`fill: ${colors.join(', ')}`);
  }
  if (node.strokes && node.strokes.length > 0) {
    const colors = node.strokes
      .filter(s => s.visible !== false)
      .map(s => {
        const c = s.color;
        return c ? `#${Math.round(c.r*255).toString(16).padStart(2,'0')}${Math.round(c.g*255).toString(16).padStart(2,'0')}${Math.round(c.b*255).toString(16).padStart(2,'0')}` : null;
      })
      .filter(Boolean);
    if (colors.length) props.push(`stroke: ${colors.join(', ')}`);
  }
  if (node.fontSize) props.push(`font-size: ${node.fontSize}`);
  if (node.fontWeight) props.push(`font-weight: ${node.fontWeight}`);
  if (node.fontFamily) props.push(`font-family: ${node.fontFamily}`);
  if (node.width && node.height) props.push(`size: ${node.width}×${node.height}`);
  if (node.cornerRadius) props.push(`radius: ${node.cornerRadius}`);
  if (node.opacity !== undefined && node.opacity < 1) props.push(`opacity: ${node.opacity}`);
  if (node.blendMode && node.blendMode !== 'PASS_THROUGH') props.push(`blend: ${node.blendMode}`);
  if (node.visible === false) props.push(`hidden`);

  if (props.length) {
    parts.push(`${prefix}  ${props.join(' | ')}`);
  }

  if (node.children && node.children.length > 0) {
    parts.push(`${prefix}  └─ ${node.children.length} child(ren)`);
    for (const child of node.children) {
      parts.push(formatNode(child, indent + 1, visited));
    }
  }

  return parts.join('\n');
}

// ── Commands ─────────────────────────────────────────────────────────────────

async function cmdFile(credentials, args) {
  const fileKey = args[0];
  if (!fileKey) {
    console.error('Usage: node fetch_figma.js file <file_key>');
    process.exit(1);
  }

  const data = await figmaGet(credentials, `/files/${fileKey}`);
  if (data.error) { console.error(`Figma error: ${data.message}`); process.exit(1); }

  const doc = data.document;
  const meta = data.meta;

  console.log(`=== File: ${meta?.name || fileKey} (${fileKey}) ===`);
  console.log(`  Branches: ${(data.branches || []).map(b => b.name).join(', ') || 'N/A'}`);
  console.log(`\n--- Root Layer ---\n`);
  console.log(formatNode(doc));

  function findComponentSets(node) {
    const sets = [];
    if (node.componentSet || node.isComposite) sets.push(node);
    if (node.children) node.children.forEach(c => sets.push(...findComponentSets(c)));
    return sets;
  }
  const compSets = findComponentSets(doc);
  if (compSets.length > 0) {
    console.log(`\n--- Component Sets (${compSets.length}) ---`);
    for (const cs of compSets.slice(0, 20)) console.log(`  ${cs.id}: "${cs.name}"`);
    if (compSets.length > 20) console.log(`  ... and ${compSets.length - 20} more`);
  }

  return data;
}

async function cmdFileDetail(credentials, args) {
  const fileKey = args[0];
  if (!fileKey) { console.error('Usage: node fetch_figma.js file-detail <file_key>'); process.exit(1); }

  const data = await figmaGet(credentials, `/files/${fileKey}`);
  if (data.error) { console.error(`Figma error: ${data.message}`); process.exit(1); }

  const frames = [];
  const components = [];
  function walk(node) {
    if (node.type === 'FRAME') frames.push({ id: node.id, name: node.name });
    if (node.type === 'COMPONENT' || node.type === 'COMPONENT_SET') components.push({ id: node.id, name: node.name, type: node.type });
    if (node.children) node.children.forEach(walk);
  }
  walk(data.document);

  console.log(`=== File: ${data.meta?.name || fileKey} ===`);
  console.log(`  Styles:     ${data.meta?.styles?.length || 0}`);
  console.log(`  Components: ${data.meta?.components?.length || 0}`);
  console.log(`  Frames:     ${frames.length}`);
  console.log(`  Pages:      ${(data.meta?.pages || []).map(p => `${p.name} (${p.id})`).join(', ') || 'N/A'}`);
  if (frames.length) { console.log('\n--- Frames ---'); frames.forEach(f => console.log(`  ${f.id}: "${f.name}"`)); }
  if (components.length) { console.log('\n--- Components ---'); components.forEach(c => console.log(`  ${c.id}: "${c.name}" (${c.type})`)); }
  return data;
}

async function cmdFrame(credentials, args) {
  const fileKey = args[0];
  const nodeId = args[1];
  if (!fileKey || !nodeId) { console.error('Usage: node fetch_figma.js frame <file_key> <node_id>'); process.exit(1); }

  const data = await figmaGet(credentials, `/files/${fileKey}/nodes?ids=${encodeURIComponent(nodeId)}`);
  if (data.error) { console.error(`Figma error: ${data.message}`); process.exit(1); }
  const node = data.nodes[nodeId];
  if (!node) { console.error(`Node "${nodeId}" not found in file "${fileKey}"`); process.exit(1); }

  const s = node;
  console.log(`=== Frame: "${s.name}" (${s.id}) ===`);
  console.log(`  Type: ${s.type}`);
  console.log(`  Size: ${s.width}×${s.height}`);
  if (s.layoutMode) console.log(`  Layout: ${s.layoutMode} (${s.primaryAxisAlignItems}, ${s.counterAxisAlignItems})`);
  if (s.itemSpacing) console.log(`  Spacing: ${s.itemSpacing}`);
  if (s.paddingLeft || s.paddingTop) console.log(`  Padding: ${s.paddingLeft||0}/${s.paddingTop||0}/${s.paddingRight||0}/${s.paddingBottom||0}`);
  if (s.background) {
    const fills = s.background.map(f => {
      const c = f.color;
      return c ? `#${Math.round(c.r*255).toString(16).padStart(2,'0')}${Math.round(c.g*255).toString(16).padStart(2,'0')}${Math.round(c.b*255).toString(16).padStart(2,'0')}` : null;
    }).filter(Boolean);
    if (fills.length) console.log(`  Background: ${fills.join(', ')}`);
  }
  if (s.cornerRadius) console.log(`  Corner radius: ${s.cornerRadius}`);
  if (s.children?.length > 0) {
    console.log(`\n--- Children (${s.children.length}) ---`);
    for (const child of s.children) console.log(formatNode(child, 1));
  }
  return data;
}

async function cmdComments(credentials, args) {
  const fileKey = args[0];
  const frameId = args[1];
  if (!fileKey) { console.error('Usage: node fetch_figma.js comments <file_key> [frame_id]'); process.exit(1); }

  const endpoint = frameId
    ? `/files/${fileKey}/comments?ids=${encodeURIComponent(frameId)}`
    : `/files/${fileKey}/comments`;
  const data = await figmaGet(credentials, endpoint);
  if (data.error) { console.error(`Figma error: ${data.message}`); process.exit(1); }

  const comments = data.comment_threads || [];
  const target = frameId ? `frame "${frameId}"` : `file "${fileKey}"`;
  console.log(`=== Comments on ${target} ===`);
  if (comments.length === 0) { console.log('  No comments found.'); return; }

  for (const thread of comments) {
    for (const comment of thread.comments) {
      const ts = comment.created_at ? new Date(comment.created_at).toLocaleString() : 'unknown time';
      const author = comment.author ? comment.author.name : 'Unknown';
      const pinned = comment.pinned ? ' [PINNED]' : '';
      console.log(`\n[${ts}] ${author}${pinned}`);
      if (comment.id) console.log(`  ID: ${comment.id}`);
      if (comment.html) console.log(`  ${comment.html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ')}`);
      if (comment.created_at) console.log(`  Replies: ${thread.comments.length - 1} additional`);
    }
  }
}

async function cmdExport(credentials, args) {
  const fileKey = args[0];
  const nodeId = args[1];
  const format = args[2] || 'png';
  const scale = parseInt(args[3]) || 2;
  if (!fileKey || !nodeId) { console.error('Usage: node fetch_figma.js export <file_key> <node_id> [format: png|svg|pdf] [scale: 1-4]'); process.exit(1); }

  const data = await figmaGetImage(credentials, fileKey, nodeId, format, scale);
  if (data.error) { console.error(`Figma error: ${data.message}`); process.exit(1); }
  const url = data.images?.[nodeId];
  if (!url) { console.error(`No exported image for node "${nodeId}". It may not be exportable.`); process.exit(1); }
  console.log(`=== Export: "${nodeId}" (${format}, scale=${scale}) ===`);
  console.log(`  URL: ${url}`);
  console.log(`  curl -o figma_export_${nodeId}.${format} "${url}"`);
  return data;
}

async function cmdComponents(credentials, args) {
  const fileKey = args[0];
  if (!fileKey) { console.error('Usage: node fetch_figma.js components <file_key>'); process.exit(1); }

  const data = await figmaGet(credentials, `/files/${fileKey}`);
  if (data.error) { console.error(`Figma error: ${data.message}`); process.exit(1); }

  const components = [];
  function walk(node) {
    if (node.type === 'COMPONENT') {
      components.push({ id: node.id, name: node.name, desc: node.description || '', mode: node.modeName || null, vp: node.variantProperties || null });
    }
    if (node.type === 'COMPONENT_SET') {
      components.push({ id: node.id, name: node.name, desc: node.description || '', variants: (node.children || []).map(v => ({ id: v.id, name: v.name, mode: v.modeName || null })) });
    }
    if (node.children) node.children.forEach(walk);
  }
  walk(data.document);

  console.log(`=== Components in "${data.meta?.name || fileKey}" ===`);
  console.log(`  Total: ${components.length}\n`);
  for (const comp of components) {
    if (comp.variants) {
      console.log(`📦 Component Set: "${comp.name}" (${comp.id})`);
      if (comp.desc) console.log(`   ${comp.desc}`);
      comp.variants.forEach(v => console.log(`   └─ "${v.name}" (${v.id}) [mode: ${v.mode || '—'}]`));
    } else {
      console.log(`📦 Component: "${comp.name}" (${comp.id})`);
      if (comp.desc) console.log(`   ${comp.desc}`);
      if (comp.mode) console.log(`   Mode: ${comp.mode}`);
      if (comp.vp) console.log(`   Variants: ${Object.entries(comp.vp).map(([k,v]) => `${k}: ${v}`).join(', ')}`);
    }
  }
  return data;
}

async function cmdStyles(credentials, args) {
  const fileKey = args[0];
  if (!fileKey) { console.error('Usage: node fetch_figma.js styles <file_key>'); process.exit(1); }

  const data = await figmaGet(credentials, `/files/${fileKey}`);
  if (data.error) { console.error(`Figma error: ${data.message}`); process.exit(1); }

  const styles = [];
  function walk(node) {
    if (node.type === 'TEXT' && node.style) {
      styles.push({
        id: node.id, name: node.name,
        fontFamily: node.fontFamily, fontWeight: node.fontWeight, fontSize: node.fontSize,
        fills: (node.fills || []).filter(f => f.visible !== false).map(f => {
          const c = f.color;
          return c ? `#${Math.round(c.r*255).toString(16).padStart(2,'0')}${Math.round(c.g*255).toString(16).padStart(2,'0')}${Math.round(c.b*255).toString(16).padStart(2,'0')}` : null;
        }).filter(Boolean),
      });
    }
    if (node.children) node.children.forEach(walk);
  }
  walk(data.document);

  console.log(`=== Text Styles in "${data.meta?.name || fileKey}" ===`);
  console.log(`  Total: ${styles.length}\n`);
  for (const s of styles) {
    const color = s.fills.length > 0 ? s.fills[0] : '—';
    console.log(`  ${s.id}: "${s.name}"`);
    console.log(`    ${s.fontFamily} ${s.fontWeight} / ${s.fontSize}px / ${color}`);
    if (s.letterSpacing) console.log(`    letter-spacing: ${s.letterSpacing}`);
  }
  return data;
}

// ── CLI Router ───────────────────────────────────────────────────────────────

async function main() {
  const credentials = getFigmaCredentials();
  const commands = {
    file: cmdFile,
    'file-detail': cmdFileDetail,
    frame: cmdFrame,
    comments: cmdComments,
    export: cmdExport,
    components: cmdComponents,
    styles: cmdStyles,
  };

  const handler = commands[subcommand];
  if (!handler) {
    console.error(`Unknown subcommand: "${subcommand}"`);
    console.error('\nAvailable subcommands:');
    console.error('  file <file_key>              — Full file structure (layer tree)');
    console.error('  file-detail <file_key>       — Summary: pages, frames, styles, components');
    console.error('  frame <file_key> <node_id>   — Details of a specific frame/node');
    console.error('  comments <file_key> [frame]  — Comments on file or frame');
    console.error('  export <file_key> <node_id>  — Export frame as image (PNG/SVG/PDF)');
    console.error('  components <file_key>        — Component library info');
    console.error('  styles <file_key>            — Text style catalog');
    process.exit(1);
  }

  await handler(credentials, process.argv.slice(3));
}

main().catch(err => { console.error('Fatal error:', err.message); process.exit(1); });
