import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function derLen(len) {
  if (len < 128) return Buffer.from([len]);
  const bytes = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derWrap(tag, content) {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}

function derSeq(...items) {
  return derWrap(0x30, Buffer.concat(items));
}

function derSet(...items) {
  return derWrap(0x31, Buffer.concat(items));
}

function derInt(bufOrNum) {
  let b = typeof bufOrNum === 'number' ? Buffer.from([bufOrNum]) : Buffer.from(bufOrNum);
  while (b.length > 1 && b[0] === 0 && (b[1] & 0x80) === 0) b = b.subarray(1);
  if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0x00]), b]);
  return derWrap(0x02, b);
}

function derBitString(buf) {
  return derWrap(0x03, Buffer.concat([Buffer.from([0x00]), buf]));
}

function derOid(oidStr) {
  const parts = oidStr.split('.').map(Number);
  const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let val = parts[i];
    const stack = [val & 0x7f];
    val >>= 7;
    while (val > 0) {
      stack.unshift((val & 0x7f) | 0x80);
      val >>= 7;
    }
    out.push(...stack);
  }
  return derWrap(0x06, Buffer.from(out));
}

function derUtf8(str) {
  return derWrap(0x0c, Buffer.from(str, 'utf8'));
}

function derOctet(buf) {
  return derWrap(0x04, buf);
}

function derUtcTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const yy = pad(date.getUTCFullYear() % 100);
  const mm = pad(date.getUTCMonth() + 1);
  const dd = pad(date.getUTCDate());
  const hh = pad(date.getUTCHours());
  const mi = pad(date.getUTCMinutes());
  const ss = pad(date.getUTCSeconds());
  return derWrap(0x17, Buffer.from(`${yy}${mm}${dd}${hh}${mi}${ss}Z`, 'ascii'));
}

function getLocalIpv4s() {
  const ips = new Set(['127.0.0.1']);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.add(info.address);
      }
    }
  }
  return Array.from(ips);
}

/**
 * Generates (or loads cached) self-signed X.509 v3 TLS cert with SANs for localhost and LAN IPv4s.
 */
export function ensureSelfSignedCert(certsDir) {
  fs.mkdirSync(certsDir, { recursive: true });
  const keyPath = path.join(certsDir, 'local-key.pem');
  const certPath = path.join(certsDir, 'local-cert.pem');
  const metaPath = path.join(certsDir, 'local-san.txt');

  const ips = getLocalIpv4s();
  const signatureKey = ips.join(',');

  if (
    fs.existsSync(keyPath) &&
    fs.existsSync(certPath) &&
    fs.existsSync(metaPath) &&
    fs.readFileSync(metaPath, 'utf8') === signatureKey
  ) {
    return {
      key: fs.readFileSync(keyPath, 'utf8'),
      cert: fs.readFileSync(certPath, 'utf8'),
    };
  }

  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });

  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });

  // OIDs
  const sha256WithRsa = derSeq(derOid('1.2.840.113549.1.1.11'), Buffer.from([0x05, 0x00]));
  const commonName = derSeq(derSet(derSeq(derOid('2.5.4.3'), derUtf8('AuraParty Local'))));

  const now = new Date();
  const notBefore = new Date(now.getTime() - 60_000);
  const notAfter = new Date(now.getTime() + 365 * 86_400_000);

  const sanEntries = [
    derWrap(0x82, Buffer.from('localhost', 'ascii')),
    ...ips.map((ip) => derWrap(0x87, Buffer.from(ip.split('.').map(Number)))),
  ];
  const sanExt = derSeq(derOid('2.5.29.17'), derOctet(derSeq(...sanEntries)));
  const basicExt = derSeq(derOid('2.5.29.19'), derOctet(derSeq()));
  const extensions = derWrap(0xa3, derSeq(basicExt, sanExt));

  const serial = crypto.randomBytes(8);
  serial[0] &= 0x7f;

  const tbs = derSeq(
    derWrap(0xa0, derInt(2)), // v3
    derInt(serial),
    sha256WithRsa,
    commonName,
    derSeq(derUtcTime(notBefore), derUtcTime(notAfter)),
    commonName,
    spkiDer,
    extensions
  );

  const sig = crypto.sign('RSA-SHA256', tbs, privateKey);
  const certDer = derSeq(tbs, sha256WithRsa, derBitString(sig));
  const b64 = certDer.toString('base64').match(/.{1,64}/g).join('\n');
  const certPem = `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`;

  fs.writeFileSync(keyPath, keyPem);
  fs.writeFileSync(certPath, certPem);
  fs.writeFileSync(metaPath, signatureKey);

  return { key: keyPem, cert: certPem };
}
