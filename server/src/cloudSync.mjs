import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import pg from 'pg';

const { Pool } = pg;

function getProviderConfig() {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (databaseUrl && /^postgres(ql)?:\/\//i.test(databaseUrl)) {
    return { kind: 'postgres', url: databaseUrl };
  }
  const tursoUrl = (process.env.TURSO_DATABASE_URL || '')
    .trim()
    .replace(/^libsql:\/\//, 'https://')
    .replace(/\/+$/, '');
  const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
  if (tursoUrl && tursoToken) {
    return { kind: 'turso', url: tursoUrl, token: tursoToken };
  }
  const supaUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supaKey = (process.env.SUPABASE_SERVICE_KEY || '').trim();
  if (supaUrl && supaKey) {
    return { kind: 'supabase', url: supaUrl, key: supaKey };
  }
  const customUrl = (process.env.DB_SNAPSHOT_URL || '').trim();
  const customToken = (process.env.DB_SNAPSHOT_TOKEN || '').trim();
  if (customUrl) {
    return { kind: 'http', url: customUrl, token: customToken };
  }
  return null;
}

export function getCloudDbStatus() {
  const provider = getProviderConfig();
  return {
    persistent: Boolean(provider),
    provider: provider?.kind || 'local_ephemeral',
  };
}

function createPgPool(databaseUrl) {
  const isLocal = /localhost|127\.0\.0\.1/.test(databaseUrl);
  return new Pool({
    connectionString: databaseUrl,
    max: 3,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

async function tursoPipeline(url, token, statements) {
  const res = await fetch(`${url}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: statements.map((stmt) => ({ type: 'execute', stmt })),
    }),
  });
  if (!res.ok) throw new Error(`Turso HTTP ${res.status}`);
  return res.json();
}

/**
 * Restores the SQLite database file from Render PostgreSQL, Turso, Supabase, or HTTP snapshot before boot.
 */
export async function restoreDatabaseSnapshotIfConfigured(dbPath) {
  const provider = getProviderConfig();
  if (!provider || dbPath === ':memory:') return false;

  let pgPool = null;
  try {
    let b64Payload = '';
    if (provider.kind === 'postgres') {
      pgPool = createPgPool(provider.url);
      await pgPool.query(
        'CREATE TABLE IF NOT EXISTS auraparty_snapshots (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)'
      );
      const result = await pgPool.query(
        "SELECT payload FROM auraparty_snapshots WHERE id = 'primary' LIMIT 1"
      );
      if (result.rows[0]?.payload) {
        b64Payload = result.rows[0].payload;
      }
    } else if (provider.kind === 'turso') {
      await tursoPipeline(provider.url, provider.token, [
        {
          sql: 'CREATE TABLE IF NOT EXISTS auraparty_snapshots (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)',
        },
      ]);
      const data = await tursoPipeline(provider.url, provider.token, [
        { sql: "SELECT payload FROM auraparty_snapshots WHERE id = 'primary' LIMIT 1" },
      ]);
      const rows = data?.results?.[0]?.response?.result?.rows || [];
      if (rows.length > 0 && rows[0][0]?.value) {
        b64Payload = rows[0][0].value;
      }
    } else if (provider.kind === 'supabase') {
      const res = await fetch(
        `${provider.url}/rest/v1/auraparty_snapshots?id=eq.primary&select=payload`,
        {
          headers: {
            apikey: provider.key,
            Authorization: `Bearer ${provider.key}`,
          },
        }
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows[0]?.payload) {
          b64Payload = rows[0].payload;
        }
      }
    } else if (provider.kind === 'http') {
      const res = await fetch(provider.url, {
        headers: provider.token ? { Authorization: `Bearer ${provider.token}` } : {},
      });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json.payload) b64Payload = json.payload;
      }
    }

    if (!b64Payload) return false;
    const dbBytes = zlib.gunzipSync(Buffer.from(b64Payload, 'base64'));
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    for (const suffix of ['', '-wal', '-shm']) {
      if (fs.existsSync(dbPath + suffix)) fs.rmSync(dbPath + suffix, { force: true });
    }
    fs.writeFileSync(dbPath, dbBytes);
    console.log(`AuraParty Cloud DB restored (${dbBytes.length} bytes via ${provider.kind})`);
    return true;
  } catch (err) {
    console.warn('Cloud DB restore skipped:', err.message);
    return false;
  } finally {
    if (pgPool) {
      await pgPool.end().catch(() => {});
    }
  }
}

/**
 * Backs up SQLite DB after mutations, periodically, and on shutdown to configured cloud storage.
 */
export function createCloudSyncScheduler({ db, dbPath }) {
  const provider = getProviderConfig();
  if (!provider || dbPath === ':memory:') {
    return { flushNow: async () => false, scheduleFlush: () => {}, stop: () => {} };
  }

  const pgPool = provider.kind === 'postgres' ? createPgPool(provider.url) : null;
  let syncing = false;
  let queued = false;
  let debounceTimer = null;

  const flushNow = async () => {
    if (syncing) {
      queued = true;
      return false;
    }
    syncing = true;
    const tmpBak = path.join(os.tmpdir(), `ap_sync_${process.pid}_${Date.now()}.db`);
    try {
      const escaped = tmpBak.replace(/'/g, "''");
      db.exec(`PRAGMA wal_checkpoint(TRUNCATE); VACUUM INTO '${escaped}';`);
      const gz = zlib.gzipSync(fs.readFileSync(tmpBak));
      const b64 = gz.toString('base64');
      const now = new Date().toISOString();

      if (provider.kind === 'postgres' && pgPool) {
        await pgPool.query(
          'CREATE TABLE IF NOT EXISTS auraparty_snapshots (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)'
        );
        await pgPool.query(
          "INSERT INTO auraparty_snapshots (id, payload, updated_at) VALUES ('primary', $1, $2) ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at",
          [b64, now]
        );
      } else if (provider.kind === 'turso') {
        await tursoPipeline(provider.url, provider.token, [
          {
            sql: "INSERT INTO auraparty_snapshots (id, payload, updated_at) VALUES ('primary', ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at",
            args: [
              { type: 'text', value: b64 },
              { type: 'text', value: now },
            ],
          },
        ]);
      } else if (provider.kind === 'supabase') {
        await fetch(`${provider.url}/rest/v1/auraparty_snapshots`, {
          method: 'POST',
          headers: {
            apikey: provider.key,
            Authorization: `Bearer ${provider.key}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates',
          },
          body: JSON.stringify({ id: 'primary', payload: b64, updated_at: now }),
        });
      } else if (provider.kind === 'http') {
        await fetch(provider.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(provider.token ? { Authorization: `Bearer ${provider.token}` } : {}),
          },
          body: JSON.stringify({ id: 'primary', payload: b64, updated_at: now }),
        });
      }
      return true;
    } catch (err) {
      console.warn('Cloud DB snapshot failed:', err.message);
      return false;
    } finally {
      if (fs.existsSync(tmpBak)) fs.rmSync(tmpBak, { force: true });
      syncing = false;
      if (queued) {
        queued = false;
        setTimeout(() => flushNow().catch(() => {}), 300);
      }
    }
  };

  const scheduleFlush = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      flushNow().catch(() => {});
    }, 800);
    debounceTimer.unref?.();
  };

  const intervalTimer = setInterval(() => {
    flushNow().catch(() => {});
  }, 30000);
  intervalTimer.unref?.();

  return {
    flushNow,
    scheduleFlush,
    stop: async () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(intervalTimer);
      if (pgPool) await pgPool.end().catch(() => {});
    },
  };
}
