import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { SERVER_ROOT } from '../config.mjs';

const GITHUB_APK_RAW_URL = 'https://github.com/vv1134/auraparty-app/raw/main/auraparty-app.apk';

function readReleaseMetadata(repoRoot) {
  let versionName = '11.4.0';
  let versionCode = 37;
  let sizeMb = '18.8';
  const metaPath = path.join(repoRoot, 'android', 'india-store-metadata', 'metadata.json');
  try {
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (meta.versionName) versionName = String(meta.versionName);
      if (meta.versionCode) versionCode = Number(meta.versionCode);
    }
  } catch {
    // keep defaults
  }

  const apkPath = path.join(repoRoot, 'auraparty-app.apk');
  const apkExists = fs.existsSync(apkPath);
  if (apkExists) {
    try {
      const stat = fs.statSync(apkPath);
      if (stat.size > 0) {
        sizeMb = (stat.size / (1024 * 1024)).toFixed(1);
      }
    } catch {
      // keep default size
    }
  }
  return { versionName, versionCode, sizeMb, apkPath, apkExists };
}

/**
 * Unlisted direct APK distribution portal (/download, /auraparty-app.apk).
 * Not linked anywhere inside the AuraParty app navigation; accessible only via shared direct URL.
 */
export function createDownloadRouter() {
  const router = Router();
  const repoRoot = path.resolve(SERVER_ROOT, '..');
  const artRoots = [
    path.join(repoRoot, 'web', 'dist', 'assets', 'art'),
    path.join(repoRoot, 'web', 'public', 'assets', 'art'),
  ];

  // Clean fallback asset endpoint so /download renders crisp Gemini art even without web/dist
  router.get('/download-media/:filename', (req, res) => {
    const safe = path.basename(req.params.filename || '');
    if (!safe || !/\.(jpg|jpeg|png|webp)$/i.test(safe)) {
      return res.status(404).end();
    }
    for (const dir of artRoots) {
      const candidate = path.join(dir, safe);
      if (fs.existsSync(candidate)) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(candidate);
      }
    }
    return res.status(404).end();
  });

  // Direct APK binary download (streams local signed APK or redirects to GitHub release binary)
  router.get('/auraparty-app.apk', (_req, res) => {
    const info = readReleaseMetadata(repoRoot);
    if (info.apkExists) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="AuraParty-v${info.versionName}.apk"`);
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(info.apkPath);
    }
    return res.redirect(302, GITHUB_APK_RAW_URL);
  });

  // Hidden direct-link AuraParty Official Distribution Page
  router.get('/download', (_req, res) => {
    const { versionName, versionCode, sizeMb } = readReleaseMetadata(repoRoot);
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Download AuraParty v${versionName} — Official Direct Android Release</title>
  <link rel="icon" href="/download-media/app_icon.jpg" />
  <style>
    :root {
      --bg: #050d0a;
      --surface: #0b1c15;
      --card: rgba(12, 34, 26, 0.88);
      --border: rgba(245, 194, 66, 0.24);
      --gold: #f5c242;
      --gold-light: #fef0b8;
      --emerald: #10b981;
      --emerald-bright: #34d399;
      --text: #f8fafc;
      --muted: #94a3b8;
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background:
        radial-gradient(circle at 50% 0%, rgba(16, 185, 129, 0.18) 0%, rgba(88, 28, 135, 0.12) 38%, var(--bg) 78%),
        var(--bg);
      color: var(--text);
      min-height: 100vh;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 20;
      backdrop-filter: blur(16px);
      background: rgba(5, 13, 10, 0.86);
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .topbar-inner {
      max-width: 640px;
      margin: 0 auto;
      padding: 12px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .brand-chip {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 800;
      font-size: 14px;
      color: var(--gold-light);
      letter-spacing: 0.02em;
    }
    .brand-chip img {
      width: 26px;
      height: 26px;
      border-radius: 7px;
      object-fit: cover;
      border: 1px solid rgba(245,194,66,0.45);
    }
    .direct-pill {
      font-size: 11px;
      font-weight: 700;
      color: var(--emerald-bright);
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.36);
      padding: 4px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .container {
      max-width: 640px;
      margin: 0 auto;
      padding: 20px 18px 54px;
    }
    .app-hero {
      display: flex;
      gap: 16px;
      align-items: center;
      margin-bottom: 18px;
    }
    .app-icon {
      width: 78px;
      height: 78px;
      border-radius: 20px;
      object-fit: cover;
      border: 1.5px solid rgba(245, 194, 66, 0.55);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55), 0 0 20px rgba(16, 185, 129, 0.22);
      flex-shrink: 0;
    }
    .app-title {
      margin: 0;
      font-size: 21px;
      font-weight: 800;
      line-height: 1.22;
      color: #fff;
      letter-spacing: -0.02em;
    }
    .dev-line {
      margin-top: 5px;
      font-size: 13px;
      font-weight: 700;
      color: var(--emerald-bright);
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    .pkg-tag {
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      background: rgba(255,255,255,0.06);
      padding: 2px 8px;
      border-radius: 6px;
    }
    .metrics-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      background: var(--card);
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 16px;
      padding: 12px 10px;
      margin-bottom: 16px;
      text-align: center;
    }
    .metric-val {
      font-size: 15px;
      font-weight: 800;
      color: var(--gold-light);
    }
    .metric-lbl {
      font-size: 11px;
      color: var(--muted);
      margin-top: 2px;
      font-weight: 600;
    }
    .cta-row {
      display: flex;
      gap: 10px;
      margin-bottom: 10px;
    }
    .install-btn {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background: linear-gradient(135deg, #10b981 0%, #059669 100%);
      border: 1.5px solid #6ee7b7;
      color: #fff;
      text-decoration: none;
      font-size: 15px;
      font-weight: 800;
      padding: 14px 18px;
      border-radius: 999px;
      box-shadow: 0 10px 26px rgba(16, 185, 129, 0.34);
      cursor: pointer;
    }
    .share-btn {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.16);
      color: var(--gold-light);
      font-size: 13px;
      font-weight: 700;
      padding: 0 16px;
      border-radius: 999px;
      cursor: pointer;
    }
    .mirror-note {
      font-size: 11.5px;
      color: var(--muted);
      text-align: center;
      margin-bottom: 20px;
    }
    .mirror-note a { color: var(--gold); text-decoration: underline; }
    .status-banner {
      display: none;
      margin-bottom: 14px;
      padding: 10px 14px;
      border-radius: 12px;
      background: rgba(16, 185, 129, 0.16);
      border: 1px solid rgba(110, 231, 183, 0.4);
      color: #d1fae5;
      font-size: 12.5px;
      font-weight: 600;
      text-align: center;
    }
    .section-title {
      font-size: 15px;
      font-weight: 800;
      color: #fff;
      margin: 20px 0 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .carousel {
      display: flex;
      gap: 12px;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      padding-bottom: 6px;
      scrollbar-width: none;
    }
    .carousel::-webkit-scrollbar { display: none; }
    .shot-card {
      flex: 0 0 230px;
      scroll-snap-align: start;
      border-radius: 16px;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.14);
      background: #0d161b;
      position: relative;
      height: 150px;
      box-shadow: 0 8px 20px rgba(0,0,0,0.45);
    }
    .shot-card img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .shot-cap {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      padding: 22px 10px 8px;
      background: linear-gradient(180deg, transparent, rgba(4, 12, 9, 0.94));
      font-size: 11.5px;
      font-weight: 700;
      color: var(--gold-light);
    }
    .panel {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 16px;
      margin-top: 14px;
    }
    .tag-row {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-top: 10px;
    }
    .tag {
      font-size: 11px;
      font-weight: 700;
      color: #e2e8f0;
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 999px;
      padding: 5px 10px;
    }
    .bullets {
      margin: 8px 0 0;
      padding-left: 18px;
      color: #cbd5e1;
      font-size: 13px;
      line-height: 1.55;
    }
    .bullets li { margin-bottom: 5px; }
    .steps {
      margin: 10px 0 0;
      padding-left: 18px;
      color: #e2e8f0;
      font-size: 12.5px;
      line-height: 1.55;
    }
    .foot {
      margin-top: 26px;
      text-align: center;
      font-size: 11.5px;
      color: var(--muted);
    }
    .foot a { color: var(--gold-light); text-decoration: none; margin: 0 8px; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand-chip">
        <img src="/download-media/app_icon.jpg" alt="AuraParty" />
        <span>AuraParty Official Portal</span>
      </div>
      <span class="direct-pill">Direct Android APK</span>
    </div>
  </header>

  <main class="container">
    <section class="app-hero">
      <img class="app-icon" src="/download-media/app_icon.jpg" alt="AuraParty App Icon" />
      <div>
        <h1 class="app-title">AuraParty - Voice Party & Games</h1>
        <div class="dev-line">
          <span>AuraParty Interactive</span>
          <span class="pkg-tag">com.auraparty.live</span>
        </div>
      </div>
    </section>

    <section class="metrics-bar">
      <div>
        <div class="metric-val">${sizeMb} MB</div>
        <div class="metric-lbl">Signed APK</div>
      </div>
      <div>
        <div class="metric-val">v${versionName}</div>
        <div class="metric-lbl">Build #${versionCode}</div>
      </div>
      <div>
        <div class="metric-val">18+</div>
        <div class="metric-lbl">Android 7.0+</div>
      </div>
    </section>

    <div id="dlStatus" class="status-banner"></div>

    <div class="cta-row">
      <a id="installCta" class="install-btn" href="/auraparty-app.apk" download="AuraParty-v${versionName}.apk">
        <span>Download APK (${sizeMb} MB)</span>
      </a>
      <button id="copyShareBtn" type="button" class="share-btn">Share</button>
    </div>

    <div class="mirror-note">
      Official signed release binary • <a href="${GITHUB_APK_RAW_URL}">Backup Mirror Link</a>
    </div>

    <div class="section-title">
      <span>Inside AuraParty</span>
      <span style="font-size:11.5px;color:#6ee7b7;font-weight:700">Live Voice • 24h Arena • Games</span>
    </div>
    <section class="carousel">
      <div class="shot-card">
        <img src="/download-media/splash_royal_v114.jpg" alt="Royal Launch Stage" />
        <div class="shot-cap">Gemini Royal Launch Experience</div>
      </div>
      <div class="shot-card">
        <img src="/download-media/event_championship_banner.jpg" alt="24h Events Arena" />
        <div class="shot-cap">24h Events • Win Frames & Rides</div>
      </div>
      <div class="shot-card">
        <img src="/download-media/banner_dragon.jpg" alt="3D Gifts & Cars" />
        <div class="shot-cap">Luxury Gifts & VIP Hypercars</div>
      </div>
      <div class="shot-card">
        <img src="/download-media/game_lion_tiger.jpg" alt="Multiplayer Arena" />
        <div class="shot-cap">Ludo, Carrom, UNO & 9 Games</div>
      </div>
      <div class="shot-card">
        <img src="/download-media/game_teen_patti.jpg" alt="Family & Agency" />
        <div class="shot-cap">Agencies, Family Clans & VIP Tiers</div>
      </div>
    </section>

    <section class="panel">
      <div class="section-title" style="margin:0 0 6px">What's New in v${versionName}</div>
      <ul class="bullets">
        <li><strong>24-Hour Competitive Events Hub:</strong> Compete daily in gifting, arcade & host tasks to unlock free Frames, Entrance Rides & Coins automatically.</li>
        <li><strong>Redesigned Aura Launch:</strong> Unified seamless obsidian-gold animated launch screen.</li>
        <li><strong>Audience-First Room Entry:</strong> Enter rooms comfortably in chat first, tap any open seat to speak, or request Host approval on locked seats.</li>
        <li><strong>Multiplayer & Social Hub:</strong> Real-time WebRTC voice stages, Ludo, Carrom, Royal UNO, Agencies & Family Clans.</li>
      </ul>
      <div class="tag-row">
        <span class="tag">Live Voice Rooms</span>
        <span class="tag">Multiplayer Games</span>
        <span class="tag">24h Leaderboards</span>
        <span class="tag">Direct Release APK</span>
      </div>
    </section>

    <section class="panel">
      <div class="section-title" style="margin:0 0 4px">How to Install Android APK</div>
      <div style="font-size:12px;color:#94a3b8;">Direct release package built by AuraParty Interactive (no external store required):</div>
      <ol class="steps">
        <li>Tap <strong>Download APK (${sizeMb} MB)</strong> above and wait for download to finish.</li>
        <li>Open the downloaded <code>AuraParty-v${versionName}.apk</code> file from your browser notification.</li>
        <li>If Android asks for permission, tap <strong>Settings</strong> → enable <strong>Allow from this source</strong> → tap <strong>Install</strong>.</li>
      </ol>
    </section>

    <footer class="foot">
      <div>AuraParty Interactive • Official Direct Distribution</div>
      <div style="margin-top:8px">
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
        <a href="/delete-account">Account Deletion</a>
      </div>
    </footer>
  </main>

  <script>
    (function () {
      var banner = document.getElementById('dlStatus');
      function showStatus(text) {
        if (!banner) return;
        banner.textContent = text;
        banner.style.display = 'block';
      }
      var btn = document.getElementById('installCta');
      if (btn) {
        btn.addEventListener('click', function () {
          showStatus('Downloading AuraParty-v${versionName}.apk (${sizeMb} MB)... Check browser downloads if prompt closes.');
        });
      }
      var shareBtn = document.getElementById('copyShareBtn');
      if (shareBtn) {
        shareBtn.addEventListener('click', function () {
          if (navigator.share) {
            navigator.share({ title: 'AuraParty v${versionName}', text: 'Download AuraParty Official Android App', url: window.location.href }).catch(function () {});
            return;
          }
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(window.location.href).then(function () {
              showStatus('Download page link copied! Share it anytime.');
            }).catch(function () {
              showStatus('Link: ' + window.location.href);
            });
          } else {
            showStatus('Link: ' + window.location.href);
          }
        });
      }
    })();
  </script>
</body>
</html>`);
  });

  return router;
}
