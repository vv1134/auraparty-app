# AuraParty — Free Hosting & Testing Guide (HTTPS + Live Mic + WebSockets)

Because AuraParty uses a **Node.js backend (`express` + `ws` WebSockets + `node:sqlite`)**, **live WebRTC voice rooms**, and **file uploads (`/uploads`)**, it needs a **Node.js host with WebSockets + automatic HTTPS** (static-only hosts like GitHub Pages or Netlify cannot run WebSockets or SQLite).

---

## Option 1: Free Cloud Hosting on Render.com (Recommended for Testing Anywhere)

Render provides a **Free Web Service** with automatic trusted **HTTPS (`https://...`) and WSS (`wss://...`)**—meaning **Microphone Permission & 2-phone Voice Chat work cleanly on any mobile browser without SSL warnings!**

### Step-by-Step Deployment on Render:
1. **Push this project (`auraparty-app/`) to a GitHub repository** (make sure `server/data/` and `node_modules/` are NOT committed; `.env` is excluded).
2. Create a free account at **https://render.com** and connect your GitHub account.
3. Click **New + → Web Service** (or **Blueprint** to auto-read `render.yaml`), and select your repository.
4. Set these exact settings (if configuring manually):
   - **Environment / Runtime**: `Node` (Node 22+ via `.node-version`, or `NODE_VERSION=22`)
   - **Root Directory**: *(leave empty / blank — do NOT set to `web`)*
   - **Build Command**:
     ```bash
     npm install -g pnpm && pnpm --dir server install --prod && pnpm --dir web install --prod=false && pnpm --dir web build
     ```
   - **Start Command**:
     ```bash
     node server/src/index.mjs
     ```
   - **Instance Type**: `Free`
5. Add **Environment Variables** in Render Dashboard:
   - `NODE_ENV` = `production`
   - `ENABLE_LOCAL_HTTPS` = `false` *(Render provides real HTTPS on its edge proxy)*
   - `CASHFREE_ENV` = `sandbox` *(switch to `production` only after adding live Cashfree Merchant KYC keys)*
   - `JWT_SECRET` = `<any long random string>`
   - `ADMIN_EMAIL` = `admin@auraparty.app`
   - `ADMIN_PASSWORD` = `<your-strong-admin-password>`
   - `PUBLIC_BASE_URL` = `https://<your-service-name>.onrender.com`
6. Click **Deploy Web Service**.
7. Once live, open `https://<your-service-name>.onrender.com` on **both phones**:
   - **Important Free-Tier Caveat:** Render's Free plan sleeps after 15 minutes of inactivity (first load takes ~30–50s to wake up), and the local disk (`auraparty.db` / uploaded avatars) resets on service restarts/redeploys unless you upgrade to a paid persistent disk or connect an external database. For **prototype testing**, it works 100% free!

---

## Option 2: Free Hosting on Koyeb (Alternative Node Host)

1. Push the repository to GitHub.
2. Sign up at **https://www.koyeb.com** (Free Web Service / Nano tier).
3. Choose **GitHub** repo → Builder: **Buildpack**:
   - Build command: `pnpm --dir server install && pnpm --dir web install && pnpm --dir web build`
   - Run command: `node server/src/index.mjs`
   - Port: `4000`
4. Set the same environment variables (`NODE_ENV=production`, `ENABLE_LOCAL_HTTPS=false`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `JWT_SECRET`, `CASHFREE_ENV=sandbox`).
5. Open your generated `https://...koyeb.app` URL on any phone to test live Mic, WebRTC Voice, Gifts, and Admin Panel!

---

## Option 3: Netlify CDN Frontend + Render Backend (Recommended Split Setup)

Because Netlify hosts static/CDN frontends and does not run long-lived `ws` WebSocket rooms or SQLite, AuraParty uses **`netlify.toml`** at the repository root so the **Web Client (`web/dist`)** deploys on Netlify while real-time WebSockets (`wss://auraparty-app.onrender.com/ws`), REST APIs (`/api/*`), Postgres DB, and `/uploads` connect automatically to your live Render backend.

### 1-Click GitHub Deploy on Netlify:
1. Go to **https://app.netlify.com** → **Add new site** → **Import an existing project**.
2. Choose **GitHub** and select **`vv1134/auraparty-app`**.
3. Netlify automatically reads **`netlify.toml`** — leave all build fields as auto-detected:
   - **Base directory**: *(blank / repo root)*
   - **Build command**: `(command -v pnpm >/dev/null || npm install -g pnpm@12.22.0) && pnpm --dir web install --prod=false && pnpm --dir web run build`
   - **Publish directory**: `web/dist`
   - **Environment variables** (pre-filled via `netlify.toml`, change only if you move your backend):
     - `NODE_VERSION` = `22`
     - `VITE_CLOUD_SERVER_URL` = `https://auraparty-app.onrender.com`
4. Click **Deploy site**. Once live, `https://<your-site>.netlify.app` automatically connects to Render (`https://auraparty-app.onrender.com`) with HTTPS + live Mic/WebRTC + WebSocket chatrooms.

---

## Option 4: Instant Local Wi-Fi HTTPS Testing (Right Now on Same Wi-Fi)

Your running server already opens **both**:
- Local Host Phone (no SSL warning): `http://localhost:4000`
- Local Wi-Fi HTTPS (for 2nd phone Mic & Voice Chat): `https://192.168.29.175:4443`
  - On the 2nd phone's Chrome browser, open `https://192.168.29.175:4443` → tap **Advanced → Proceed (unsafe)** once for the local self-signed certificate → Chrome will now show the real **Microphone Permission popup**!
  - Or run a free **Cloudflare Quick Tunnel** (`cloudflared tunnel --url http://localhost:4000`) from a PC/supported terminal to get a temporary trusted `https://....trycloudflare.com` URL immediately without any SSL prompt.

---

## Admin Login Credentials & Capabilities

- **Admin Tab**: On the Sign-In screen, switch to the **`Admin`** tab.
- **Local Sandbox Credentials**:
  - Email: `admin@auraparty.app` (or `ADMIN_EMAIL` from `.env`)
  - Password: `Admin@Aura2026` (or `ADMIN_PASSWORD` from `.env`)
- **Admin Capabilities** (`My` → **Admin Control Panel**):
  - **Overview**: Total users, live rooms, paid Cashfree INR, pending payouts, broadcast system notices, recent Cashfree orders.
  - **Users & KYC**: View all registered users, **Send/Grant Coins**, **Approve/Reset KYC**, and **Ban/Unban Users**.
  - **Payouts**: Mark creator UPI payouts `SUCCESS` or `FAILED` (auto-refunds Diamonds atomically on failure).
  - **Rooms**: Close/moderate rooms.
