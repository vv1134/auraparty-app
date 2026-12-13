import 'dotenv/config';
import https from 'node:https';
import path from 'node:path';
import { createAppServer } from './app.mjs';
import { SERVER_ROOT } from './config.mjs';
import { ensureSelfSignedCert } from './tls.mjs';

const { app, server, config, attachUpgradeServer } = createAppServer();

server.listen(config.port, config.host, () => {
  console.log(
    `AuraParty HTTP Server listening on http://${config.host}:${config.port} (Cashfree: ${
      config.cashfree.clientId ? config.cashfree.env : 'sandbox_local'
    })`
  );
});

if (config.enableLocalHttps && !process.env.RENDER) {
  try {
    const certsDir = path.join(SERVER_ROOT, 'data', 'certs');
    const creds = ensureSelfSignedCert(certsDir);
    const httpsServer = https.createServer(creds, app);
    attachUpgradeServer(httpsServer);
    httpsServer.listen(config.httpsPort, config.host, () => {
      console.log(
        `AuraParty HTTPS Server listening on https://${config.host}:${config.httpsPort} (for LAN Voice/Mic)`
      );
    });
  } catch (err) {
    console.warn('Could not start optional local HTTPS server:', err.message);
  }
}
