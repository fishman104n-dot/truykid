import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.PORT || 3000);
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const API_DIR = path.resolve(process.cwd(), 'api');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
};

const apiCache = new Map();

async function getApiHandler(name) {
  if (apiCache.has(name)) return apiCache.get(name);
  const fullPath = path.join(API_DIR, `${name}.js`);
  if (!fs.existsSync(fullPath)) return null;
  const mod = await import(pathToFileURL(fullPath).href);
  if (typeof mod.default === 'function') {
    apiCache.set(name, mod.default);
    return mod.default;
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  try {
    const rawUrl = req.url || '/';
    const cleanPath = decodeURIComponent(rawUrl.split('?')[0]);

    // 1. SQLite REST API Routes (/api/*)
    if (cleanPath.startsWith('/api/')) {
      const routeName = cleanPath.replace(/^\/api\//, '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (routeName && !routeName.startsWith('_')) {
        const handler = await getApiHandler(routeName);
        if (handler) {
          await handler(req, res);
          return;
        }
      }
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'API route not found' }));
      return;
    }

    // 2. Static Vite Build Files (dist/)
    let filePath = path.join(DIST_DIR, cleanPath === '/' ? 'index.html' : cleanPath);
    if (!filePath.startsWith(DIST_DIR)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const isImmutable = cleanPath.startsWith('/assets/') || cleanPath.startsWith('/models/') || cleanPath.startsWith('/textures/');

    res.statusCode = 200;
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', isImmutable ? 'public, max-age=31536000, immutable' : 'no-cache');
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error('Server error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Internal Server Error' }));
    }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Truy Kich Vanguard Strike server running on http://0.0.0.0:${PORT}`);
});
