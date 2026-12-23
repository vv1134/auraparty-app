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
import { createAiCastEngine } from './aiCastEngine.mjs';
import { getCloudDbStatus } from './cloudSync.mjs';
import { syncDiskUploadsIntoDb } from './mediaStore.mjs';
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
import { createFamiliesRouter } from './routes/families.mjs';
import { createBadgesRouter } from './routes/badges.mjs';
import { createRelationshipsRouter } from './routes/relationships.mjs';
import { createEventsRouter } from './routes/events.mjs';
import { createDownloadRouter } from './routes/download.mjs';
import { createLegalRouter } from './routes/legal.mjs';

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
  syncDiskUploadsIntoDb(db, uploadsDir);

  const app = express();
  const server = http.createServer(app);
  const {
    broadcastToRoom,
    notifyUser,
    broadcastGlobal,
    wss,
    attachUpgradeServer,
    setAiCastEngine,
    recordPkGiftScore,
    isRoomPkActive,
    getRoomPkSnapshot,
    getRoomMusicSnapshot,
    castPkVote,
    setRoomPkChallenger,
  } = attachWebSocketServer({
    server,
    db,
    jwtSecret: config.jwtSecret,
  });
  const aiCast = createAiCastEngine({ db, broadcastToRoom });
  setAiCastEngine(aiCast);
  if (configOverrides.enableAiCast) {
    const disabledFlag = db.prepare("SELECT value FROM schema_meta WHERE key = 'ai_cast_disabled'").get();
    if (disabledFlag?.value !== '1') {
      aiCast.startAiCast();
    }
  }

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
      limit: '16mb',
      verify: (req, _res, buf) => {
        // Store exact raw payload bytes for Cashfree HMAC-SHA256 webhook verification
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use('/uploads', (req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Accept-Ranges', 'bytes');
    next();
  }, express.static(uploadsDir, { maxAge: '7d' }));

  app.get('/uploads/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename || '');
    if (!safeName) return res.status(404).end();
    const row = db.prepare('SELECT mime_type, data_b64 FROM media_blobs WHERE id = ?').get(safeName);
    if (!row) return res.status(404).end();
    const buf = Buffer.from(row.data_b64, 'base64');
    try {
      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.writeFileSync(path.join(uploadsDir, safeName), buf);
    } catch {
      // ignore disk cache write failures
    }
    const mime = row.mime_type || 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Accept-Ranges', 'bytes');
    const rangeHdr = req.headers.range;
    if (rangeHdr && rangeHdr.startsWith('bytes=')) {
      const total = buf.length;
      const parts = rangeHdr.replace('bytes=', '').split(',')[0].split('-');
      const start = parts[0] ? Math.max(0, parseInt(parts[0], 10) || 0) : 0;
      const end = parts[1] ? Math.min(total - 1, parseInt(parts[1], 10) || total - 1) : total - 1;
      if (start < total && end >= start) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        return res.send(buf.subarray(start, end + 1));
      }
    }
    res.setHeader('Content-Length', String(buf.length));
    return res.send(buf);
  });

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
  app.use('/api/admin', createAdminRouter({ db, config, requireAuth, requireAdmin, requireSuperAdmin, aiCast }));
  app.use('/api/rooms', createRoomsRouter({ db, requireAuth, broadcastToRoom, notifyUser, uploadsDir, isRoomPkActive, getRoomPkSnapshot, getRoomMusicSnapshot, castPkVote, setRoomPkChallenger }));
  app.use('/api/wallet', createWalletRouter({ db, config, requireAuth }));
  app.use('/api/gifts', createGiftsRouter({ db, requireAuth, broadcastToRoom, notifyUser, broadcastGlobal, recordPkGiftScore }));
  app.use('/api/discover', createDiscoverRouter({ db, requireAuth, uploadsDir }));
  app.use('/api/messages', createMessagesRouter({ db, requireAuth, notifyUser, uploadsDir }));
  app.use('/api/rewards', createRewardsRouter({ db, requireAuth }));
  app.use('/api/store', createStoreRouter({ db, requireAuth, notifyUser }));
  app.use('/api/games', createGamesRouter({ db, requireAuth, broadcastGlobal }));
  app.use('/api/multiplayer', createMultiplayerRouter({ db, requireAuth, broadcastToRoom, notifyUser }));
  app.use('/api/agency', createAgencyRouter({ db, requireAuth, notifyUser }));
  app.use('/api/families', createFamiliesRouter({ db, requireAuth, notifyUser }));
  app.use('/api/badges', createBadgesRouter({ db, requireAuth, notifyUser }));
  app.use('/api/relationships', createRelationshipsRouter({ db, requireAuth, notifyUser }));
  app.use('/api/events', createEventsRouter({ db, requireAuth }));
  app.use(createDownloadRouter());
  app.use(createLegalRouter());

  app.get('/embed/video', (req, res) => {
    const provider = String(req.query.provider || 'youtube').toLowerCase();
    const rawId = String(req.query.id || '').trim();
    const startSec = Math.max(0, Math.floor(Number(req.query.start || 0) || 0));
    const playing = String(req.query.playing ?? '1') !== '0';
    if (!['youtube', 'vimeo', 'dailymotion', 'gdrive'].includes(provider) || !/^[a-zA-Z0-9_-]{4,64}$/.test(rawId)) {
      return res.status(400).send('Invalid video parameters');
    }

    let playerHtml = '';
    if (provider === 'youtube') {
      playerHtml = `
        <div id="ytplayer"></div>
        <div id="fallback" style="display:none;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:100%;color:#fef08a;font:600 12px/1.4 sans-serif;text-align:center;padding:12px;">
          <div>Video playback unavailable for embed (<span id="errcode"></span>)</div>
          <a href="https://www.youtube.com/watch?v=${rawId}" target="_blank" rel="noreferrer" style="padding:6px 12px;border-radius:99px;background:#dc2626;color:#fff;text-decoration:none;font-weight:800;">Open on YouTube ↗</a>
        </div>
        <script src="https://www.youtube.com/iframe_api"></script>
        <script>
          var player = null;
          var startSec = ${startSec};
          var shouldPlay = ${playing ? 'true' : 'false'};
          var pendingSync = { sec: startSec, isPlaying: shouldPlay };
          var appliedInitialSeek = false;
          function applySync(sec, playFlag) {
            if (!player || typeof player.seekTo !== 'function') return;
            try {
              var cur = typeof player.getCurrentTime === 'function' ? Number(player.getCurrentTime() || 0) : 0;
              if (typeof sec === 'number' && Math.abs(cur - sec) > 2.2) {
                player.seekTo(sec, true);
              }
              if (typeof playFlag === 'boolean') {
                if (playFlag && typeof player.playVideo === 'function') player.playVideo();
                if (!playFlag && typeof player.pauseVideo === 'function') player.pauseVideo();
              }
            } catch (e) {}
          }
          function onYouTubeIframeAPIReady() {
            player = new YT.Player('ytplayer', {
              width: '100%',
              height: '100%',
              videoId: '${rawId}',
              playerVars: { autoplay: shouldPlay ? 1 : 0, playsinline: 1, rel: 0, modestbranding: 1, start: startSec, enablejsapi: 1 },
              events: {
                onReady: function(e) {
                  if (pendingSync.sec > 1) e.target.seekTo(pendingSync.sec, true);
                  if (pendingSync.isPlaying) e.target.playVideo();
                  else e.target.pauseVideo();
                  appliedInitialSeek = true;
                  window.parent.postMessage({ type: 'ap_video_ready' }, '*');
                },
                onStateChange: function(e) {
                  if (!appliedInitialSeek && pendingSync.sec > 1 && e.data === 1) {
                    appliedInitialSeek = true;
                    e.target.seekTo(pendingSync.sec, true);
                  }
                  window.parent.postMessage({ type: 'ap_yt_tick', currentTime: e.target.getCurrentTime(), state: e.data }, '*');
                },
                onError: function(e) {
                  document.getElementById('ytplayer').style.display = 'none';
                  var fb = document.getElementById('fallback');
                  fb.style.display = 'flex';
                  document.getElementById('errcode').textContent = 'code ' + e.data;
                }
              }
            });
            setInterval(function() {
              if (player && typeof player.getCurrentTime === 'function' && typeof player.getPlayerState === 'function') {
                window.parent.postMessage({ type: 'ap_yt_tick', currentTime: player.getCurrentTime(), state: player.getPlayerState() }, '*');
              }
            }, 1000);
          }
          window.addEventListener('message', function(ev) {
            var d = ev.data;
            if (!d || d.type !== 'ap_video_cmd') return;
            pendingSync = { sec: typeof d.sec === 'number' ? d.sec : pendingSync.sec, isPlaying: typeof d.isPlaying === 'boolean' ? d.isPlaying : pendingSync.isPlaying };
            applySync(pendingSync.sec, pendingSync.isPlaying);
          });
        </script>`;
    } else if (provider === 'vimeo') {
      playerHtml = `
        <iframe id="vp" src="https://player.vimeo.com/video/${rawId}?autoplay=${playing ? 1 : 0}#t=${startSec}s" style="width:100%;height:100%;border:0;" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>
        <script>
          window.addEventListener('load', function(){ window.parent.postMessage({ type: 'ap_video_ready' }, '*'); });
          window.addEventListener('message', function(ev){
            var d = ev.data;
            var f = document.getElementById('vp');
            if (!d || d.type !== 'ap_video_cmd' || !f || !f.contentWindow) return;
            if (typeof d.sec === 'number') f.contentWindow.postMessage(JSON.stringify({ method: 'setCurrentTime', value: d.sec }), '*');
            if (typeof d.isPlaying === 'boolean') f.contentWindow.postMessage(JSON.stringify({ method: d.isPlaying ? 'play' : 'pause' }), '*');
          });
        </script>`;
    } else if (provider === 'dailymotion') {
      playerHtml = `<iframe src="https://www.dailymotion.com/embed/video/${rawId}?autoplay=${playing ? 1 : 0}&start=${startSec}" style="width:100%;height:100%;border:0;" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
    } else {
      playerHtml = `<iframe src="https://drive.google.com/file/d/${rawId}/preview" style="width:100%;height:100%;border:0;" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#ytplayer{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}</style></head><body>${playerHtml}</body></html>`);
  });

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
    app.get(/^(?!\/api\/|\/uploads\/|\/embed\/|\/download-media\/|\/ws$|\/health$|\/privacy$|\/terms$|\/delete-account$|\/download\/?$|\/auraparty-app\.apk$).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(webDistPath, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  });

  return { app, server, wss, db, config, broadcastToRoom, attachUpgradeServer, aiCast };
}
