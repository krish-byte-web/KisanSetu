import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DIST_DIR, PORT, ROOT_DIR, UPLOADS_DIR } from './config.mjs';
import { expireOutdatedListings, initSchema } from './db.mjs';
import { seedIfEmpty } from './seed.mjs';
import { handleApi } from './routes.mjs';
import { syncGovtMandiPrices } from './marketAnalysis.mjs';

initSchema();
seedIfEmpty();
expireOutdatedListings();

// Automatic background expiry sweep every 60 seconds
setInterval(() => {
  try {
    expireOutdatedListings();
  } catch (err) {
    console.error('Expiry sweep failed:', err);
  }
}, 60_000).unref();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStaticFile(res, baseDir, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(baseDir, safePath);
  if (!fullPath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || relPath === 'sw.js'
        ? 'no-store, no-cache, must-revalidate'
        : 'public, max-age=3600',
    });
    fs.createReadStream(fullPath).pipe(res);
    return true;
  }
  return false;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  // Basic security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (url.pathname.startsWith('/api/')) {
    return handleApi(req, res, url);
  }

  if (url.pathname.startsWith('/uploads/')) {
    const served = serveStaticFile(res, UPLOADS_DIR, url.pathname.slice('/uploads/'.length));
    if (!served) {
      res.writeHead(404);
      res.end('Not found');
    }
    return;
  }

  // Serve built Vite SPA from dist/ (or public/ assets fallback)
  if (url.pathname !== '/') {
    const rel = url.pathname.slice(1);
    if (serveStaticFile(res, DIST_DIR, rel)) return;
    if (serveStaticFile(res, path.join(ROOT_DIR, 'public'), rel)) return;
  }

  const indexHtml = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexHtml)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, no-cache, must-revalidate' });
    fs.createReadStream(indexHtml).pipe(res);
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><html><body style="font-family:sans-serif;padding:2rem;"><h1>KisanSetu API is running</h1><p>Run <code>npm run build</code> first so the production web app is served from <code>dist/</code>.</p></body></html>');
});

server.listen(PORT, () => {
  console.log(`KisanSetu v2.0 server running at http://localhost:${PORT}`);
  if (process.env.DATA_GOV_API_KEY) {
    const autoSync = () => {
      syncGovtMandiPrices({ state: 'Maharashtra', limit: 50 })
        .then((r) => console.log(`[AGMARKNET auto-sync] synced=${r.synced}`))
        .catch((err) => console.warn(`[AGMARKNET auto-sync] skipped: ${err.message}`));
    };
    autoSync();
    setInterval(autoSync, 6 * 60 * 60 * 1000).unref();
  }
});
