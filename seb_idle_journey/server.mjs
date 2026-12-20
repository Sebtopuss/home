// Seb's Epic Idle Zoomies: a tiny zero-dependency server for the Home Assistant add-on.
// Serves the game, Seb's stickers (read-only from Home Assistant's www folder), one save file,
// and Pup's current mood for a small in-game buff.
import { createServer } from 'node:http';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 8099);
const WEB_DIR = process.env.WEB_DIR || join(HERE, 'web');
const STICKER_DIR = process.env.STICKER_DIR || '/homeassistant/www/pup-ai/expressions';
const DATA_DIR = process.env.DATA_DIR || '/data';
const SAVE_FILE = join(DATA_DIR, 'save.json');
const MAX_SAVE = 256 * 1024;
const MOOD_ENTITY = 'sensor.pup_heart_mood';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, {
    'content-type': type,
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
    ...extra,
  });
  res.end(body);
}

const json = (res, status, obj) => send(res, status, JSON.stringify(obj), TYPES['.json']);

// Only plain file names inside a folder: no slashes, no dot-dot.
function safeName(name) {
  return /^[a-z0-9_.-]+$/i.test(name) && !name.includes('..') ? name : null;
}

async function serveFile(res, dir, name, cache) {
  const file = safeName(name);
  if (!file) return send(res, 404, 'Not found');
  try {
    const body = await readFile(join(dir, file));
    send(res, 200, body, TYPES[extname(file)] || 'application/octet-stream', cache ? { 'cache-control': cache } : {});
  } catch {
    send(res, 404, 'Not found');
  }
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

let moodCache = { at: 0, mood: null };
async function currentMood() {
  const token = process.env.SUPERVISOR_TOKEN;
  if (!token) return null;
  if (Date.now() - moodCache.at < 30_000) return moodCache.mood;
  try {
    const r = await fetch(`http://supervisor/core/api/states/${MOOD_ENTITY}`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4000),
    });
    const mood = r.ok ? (await r.json()).state : null;
    moodCache = { at: Date.now(), mood: typeof mood === 'string' ? mood.slice(0, 32) : null };
  } catch {
    moodCache = { at: Date.now(), mood: null };
  }
  return moodCache.mood;
}

export const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://x');
  const path = normalize(decodeURIComponent(url.pathname));
  try {
    if (path === '/api/save' && req.method === 'GET') {
      try {
        return send(res, 200, await readFile(SAVE_FILE), TYPES['.json']);
      } catch {
        return json(res, 200, null);
      }
    }
    if (path === '/api/save' && req.method === 'PUT') {
      const body = await readBody(req, MAX_SAVE);
      const parsed = JSON.parse(body);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json(res, 400, { error: 'bad save' });
      await mkdir(DATA_DIR, { recursive: true });
      await writeFile(SAVE_FILE + '.tmp', JSON.stringify(parsed));
      await rename(SAVE_FILE + '.tmp', SAVE_FILE);
      return json(res, 200, { ok: true });
    }
    if (path === '/api/mood' && req.method === 'GET') return json(res, 200, { mood: await currentMood() });
    if (req.method !== 'GET') return send(res, 405, 'Method not allowed');
    if (path.startsWith('/stickers/')) return serveFile(res, STICKER_DIR, path.slice('/stickers/'.length), 'max-age=3600');
    if (path === '/' || path === '/index.html') return serveFile(res, WEB_DIR, 'index.html');
    return serveFile(res, WEB_DIR, path.slice(1));
  } catch (err) {
    return json(res, err.message === 'too large' ? 413 : 400, { error: 'bad request' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`Seb's Epic Idle Zoomies on :${PORT}, stickers from ${STICKER_DIR}`));
}
