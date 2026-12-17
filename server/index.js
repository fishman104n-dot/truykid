import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { Server as ColyseusServer } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ENV } from './config/env.js';
import { getDatabase } from './db/sqlite.js';
import { createApiRouter } from './api/routes.js';
import { LobbyRoom } from './colyseus/LobbyRoom.js';
import { BattleRoom } from './colyseus/BattleRoom.js';

// Initialize Pure SQLite database immediately on boot
getDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));
app.use(cookieParser());

// 1. REST API (/api/auth, /api/profile, /api/leaderboard, /api/chat)
const { router: apiRouter } = createApiRouter();
app.use('/api', apiRouter);

// Health endpoint for Render.com
app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true, engine: 'colyseus+node:sqlite', uptime: Math.round(process.uptime()) });
});

// 2. Static Vite SPA Build (dist/) with immutable cache for GLB/HDR/assets
const DIST_DIR = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}models${path.sep}`) || filePath.includes(`${path.sep}textures${path.sep}`) || filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  // SPA History Fallback (any /login, /lobby, /room/:code, /play -> index.html)
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/colyseus')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// 3. Attach Colyseus Authoritative Game Server on the exact same HTTP PORT (Render.com ready!)
const httpServer = http.createServer(app);
const gameServer = new ColyseusServer({
  transport: new WebSocketTransport({ server: httpServer }),
});

gameServer.define('lobby', LobbyRoom);
gameServer.define('battle', BattleRoom);

httpServer.listen(ENV.PORT, '0.0.0.0', () => {
  console.log(`🚀 Truy Kich V2 (Express + Colyseus + Pure SQLite) live on http://0.0.0.0:${ENV.PORT}`);
});
