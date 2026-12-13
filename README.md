# AuraParty — Social Party Chatrooms, Creator Gifting & Cashfree Wallet

A full-stack **React Native (Expo) + Node.js (`express` + `ws` + `node:sqlite`)** social chatroom application designed with a **Royal Gold & Deep Emerald** layout across 5 primary tabs (`Party`, `Discover`, `Invite & Creator Hub $`, `Message`, `My`) plus live 8-seat Chatrooms, Safe Mini-Games drawer, Rankings, and Cashfree Wallet/Payouts.

## Key Features & Safety Design

1. **Real Authentication & Profiles**
   - Email/Phone Sign Up and Sign In using Node's `crypto.scrypt` password hashing (`timingSafeEqual`) + JWT (`7d`), stored securely via `expo-secure-store` on mobile.
   - Unique 8-digit UID, VIP level, User level, Charm score, Follow/Fans counts, and Creator KYC form (PAN + UPI ID).

2. **Live 8-Seat Party Chatrooms (`ws`)**
   - 8 golden mic seats (`Host` + `No.2` to `No.8`) with real-time seat take/leave/mute synchronization.
   - Real-time chatroom feed, room theme switcher (for hosts), and live gift broadcast banners.

3. **Transparent Creator Gifting & Economy (No Deception)**
   - **Coins** are purchased via INR packages (`INR 110` to `INR 11,000`) at a transparent base rate (`10 Coins = ₹1 INR` + bonus).
   - **Creator Gifts**: Sending a gift atomically deducts sender Coins and credits **70% as Creator Diamonds** (`10 Diamonds = ₹1 INR`) to the recipient inside an exclusive SQLite transaction (`BEGIN IMMEDIATE`) with an immutable `ledger_entries` audit log.
   - **Cashfree Payments & Payouts**:
     - Payment Gateway v4 (`POST /api/wallet/recharge`, UPI / Google Pay / Paytm / Cards) + HMAC-SHA256 webhook signature verification (`POST /api/wallet/webhook/cashfree`) with idempotent fulfillment.
     - Creator Diamond Withdrawals (`POST /api/wallet/payout`, minimum `1,000 Diamonds = ₹100`) require verified KYC and use Cashfree Payouts V2 (`upi`).

4. **Safe Non-Gambling Social Mini-Games**
   - Room bottom drawer overlay includes **Live Quiz / Trivia**, **1v1 Tic-Tac-Toe**, **Emoji Word Guess**, and **Daily Check-in** (free entertainment Gems, zero wagering/gambling).

---

## Running Locally

### 1. Start the Backend Server
```bash
cd server
cp .env.example .env
pnpm install
pnpm start
```
The server starts on `http://0.0.0.0:4000` (health check: `GET /health`).
To run the backend integration tests:
```bash
cd server
pnpm test
```

### 2. Run the Web App (`web/`)
Build the mobile-first Web App and serve it directly from the backend on `http://localhost:4000`:
```bash
cd web
pnpm install
pnpm build
cd ../server
pnpm start
```
Then open `http://localhost:4000` in your phone or desktop browser (for live hot-reload dev mode, run `pnpm dev` in `web/` on port `5173` alongside `server/`).

### 3. Run the Mobile App (Expo)
```bash
cd mobile
pnpm install
pnpm typecheck
pnpm start
```
- Open **Expo Go** on your Android/iOS phone or use an Android emulator.
- On the Sign In screen, tap **`⚙ Backend API URL`** to set your backend IP (e.g. `http://192.168.1.X:4000` on Wi-Fi, or your deployed HTTPS domain).

### 3. Going Live with Real Money (Cashfree Production Setup)
Until you add Cashfree Merchant credentials, the wallet runs safely in **`sandbox_local`** mode (no real money is charged). To accept real Google Pay / Paytm / UPI / Card payments and send real Creator Payouts:
1. Register a Merchant Account on **Cashfree Payments** & **Cashfree Payouts**, and complete business KYC.
2. Deploy `server/` behind a public HTTPS URL (e.g., Render, Railway, AWS, or VPS with TLS).
3. Update `server/.env`:
   - `CASHFREE_ENV=production`
   - `PUBLIC_BASE_URL=https://api.yourdomain.com`
   - `CASHFREE_CLIENT_ID=...`
   - `CASHFREE_CLIENT_SECRET=...`
   - `CASHFREE_WEBHOOK_SECRET=...`
   - `CASHFREE_PAYOUT_CLIENT_ID=...`
   - `CASHFREE_PAYOUT_CLIENT_SECRET=...`
4. Configure the Cashfree Webhook URL in your Cashfree Dashboard to `https://api.yourdomain.com/api/wallet/webhook/cashfree`.

### 4. Admin Login & Control Panel
- Configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env` (for local sandbox dev, defaults to `admin@auraparty.app` / `Admin@Aura2026` only when `CASHFREE_ENV=sandbox`).
- In the mobile app's **Auth** screen, switch to the **`Admin`** tab to sign in with Admin privileges.
- In **`My` (Profile)**, an authenticated Admin sees the **Admin Control Panel** (`AdminScreen.tsx`) to review Creator KYC, approve/refund Cashfree Payouts, monitor orders, close rooms, and broadcast system notices.

### 5. Building an Android APK
`mobile/eas.json` is configured with `"buildType": "apk"` under the `preview` and `production-apk` profiles. On a workstation or CI environment with Expo EAS CLI and your Expo account:
```bash
cd mobile
pnpm dlx eas-cli login
pnpm dlx eas-cli build -p android --profile preview
```
Or open the Android project via `npx expo prebuild --platform android` on a machine with Android Studio / Android SDK & NDK installed to build locally with Gradle.
