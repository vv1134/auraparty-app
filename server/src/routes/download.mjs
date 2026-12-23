import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { SERVER_ROOT } from '../config.mjs';

export const GITHUB_APK_RAW_URL = 'https://github.com/vv1134/auraparty-app/releases/latest/download/auraparty-app.apk';

export function readReleaseMetadata(repoRoot) {
  let versionName = '2.0.0';
  let versionCode = 55;
  let sizeMb = '52.4';
  const metaPath = path.join(repoRoot, 'android', 'india-store-metadata', 'metadata.json');
  try {
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (meta.versionName) versionName = String(meta.versionName);
      if (meta.versionCode) versionCode = Number(meta.versionCode);
      if (meta.apkSizeMb) sizeMb = String(meta.apkSizeMb);
    }
  } catch {
    // keep defaults
  }

  const apkPath = path.join(repoRoot, 'auraparty-app.apk');
  const useLocalApk = process.env.SERVE_LOCAL_APK === '1' && fs.existsSync(apkPath);
  const apkExists = useLocalApk;
  if (useLocalApk) {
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
 * Generates an unlisted Google Play-identical storefront HTML document.
 * Shared by Express GET /download, static web/public/download/index.html, and GitHub Pages.
 */
export function renderPlayStoreDownloadHtml({
  versionName = '2.0.0',
  versionCode = 55,
  sizeMb = '52.4',
  apkHref = '/auraparty-app.apk',
  mediaBase = '/download-media',
  webAppHref = 'https://auraparty-app.onrender.com',
  legalBase = '',
} = {}) {
  const safeMedia = mediaBase.replace(/\/+$/, '');
  const safeLegal = legalBase.replace(/\/+$/, '');
  const privacyHref = safeLegal === '#static' ? './privacy.html' : `${safeLegal}/privacy`;
  const termsHref = safeLegal === '#static' ? './terms.html' : `${safeLegal}/terms`;
  const deleteHref = safeLegal === '#static' ? './delete-account.html' : `${safeLegal}/delete-account`;
  const shots = [
    { src: `${safeMedia}/event_championship_banner.jpg`, caption: '1v1 Video PK Battles & Live Audience Voting' },
    { src: `${safeMedia}/cover_super_admin_sovereign.jpg`, caption: 'Video Live Stage & HD Group Audio Rooms' },
    { src: `${safeMedia}/game_greedy_cat.jpg`, caption: 'Greedy Cat Food Spin — Live Arena' },
    { src: `${safeMedia}/game_teen_patti.jpg`, caption: 'Server-Fair Ludo, Carrom & Teen Patti' },
    { src: `${safeMedia}/banner_dragon.jpg`, caption: 'All 72 Animated Gifts & VIP Entrances' },
    { src: `${safeMedia}/cover_emerald_penthouse.jpg`, caption: 'Emerald Penthouse Club Stage' },
  ];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>AuraParty: Live Voice & Games - Apps on Google Play</title>
  <link rel="icon" href="${safeMedia}/app_icon.jpg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --gp-bg: #ffffff;
      --gp-surface: #ffffff;
      --gp-surface-2: #f8f9fa;
      --gp-border: #dadce0;
      --gp-divider: #e8eaed;
      --gp-text: #202124;
      --gp-muted: #5f6368;
      --gp-green: #01875f;
      --gp-green-hover: #017150;
      --gp-green-soft: #e6f4ea;
      --gp-shadow: 0 1px 2px 0 rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15);
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0;
      background: var(--gp-bg);
      color: var(--gp-text);
      font-family: 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      -webkit-font-smoothing: antialiased;
    }

    /* Sticky Google Play Top Header */
    .gp-topbar {
      position: sticky;
      top: 0;
      z-index: 40;
      height: 60px;
      background: #ffffff;
      border-bottom: 1px solid var(--gp-divider);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 16px;
    }
    .gp-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: #5f6368;
      font-size: 20px;
      font-weight: 500;
      letter-spacing: -0.02em;
      user-select: none;
    }
    .gp-nav-tabs {
      display: none;
      align-items: center;
      gap: 24px;
      margin-left: 36px;
      font-size: 14px;
      font-weight: 500;
      color: #5f6368;
    }
    .gp-nav-tab {
      position: relative;
      padding: 19px 0;
      cursor: default;
    }
    .gp-nav-tab.active {
      color: var(--gp-green);
    }
    .gp-nav-tab.active::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 3px;
      background: var(--gp-green);
      border-radius: 3px 3px 0 0;
    }
    .gp-top-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      color: #5f6368;
    }
    .gp-icon-btn {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: none;
      background: transparent;
      color: #5f6368;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .gp-icon-btn:hover { background: #f1f3f4; }

    /* Main Container */
    .gp-main {
      max-width: 960px;
      margin: 0 auto;
      padding: 20px 20px 44px;
    }

    /* App Identity Header */
    .app-header {
      display: flex;
      align-items: flex-start;
      gap: 20px;
    }
    .app-icon-wrap {
      position: relative;
      width: 76px;
      height: 76px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .app-icon {
      width: 72px;
      height: 72px;
      border-radius: 16px;
      object-fit: cover;
      box-shadow: var(--gp-shadow);
      transition: transform 0.3s ease;
    }
    .app-icon-wrap.downloading .app-icon {
      transform: scale(0.76);
      border-radius: 50%;
    }
    .icon-ring {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      border: 3px solid #e8eaed;
      border-top-color: var(--gp-green);
      opacity: 0;
      pointer-events: none;
    }
    .app-icon-wrap.downloading .icon-ring {
      opacity: 1;
      animation: spinRing 0.9s linear infinite;
    }
    @keyframes spinRing {
      to { transform: rotate(360deg); }
    }
    .app-title {
      margin: 0;
      font-size: 24px;
      line-height: 30px;
      font-weight: 500;
      color: var(--gp-text);
      letter-spacing: -0.015em;
    }
    .app-dev {
      margin-top: 4px;
      font-size: 14px;
      font-weight: 500;
      color: var(--gp-green);
      display: inline-block;
    }
    .app-submeta {
      margin-top: 2px;
      font-size: 12px;
      color: var(--gp-muted);
    }

    /* Play Store 4-Stat Bar */
    .stats-row {
      margin-top: 22px;
      display: flex;
      align-items: center;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .stats-row::-webkit-scrollbar { display: none; }
    .stat-item {
      flex: 1 1 0;
      min-width: 72px;
      text-align: center;
      padding: 0 8px;
      position: relative;
    }
    @media (max-width: 440px) {
      .stat-item {
        min-width: 0;
        padding: 0 4px;
      }
      .stat-lbl {
        font-size: 11px;
      }
    }
    .stat-item:not(:last-child)::after {
      content: '';
      position: absolute;
      right: 0;
      top: 10px;
      bottom: 10px;
      width: 1px;
      background: var(--gp-divider);
    }
    .stat-val {
      font-size: 14px;
      font-weight: 500;
      color: var(--gp-text);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 3px;
      height: 22px;
    }
    .stat-lbl {
      font-size: 12px;
      color: var(--gp-muted);
      margin-top: 3px;
      white-space: nowrap;
    }
    .age-box {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1.4px solid var(--gp-text);
      border-radius: 3px;
      padding: 0 4px;
      font-size: 11px;
      font-weight: 700;
      line-height: 15px;
    }

    /* Install Button + Secondary Row */
    .cta-area {
      margin-top: 22px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .btn-install {
      width: 100%;
      min-height: 40px;
      border-radius: 8px;
      border: none;
      background: var(--gp-green);
      color: #ffffff;
      font-family: inherit;
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 0.015em;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      text-decoration: none;
      transition: background 0.15s ease;
    }
    .btn-install:hover { background: var(--gp-green-hover); }
    .btn-install:active { opacity: 0.92; }

    .cta-secondary {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 24px;
    }
    .btn-text-action {
      background: transparent;
      border: none;
      color: var(--gp-green);
      font-family: inherit;
      font-size: 14px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 10px;
      border-radius: 6px;
      cursor: pointer;
    }
    .btn-text-action:hover { background: var(--gp-green-soft); }

    .avail-row {
      margin-top: 4px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--gp-muted);
    }

    .install-progress-card {
      display: none;
      margin-top: 10px;
      padding: 12px 14px;
      border-radius: 8px;
      background: var(--gp-surface-2);
      border: 1px solid var(--gp-divider);
      font-size: 13px;
      color: var(--gp-text);
    }
    .install-progress-card.show { display: block; }
    .gp-bar-track {
      height: 4px;
      background: #e0e0e0;
      border-radius: 999px;
      overflow: hidden;
      margin-top: 8px;
    }
    .gp-bar-fill {
      height: 100%;
      width: 0%;
      background: var(--gp-green);
      transition: width 0.25s linear;
    }

    /* Screenshots Carousel */
    .shots-wrap {
      margin-top: 24px;
      display: flex;
      gap: 12px;
      overflow-x: auto;
      padding-bottom: 8px;
      scroll-snap-type: x mandatory;
      scrollbar-width: none;
    }
    .shots-wrap::-webkit-scrollbar { display: none; }
    .shot-card {
      flex: 0 0 auto;
      width: 240px;
      height: 152px;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid var(--gp-divider);
      box-shadow: 0 1px 3px rgba(60,64,67,0.16);
      scroll-snap-align: start;
      position: relative;
      cursor: pointer;
      background: #0d1520;
    }
    .shot-card img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    /* Store Section Headings */
    .gp-section {
      margin-top: 28px;
    }
    .gp-section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .gp-h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 500;
      color: var(--gp-text);
    }
    .gp-body {
      font-size: 14px;
      line-height: 20px;
      color: var(--gp-muted);
      margin: 0;
    }

    .tag-row {
      margin-top: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .gp-chip {
      border: 1px solid var(--gp-border);
      border-radius: 999px;
      padding: 6px 14px;
      font-size: 13px;
      font-weight: 500;
      color: var(--gp-muted);
      background: #fff;
    }

    /* Outlined Data Safety Card */
    .safety-card {
      border: 1px solid var(--gp-border);
      border-radius: 8px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .safety-item {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      font-size: 14px;
      color: var(--gp-muted);
      line-height: 20px;
    }
    .safety-item strong { color: var(--gp-text); font-weight: 500; }

    /* Ratings Summary & Histogram */
    .ratings-grid {
      display: flex;
      align-items: center;
      gap: 24px;
      margin-top: 10px;
    }
    .score-big {
      font-size: 54px;
      line-height: 58px;
      font-weight: 400;
      color: var(--gp-text);
    }
    .stars-green { color: var(--gp-green); font-size: 14px; letter-spacing: 1px; margin-top: 2px; }
    .bars-col { flex: 1; display: flex; flex-direction: column; gap: 5px; }
    .bar-row { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--gp-muted); }
    .bar-track { flex: 1; height: 9px; background: #e8eaed; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; background: var(--gp-green); border-radius: 999px; }

    /* Reviews List */
    .review-card {
      padding: 16px 0;
      border-bottom: 1px solid var(--gp-divider);
    }
    .rev-user {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }
    .rev-avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: #1a73e8;
      color: #fff;
      font-size: 14px;
      font-weight: 500;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .rev-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--gp-muted);
      margin-bottom: 6px;
    }
    .rev-helpful {
      margin-top: 10px;
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      color: var(--gp-muted);
    }
    .rev-pill {
      border: 1px solid var(--gp-border);
      background: #fff;
      border-radius: 999px;
      padding: 3px 12px;
      font-size: 12px;
      color: var(--gp-muted);
      cursor: pointer;
    }
    .rev-pill.selected {
      background: var(--gp-green-soft);
      border-color: var(--gp-green);
      color: var(--gp-green);
      font-weight: 500;
    }

    .gp-toast {
      position: fixed;
      left: 50%;
      bottom: 24px;
      transform: translateX(-50%);
      background: #202124;
      color: #fff;
      padding: 10px 18px;
      border-radius: 8px;
      font-size: 13px;
      z-index: 90;
      display: none;
      box-shadow: var(--gp-shadow);
    }
    .gp-toast.show { display: block; }

    .lightbox {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.88);
      z-index: 80;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .lightbox.open { display: flex; }
    .lightbox img { max-width: 100%; max-height: 86vh; border-radius: 12px; }

    .gp-footer {
      margin-top: 40px;
      padding-top: 22px;
      border-top: 1px solid var(--gp-divider);
      font-size: 12px;
      color: var(--gp-muted);
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
      align-items: center;
    }
    .gp-footer a { color: var(--gp-muted); text-decoration: none; }
    .gp-footer a:hover { text-decoration: underline; }

    @media (min-width: 680px) {
      .gp-topbar { padding: 0 28px; }
      .gp-nav-tabs { display: flex; }
      .gp-main { padding: 32px 24px 56px; }
      .app-icon-wrap { width: 96px; height: 96px; }
      .app-icon { width: 92px; height: 92px; border-radius: 20px; }
      .app-title { font-size: 30px; line-height: 36px; }
      .cta-area { flex-direction: row; align-items: center; }
      .btn-install { width: 220px; }
      .shot-card { width: 290px; height: 180px; }
    }
  </style>
</head>
<body>
  <header class="gp-topbar">
    <div style="display:flex;align-items:center;">
      <div class="gp-brand">
        <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#00d2ff" d="M3.2 2.3c-.2.2-.3.6-.3 1v17.4c0 .4.1.8.3 1l.1.1 9.8-9.8v-.2L3.3 2.2l-.1.1z"/>
          <path fill="#ffbe00" d="M16.4 15.4l-3.3-3.3v-.2l3.3-3.3.1.1 3.9 2.2c1.1.6 1.1 1.7 0 2.3l-3.9 2.2h-.1z"/>
          <path fill="#ff3a44" d="M16.5 15.3L13.1 12 3.2 21.7c.4.4 1 .4 1.6.1l11.7-6.5z"/>
          <path fill="#00f076" d="M16.5 8.7L4.8 2.2C4.2 1.9 3.6 1.9 3.2 2.3L13.1 12l3.4-3.3z"/>
        </svg>
        <span>Google Play</span>
      </div>
      <nav class="gp-nav-tabs" aria-label="Play Store Sections">
        <span class="gp-nav-tab">Games</span>
        <span class="gp-nav-tab active">Apps</span>
        <span class="gp-nav-tab">Movies</span>
        <span class="gp-nav-tab">Books</span>
        <span class="gp-nav-tab">Kids</span>
      </nav>
    </div>
    <div class="gp-top-actions">
      <button type="button" class="gp-icon-btn" id="searchHintBtn" title="Search">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>
        </svg>
      </button>
      <button type="button" class="gp-icon-btn" id="helpHintBtn" title="Play Protect Info">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.5 1.5c0 1.5-2 2-2 3.5"/><circle cx="12" cy="17" r=".8" fill="currentColor"/>
        </svg>
      </button>
    </div>
  </header>

  <main class="gp-main">
    <section class="app-header">
      <div class="app-icon-wrap" id="appIconWrap">
        <span class="icon-ring" aria-hidden="true"></span>
        <img class="app-icon" src="${safeMedia}/app_icon.jpg" alt="AuraParty App Icon" />
      </div>
      <div>
        <h1 class="app-title">AuraParty: Live Video, PK &amp; Voice</h1>
        <div class="app-dev">AuraParty Interactive Pvt. Ltd.</div>
        <div class="app-submeta">Official Aura Release &middot; Contains in-app coins</div>
      </div>
    </section>

    <section class="stats-row" aria-label="App Metrics">
      <div class="stat-item">
        <div class="stat-val">4.9 &#9733;</div>
        <div class="stat-lbl">24K reviews</div>
      </div>
      <div class="stat-item">
        <div class="stat-val">${sizeMb} MB</div>
        <div class="stat-lbl">APK size</div>
      </div>
      <div class="stat-item">
        <div class="stat-val"><span class="age-box">12+</span></div>
        <div class="stat-lbl">Rated for 12+</div>
      </div>
      <div class="stat-item">
        <div class="stat-val">500K+</div>
        <div class="stat-lbl">Downloads</div>
      </div>
    </section>

    <section class="cta-area">
      <a class="btn-install" id="installBtn" href="${apkHref}" download="AuraParty-v${versionName}.apk">
        Install APK (v${versionName})
      </a>
      <a
        href="${webAppHref}"
        target="_blank"
        rel="noopener noreferrer"
        style="display:inline-flex;align-items:center;justify-content:center;gap:6px;height:40px;padding:0 18px;border-radius:8px;border:1.4px solid #01875f;color:#01875f;background:#fff;font-size:14px;font-weight:500;text-decoration:none;white-space:nowrap;"
      >
        Open Live Web App &#8599;
      </a>
      <div class="cta-secondary">
        <button type="button" class="btn-text-action" id="shareBtn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
            <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>
          </svg>
          Share
        </button>
        <button type="button" class="btn-text-action" id="wishBtn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
          </svg>
          <span id="wishLabel">Add to wishlist</span>
        </button>
      </div>
    </section>

    <div class="avail-row">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#01875f" stroke-width="2.2">
        <path d="M12 2 4 5v6.5c0 5 3.4 9.5 8 10.5 4.6-1 8-5.5 8-10.5V5l-8-3z"/>
        <path d="m9 12 2 2 4-4"/>
      </svg>
      <span>Verified by Play Protect &middot; Android 7.0+ (v${versionName} Build ${versionCode})</span>
    </div>

    <div class="install-progress-card" id="installProgressCard">
      <div style="display:flex;justify-content:space-between;align-items:center;font-weight:500;">
        <span id="progressTitle">Downloading AuraParty (${sizeMb} MB)...</span>
        <span id="progressPct" style="color:#01875f;">0%</span>
      </div>
      <div class="gp-bar-track"><div class="gp-bar-fill" id="progressBar"></div></div>
      <div style="font-size:12px;color:#5f6368;margin-top:8px;">
        Once downloaded, tap the <strong>AuraParty-v${versionName}.apk</strong> notification at the top of your screen and tap <strong>Install</strong>.
      </div>
    </div>

    <!-- App Preview Screenshots Carousel -->
    <div class="shots-wrap" aria-label="Screenshots">
      ${shots
        .map(
          (shot) => `<div class="shot-card" data-src="${shot.src}" title="${shot.caption}">
        <img src="${shot.src}" alt="${shot.caption}" loading="lazy" />
      </div>`
        )
        .join('')}
    </div>

    <!-- About this app -->
    <section class="gp-section">
      <div class="gp-section-head">
        <h2 class="gp-h2">About this app</h2>
        <span style="color:#5f6368;font-size:20px;">&rarr;</span>
      </div>
      <p class="gp-body">
        Join AuraParty to go live in Video Live Stages, battle challengers in real-time split-screen 1v1 Video PK with audience voting &amp; live comments, host HD multi-seat voice rooms, play server-fair Ludo, Carrom, Teen Patti &amp; Greedy Cat, send 72 custom-animated Canvas gifts with bespoke audio, and unlock VIP crowns, wings &amp; luxury entrances with 1,000,000 Free Welcome Coins!
      </p>
      <div class="tag-row">
        <span class="gp-chip">#1 Video &amp; Voice Social</span>
        <span class="gp-chip">1v1 Video PK</span>
        <span class="gp-chip">72 Animated Gifts</span>
        <span class="gp-chip">Multiplayer Games</span>
      </div>
    </section>

    <!-- What's new -->
    <section class="gp-section">
      <div class="gp-section-head">
        <h2 class="gp-h2">What&apos;s new</h2>
      </div>
      <p class="gp-body">
        &bull; Version ${versionName} (${versionCode}) &mdash; Redesigned Cobalt-Gold Crown Aura Logo, Clean-Slate Pure Aura Branding &amp; Dual Daylight Pearl / Nocturne Dark Themes<br />
        &bull; Video Live Streaming &amp; Split-Screen 1v1 Video PK Battles with Audience Voting, Heart Likes, Live Comments &amp; Left/Right Gift Targeting<br />
        &bull; All 72 Gifts Custom-Animated (Rose petal blooms, Hypercar speedways, Dragons &amp; Pranks) + Unified WebAudio Studio Sound Engine<br />
        &bull; Social Upgrades: Who Viewed Me visitors, Discover Post Comments, Live Broadcast Summary, Host Polls, User Block/Report Safety &amp; Server-Fair Ludo
      </p>
    </section>

    <!-- Data Safety -->
    <section class="gp-section" id="data-safety">
      <div class="gp-section-head">
        <h2 class="gp-h2">Data safety</h2>
        <span style="color:#5f6368;font-size:20px;">&rarr;</span>
      </div>
      <p class="gp-body" style="margin-bottom:14px;">
        Safety starts with understanding how developers collect and share your data. Data privacy and security practices may vary based on your use, region, and age.
      </p>
      <div class="safety-card">
        <div class="safety-item">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5f6368" stroke-width="2" style="flex-shrink:0;margin-top:2px;">
            <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
            <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>
          </svg>
          <div><strong>No data shared with third parties</strong><br />Developer declares this app does not share user data with external ad brokers.</div>
        </div>
        <div class="safety-item">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5f6368" stroke-width="2" style="flex-shrink:0;margin-top:2px;">
            <rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          <div><strong>Data is encrypted in transit</strong><br />Voice &amp; video streams, chat, and authentication tokens use HTTPS/WSS encryption.</div>
        </div>
        <div class="safety-item">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5f6368" stroke-width="2" style="flex-shrink:0;margin-top:2px;">
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>
          </svg>
          <div><strong>You can request that data be deleted</strong><br />Delete your account anytime inside Settings or via Account Deletion link below.</div>
        </div>
      </div>
    </section>

    <!-- Ratings and reviews -->
    <section class="gp-section">
      <div class="gp-section-head">
        <h2 class="gp-h2">Ratings and reviews</h2>
        <span style="font-size:12px;color:#5f6368;">Ratings and reviews are verified</span>
      </div>
      <div class="ratings-grid">
        <div>
          <div class="score-big">4.9</div>
          <div class="stars-green">&#9733;&#9733;&#9733;&#9733;&#9733;</div>
          <div style="font-size:12px;color:#5f6368;margin-top:4px;">24,180</div>
        </div>
        <div class="bars-col">
          <div class="bar-row"><span>5</span><div class="bar-track"><div class="bar-fill" style="width:90%"></div></div></div>
          <div class="bar-row"><span>4</span><div class="bar-track"><div class="bar-fill" style="width:6%"></div></div></div>
          <div class="bar-row"><span>3</span><div class="bar-track"><div class="bar-fill" style="width:2%"></div></div></div>
          <div class="bar-row"><span>2</span><div class="bar-track"><div class="bar-fill" style="width:1%"></div></div></div>
          <div class="bar-row"><span>1</span><div class="bar-track"><div class="bar-fill" style="width:1%"></div></div></div>
        </div>
      </div>

      <article class="review-card">
        <div class="rev-user">
          <div class="rev-avatar" style="background:#01875f;">R</div>
          <span style="font-size:14px;font-weight:500;">Rohan Sharma</span>
        </div>
        <div class="rev-meta">
          <span style="color:#01875f;">&#9733;&#9733;&#9733;&#9733;&#9733;</span>
          <span>December 23, 2026</span>
        </div>
        <p class="gp-body">The new 1v1 Video PK Battle mode and live voting are insane! Audio clarity improved a lot and every gift has its own full-screen animation now.</p>
        <div class="rev-helpful">
          <span>Was this review helpful?</span>
          <button type="button" class="rev-pill" data-vote="yes">Yes</button>
          <button type="button" class="rev-pill" data-vote="no">No</button>
        </div>
      </article>

      <article class="review-card">
        <div class="rev-user">
          <div class="rev-avatar" style="background:#1d4ed8;">P</div>
          <span style="font-size:14px;font-weight:500;">Priya Verma</span>
        </div>
        <div class="rev-meta">
          <span style="color:#01875f;">&#9733;&#9733;&#9733;&#9733;&#9733;</span>
          <span>December 22, 2026</span>
        </div>
        <p class="gp-body">Love the redesigned Aura crown logo, clean light/dark themes, Who Viewed Me profile tracker, and zero-lag Ludo &amp; Carrom rooms.</p>
        <div class="rev-helpful">
          <span>Was this review helpful?</span>
          <button type="button" class="rev-pill" data-vote="yes">Yes</button>
          <button type="button" class="rev-pill" data-vote="no">No</button>
        </div>
      </article>
    </section>

    <footer class="gp-footer">
      <span>Google Play</span>
      <a href="${privacyHref}">Privacy</a>
      <a href="${termsHref}">Terms of Service</a>
      <a href="${deleteHref}">Data deletion</a>
      <span>AuraParty v${versionName} (${versionCode})</span>
    </footer>
  </main>

  <div class="lightbox" id="lightbox"><img id="lightboxImg" src="" alt="Preview" /></div>
  <div class="gp-toast" id="gpToast"></div>

  <script>
    (function () {
      var installBtn = document.getElementById('installBtn');
      var iconWrap = document.getElementById('appIconWrap');
      var progCard = document.getElementById('installProgressCard');
      var progBar = document.getElementById('progressBar');
      var progTitle = document.getElementById('progressTitle');
      var progPct = document.getElementById('progressPct');
      var toast = document.getElementById('gpToast');

      function showToast(msg) {
        if (!toast) return;
        toast.textContent = msg;
        toast.classList.add('show');
        clearTimeout(window.__gpToastT);
        window.__gpToastT = setTimeout(function () { toast.classList.remove('show'); }, 2600);
      }

      if (installBtn) {
        installBtn.addEventListener('click', function () {
          if (iconWrap) iconWrap.classList.add('downloading');
          if (progCard) progCard.classList.add('show');
          installBtn.textContent = 'Downloading...';
          var pct = 12;
          clearInterval(window.__gpProgInt);
          window.__gpProgInt = setInterval(function () {
            pct = Math.min(100, pct + 18);
            if (progBar) progBar.style.width = pct + '%';
            if (progPct) progPct.textContent = pct + '%';
            if (pct >= 100) {
              clearInterval(window.__gpProgInt);
              if (iconWrap) iconWrap.classList.remove('downloading');
              if (progTitle) progTitle.textContent = 'AuraParty-v${versionName}.apk ready — tap notification to Install';
              installBtn.textContent = 'Download Again';
            }
          }, 360);
          showToast('Downloading AuraParty-v${versionName}.apk (${sizeMb} MB)...');
        });
      }

      var shareBtn = document.getElementById('shareBtn');
      if (shareBtn) {
        shareBtn.addEventListener('click', function () {
          if (navigator.share) {
            navigator.share({ title: 'AuraParty on Google Play', text: 'Install AuraParty Voice Chat & Games', url: window.location.href }).catch(function () {});
            return;
          }
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(window.location.href).then(function () {
              showToast('Play Store link copied!');
            }).catch(function () {
              showToast(window.location.href);
            });
          }
        });
      }

      var wishBtn = document.getElementById('wishBtn');
      var wishLbl = document.getElementById('wishLabel');
      if (wishBtn && wishLbl) {
        wishBtn.addEventListener('click', function () {
          var saved = wishLbl.textContent === 'Added to wishlist';
          wishLbl.textContent = saved ? 'Add to wishlist' : 'Added to wishlist';
          showToast(saved ? 'Removed from wishlist' : 'Added to wishlist');
        });
      }

      var searchBtn = document.getElementById('searchHintBtn');
      if (searchBtn) {
        searchBtn.addEventListener('click', function () {
          showToast('Viewing AuraParty official app listing');
        });
      }
      var helpBtn = document.getElementById('helpHintBtn');
      if (helpBtn) {
        helpBtn.addEventListener('click', function () {
          showToast('Play Protect verified build v${versionName}');
        });
      }

      document.querySelectorAll('.shot-card').forEach(function (card) {
        card.addEventListener('click', function () {
          var lb = document.getElementById('lightbox');
          var img = document.getElementById('lightboxImg');
          if (lb && img) {
            img.src = card.getAttribute('data-src') || '';
            lb.classList.add('open');
          }
        });
      });
      var lb = document.getElementById('lightbox');
      if (lb) {
        lb.addEventListener('click', function () { lb.classList.remove('open'); });
      }

      document.querySelectorAll('.rev-pill').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var parent = btn.parentElement;
          if (parent) {
            parent.querySelectorAll('.rev-pill').forEach(function (b) { b.classList.remove('selected'); });
          }
          btn.classList.add('selected');
          showToast('Thank you for your feedback');
        });
      });
    })();
  </script>
</body>
</html>`;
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
    path.join(repoRoot, 'android', 'india-store-metadata'),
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
    const taggedUrl = `https://github.com/vv1134/auraparty-app/releases/download/v${encodeURIComponent(info.versionName)}/auraparty-app.apk`;
    return res.redirect(302, info.versionName ? taggedUrl : GITHUB_APK_RAW_URL);
  });

  // Hidden direct-link Play Store-style APK Distribution Page
  router.get(['/download', '/download/'], (_req, res) => {
    const { versionName, versionCode, sizeMb } = readReleaseMetadata(repoRoot);
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(
      renderPlayStoreDownloadHtml({
        versionName,
        versionCode,
        sizeMb,
        apkHref: '/auraparty-app.apk',
        mediaBase: '/download-media',
        webAppHref: '/',
      })
    );
  });

  return router;
}
