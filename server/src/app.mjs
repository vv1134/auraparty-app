import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { getConfig, SERVER_ROOT } from './config.mjs';
import { initDatabase } from './db.mjs';
import { createAuthMiddleware, requireAdmin, requireSuperAdmin } from './auth.mjs';
import { attachWebSocketServer } from './ws.mjs';
import { getCloudDbStatus } from './cloudSync.mjs';
import { createAuthRouter } from './routes/auth.mjs';
import { createAdminRouter } from './routes/admin.mjs';
import { createRoomsRouter } from './routes/rooms.mjs';
import { createWalletRouter } from './routes/wallet.mjs';
import { createGiftsRouter } from './routes/gifts.mjs';
import { createDiscoverRouter } from './routes/discover.mjs';
import { createMessagesRouter } from './routes/messages.mjs';
import { createRewardsRouter } from './routes/rewards.mjs';
import { createStoreRouter } from './routes/store.mjs';
import { createGamesRouter } from './routes/games.mjs';
import { createMultiplayerRouter } from './routes/multiplayer.mjs';
import { createAgencyRouter } from './routes/agency.mjs';
import { createBadgesRouter } from './routes/badges.mjs';
import { createRelationshipsRouter } from './routes/relationships.mjs';

/**
 * Builds the Express app, SQLite database, and HTTP + WebSocket server.
 */
export function createAppServer(configOverrides = {}) {
  const config = getConfig(configOverrides);
  const db = initDatabase(config.dbPath, config);
  const requireAuth = createAuthMiddleware(db, config.jwtSecret);
  const uploadsDir =
    configOverrides.uploadsDir || path.join(SERVER_ROOT, 'data', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const app = express();
  const server = http.createServer(app);
  const { broadcastToRoom, notifyUser, broadcastGlobal, wss, attachUpgradeServer } =
    attachWebSocketServer({
      server,
      db,
      jwtSecret: config.jwtSecret,
    });

  app.use(cors());
  app.use((req, res, next) => {
    if (
      configOverrides.onMutate &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
      req.path.startsWith('/api/')
    ) {
      res.on('finish', () => {
        if (res.statusCode < 400) configOverrides.onMutate();
      });
    }
    next();
  });
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        // Store exact raw payload bytes for Cashfree HMAC-SHA256 webhook verification
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use('/uploads', express.static(uploadsDir));

  const webDistPath = path.resolve(SERVER_ROOT, '..', 'web', 'dist');
  const readWebBuildMeta = () => {
    try {
      const metaPath = path.join(webDistPath, 'build-meta.json');
      if (fs.existsSync(metaPath)) {
        return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      }
    } catch {
      // ignore
    }
    return { webBuildId: 'dev', builtAt: '' };
  };

  app.get('/health', (_req, res) => {
    const meta = readWebBuildMeta();
    res.json({
      ok: true,
      service: 'auraparty-server',
      cashfreeEnv: config.cashfree.env,
      dbStorage: getCloudDbStatus(),
      googleClientId: config.googleClientId || '',
      ...meta,
    });
  });

  app.get('/api/version', (_req, res) => {
    const meta = readWebBuildMeta();
    res.json({
      ok: true,
      googleClientId: config.googleClientId || '',
      dbStorage: getCloudDbStatus(),
      ...meta,
    });
  });

  app.get('/api/network-info', requireAuth, (req, res) => {
    const httpPort = server.address()?.port || config.port;
    const httpsPort = config.enableLocalHttps ? config.httpsPort : null;
    const protocol = req.protocol || 'http';
    const urls = [];
    const httpsUrls = [];
    for (const entries of Object.values(os.networkInterfaces())) {
      for (const info of entries || []) {
        if (info.family === 'IPv4' && !info.internal) {
          urls.push(`${protocol}://${info.address}:${httpPort}`);
          if (httpsPort) {
            httpsUrls.push(`https://${info.address}:${httpsPort}`);
          }
        }
      }
    }
    res.json({ urls, httpsUrls, port: httpPort, httpsPort });
  });

  app.use('/api/auth', createAuthRouter({ db, config, requireAuth, uploadsDir, verifyGoogleToken: configOverrides.verifyGoogleToken }));
  app.use('/api/admin', createAdminRouter({ db, config, requireAuth, requireAdmin, requireSuperAdmin }));
  app.use('/api/rooms', createRoomsRouter({ db, requireAuth, broadcastToRoom, notifyUser, uploadsDir }));
  app.use('/api/wallet', createWalletRouter({ db, config, requireAuth }));
  app.use('/api/gifts', createGiftsRouter({ db, requireAuth, broadcastToRoom, notifyUser, broadcastGlobal }));
  app.use('/api/discover', createDiscoverRouter({ db, requireAuth, uploadsDir }));
  app.use('/api/messages', createMessagesRouter({ db, requireAuth, notifyUser }));
  app.use('/api/rewards', createRewardsRouter({ db, requireAuth }));
  app.use('/api/store', createStoreRouter({ db, requireAuth, notifyUser }));
  app.use('/api/games', createGamesRouter({ db, requireAuth, broadcastGlobal }));
  app.use('/api/multiplayer', createMultiplayerRouter({ db, requireAuth, broadcastToRoom, notifyUser }));
  app.use('/api/agency', createAgencyRouter({ db, requireAuth, notifyUser }));
  app.use('/api/badges', createBadgesRouter({ db, requireAuth, notifyUser }));
  app.use('/api/relationships', createRelationshipsRouter({ db, requireAuth, notifyUser }));

  // Serve built Web App if present
  if (fs.existsSync(webDistPath)) {
    app.use(
      express.static(webDistPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store');
          }
        },
      })
    );
    app.get(/^(?!\/api\/|\/uploads\/|\/ws$|\/health$).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(webDistPath, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  });

  return { app, server, wss, db, config, broadcastToRoom, attachUpgradeServer };
}
