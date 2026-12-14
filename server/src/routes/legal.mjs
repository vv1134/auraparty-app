import { Router } from 'express';

function renderLegalPage(title, subtitle, bodyHtml) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — AuraParty</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #07120e; color: #f8fafc; line-height: 1.6; }
    .wrap { max-width: 760px; margin: 0 auto; padding: 28px 18px 60px; }
    .card { background: rgba(11, 46, 33, 0.72); border: 1.5px solid rgba(245, 194, 66, 0.45); border-radius: 20px; padding: 22px 20px; box-shadow: 0 18px 40px rgba(0,0,0,0.45); }
    h1 { margin: 0 0 6px; color: #fde047; font-size: 24px; }
    .sub { color: #6ee7b7; font-size: 13px; margin-bottom: 18px; font-weight: 700; }
    h2 { color: #fde047; font-size: 16px; margin: 20px 0 6px; }
    p, li { font-size: 14px; color: #e2e8f0; }
    ul { padding-left: 20px; }
    nav { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
    nav a { color: #fde047; background: rgba(255,255,255,0.08); border: 1px solid rgba(245,194,66,0.35); padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 800; text-decoration: none; }
    code { background: rgba(0,0,0,0.35); padding: 2px 6px; border-radius: 6px; color: #6ee7b7; }
  </style>
</head>
<body>
  <div class="wrap">
    <nav>
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="/delete-account">Delete Account</a>
      <a href="/">Open AuraParty</a>
    </nav>
    <div class="card">
      <h1>${title}</h1>
      <div class="sub">${subtitle}</div>
      ${bodyHtml}
    </div>
  </div>
</body>
</html>`;
}

/**
 * Public Play Store Compliance & Legal Documentation Routes (/privacy, /terms, /delete-account).
 */
export function createLegalRouter() {
  const router = Router();

  router.get('/privacy', (_req, res) => {
    res.type('html').send(
      renderLegalPage(
        'AuraParty Privacy Policy',
        'App ID: com.auraparty.live • Last Updated: December 14, 2026',
        `<p>AuraParty ("we", "our", "us") respects your privacy. This Privacy Policy describes what data AuraParty collects, how it is used, and how you can delete your data.</p>
         <h2>1. Information We Collect</h2>
         <ul>
           <li><strong>Account Information:</strong> Display name, email address, phone number (optional), profile avatar, bio, and unique numeric Aura UID.</li>
           <li><strong>Audio & Microphone (<code>RECORD_AUDIO</code>):</strong> Microphone access is requested only when you take a voice seat in a live party room. Audio streams are real-time ephemeral WebRTC/voice packets and are not stored on our servers.</li>
           <li><strong>User-Generated Content:</strong> Messages, Moments posts, optional uploaded photos, and gift/game activity ledger records necessary to run rooms and wallets accurately.</li>
           <li><strong>Verification & Payouts (Optional):</strong> Creator KYC details (PAN/UPI) submitted voluntarily when withdrawing creator earnings.</li>
         </ul>
         <h2>2. How We Use Information</h2>
         <ul>
           <li>Operate voice party rooms, direct messaging, friend relationships, rankings, and fair turn-based social games.</li>
           <li>Protect accounts against fraud, abuse, and impersonation.</li>
           <li>Sync preferences, coin balances, items, and notifications securely over HTTPS (TLS).</li>
         </ul>
         <h2>3. Data Sharing & Security</h2>
         <p>All network communication between the Android app and AuraParty cloud servers uses HTTPS encryption. We never sell user data to third-party ad brokers.</p>
         <h2>4. Account Deletion & Support</h2>
         <p>You may permanently delete your account inside the app under <strong>Me → Settings → Privacy & Account Deletion</strong>, or view instructions at <a href="/delete-account" style="color:#fde047">/delete-account</a>. Contact: <strong>support@auraparty.live</strong>.</p>`
      )
    );
  });

  router.get('/terms', (_req, res) => {
    res.type('html').send(
      renderLegalPage(
        'AuraParty Terms of Service',
        'Effective Date: December 14, 2026 • Package: com.auraparty.live',
        `<p>By accessing or using AuraParty, you confirm that you are at least 18 years old and agree to follow these community and platform rules.</p>
         <h2>1. Community Conduct</h2>
         <ul>
           <li>Harassment, hate speech, explicit content, spam, or impersonation of official staff/merchants is strictly prohibited.</li>
           <li>Room hosts and platform moderators may mute, remove, or suspend accounts violating community guidelines.</li>
         </ul>
         <h2>2. Virtual Items & Fair Play</h2>
         <ul>
           <li>Virtual Coins, Diamonds, frames, vehicles, and badges are digital platform items governed by AuraParty ledger records.</li>
           <li>Manipulating games, exploiting bugs, or automating spam leads to immediate account suspension.</li>
         </ul>
         <h2>3. Account Termination</h2>
         <p>You may delete your account anytime inside the app or by emailing <strong>support@auraparty.live</strong>.</p>`
      )
    );
  });

  router.get('/delete-account', (_req, res) => {
    res.type('html').send(
      renderLegalPage(
        'Account & Data Deletion — AuraParty',
        'Google Play Data Safety Deletion Request Guide (com.auraparty.live)',
        `<p>You can permanently delete your AuraParty account and personal data at any time using either method below:</p>
         <h2>Option 1: Instant In-App Deletion</h2>
         <ol>
           <li>Open the <strong>AuraParty</strong> app and sign in to your account.</li>
           <li>Tap the <strong>Me</strong> (Profile) tab in the bottom navigation bar.</li>
           <li>Select <strong>Privacy, Terms & Account Deletion</strong>.</li>
           <li>Type <code>DELETE</code> and tap <strong>Delete My Account Permanently</strong>.</li>
         </ol>
         <h2>Option 2: Email Request</h2>
         <p>Email <strong>support@auraparty.live</strong> from your registered email address with subject <code>Delete Account - UID</code>. Requests are processed within 48 hours.</p>
         <h2>Data Deleted Immediately</h2>
         <p>Your profile, email, phone number, private messages, posts, followers, owned items, and session tokens are permanently erased from the active database.</p>`
      )
    );
  });

  return router;
}
