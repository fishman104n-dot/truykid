import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Local Dev API Middleware so Vercel Serverless Functions in /api/*.js
 * work 100% identically during `npm run dev` with local SQLite (`data/truykich.db`).
 */
function localVercelApiPlugin() {
  return {
    name: 'local-vercel-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) return next();
        try {
          const urlPath = req.url.split('?')[0].replace(/^\/api\//, '').replace(/[^a-zA-Z0-9_-]/g, '');
          if (!urlPath || urlPath.startsWith('_')) return next();
          const handlerPath = path.resolve(process.cwd(), 'api', `${urlPath}.js`);
          const mod = await import(`${pathToFileURL(handlerPath).href}?t=${Date.now()}`);
          if (typeof mod.default === 'function') {
            await mod.default(req, res);
            return;
          }
          next();
        } catch (err) {
          console.error('[local-vercel-api] error:', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message || 'API error' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [localVercelApiPlugin()],
  server: {
    open: false,
    host: true,
    watch: {
      ignored: ['**/_glb_backup/**', '**/data/**'],
    },
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
