import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { get, put } from '@vercel/blob';
import { createDatabase, getDb } from './db.js';

const { Pool } = pg;

const BLOB_DB_PATHNAME = 'db/teman-tb.sqlite';
const TMP_DB_FILE = path.join(os.tmpdir(), 'teman-tb-serverless.sqlite');

// Serialize requests within the same warm Fluid Compute instance so concurrent
// requests never collide on the temporary SQLite file.
let instanceQueue = Promise.resolve();
let pgPool = null;
let pgPoolUrl = '';
let pgTableReady = null;

function runExclusive(fn) {
  const next = instanceQueue.then(fn, fn);
  instanceQueue = next.catch(() => {});
  return next;
}

export function getPostgresUrl() {
  return (
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ''
  ).trim();
}

export function buildPgPoolConfig(rawUrl) {
  const parsed = new URL(rawUrl);
  parsed.searchParams.delete('sslmode');
  parsed.searchParams.delete('pgbouncer');
  parsed.searchParams.delete('supa');
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  return {
    connectionString: parsed.toString(),
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 2,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
  };
}

function getPgPool(rawUrl) {
  if (!pgPool || pgPoolUrl !== rawUrl) {
    if (pgPool) {
      pgPool.end().catch(() => {});
    }
    pgPoolUrl = rawUrl;
    pgPool = new Pool(buildPgPoolConfig(rawUrl));
    pgTableReady = null;
  }
  return pgPool;
}

async function ensurePgTable(pool) {
  if (!pgTableReady) {
    pgTableReady = pool
      .query(
        `CREATE TABLE IF NOT EXISTS teman_tb_sqlite_store (
          id INTEGER PRIMARY KEY,
          db_data BYTEA NOT NULL,
          version INTEGER NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
      )
      .catch((err) => {
        pgTableReady = null;
        throw err;
      });
  }
  await pgTableReady;
}

export async function downloadLatestDbFromPostgres(pool) {
  await ensurePgTable(pool);
  const result = await pool.query(
    'SELECT db_data, version FROM teman_tb_sqlite_store WHERE id = 1',
  );
  const row = result.rows?.[0];
  if (!row || !row.db_data) return null;
  const buf = Buffer.from(row.db_data);
  if (!buf.length) return null;
  return { buf, version: Number(row.version) };
}

export async function uploadDbToPostgres(pool, filePath, expectedVersion = null) {
  await ensurePgTable(pool);
  const buffer = fs.readFileSync(filePath);
  if (expectedVersion == null) {
    const inserted = await pool.query(
      `INSERT INTO teman_tb_sqlite_store (id, db_data, version, updated_at)
       VALUES (1, $1, 1, NOW())
       ON CONFLICT (id) DO NOTHING
       RETURNING version`,
      [buffer],
    );
    if (!inserted.rowCount) {
      throw new Error('Konflik inisialisasi database');
    }
    return Number(inserted.rows[0].version);
  }
  const updated = await pool.query(
    `UPDATE teman_tb_sqlite_store
     SET db_data = $1, version = version + 1, updated_at = NOW()
     WHERE id = 1 AND version = $2
     RETURNING version`,
    [buffer, expectedVersion],
  );
  if (!updated.rowCount) {
    throw new Error('Konflik versi database');
  }
  return Number(updated.rows[0].version);
}

async function downloadLatestDbFromBlob() {
  try {
    const result = await get(BLOB_DB_PATHNAME, {
      access: 'private',
      useCache: false,
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return null;
    }
    const arrayBuffer = await new Response(result.stream).arrayBuffer();
    const buf = Buffer.from(arrayBuffer);
    if (!buf.length || !result.blob.etag) throw Error('Database tidak lengkap');
    return { buf, etag: result.blob.etag };
  } catch (err) {
    // BlobNotFoundError or store still empty on very first cold boot
    const msg = String(err?.message || '');
    if (err?.name === 'BlobNotFoundError' || msg.includes('not found') || msg.includes('404')) {
      return null;
    }
    throw err;
  }
}

async function uploadDbToBlob(filePath, etag) {
  const buffer = fs.readFileSync(filePath);
  await put(BLOB_DB_PATHNAME, buffer, {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: Boolean(etag),
    ifMatch: etag,
    contentType: 'application/vnd.sqlite3',
  });
}

function removeTmpSqliteArtifacts(baseFile) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    try {
      if (fs.existsSync(`${baseFile}${suffix}`)) {
        fs.unlinkSync(`${baseFile}${suffix}`);
      }
    } catch {
      // ignore cleanup errors
    }
  }
}

/**
 * Execute an HTTP request against Express + SQLite with cloud persistence.
 * Priority:
 * 1. Supabase / Postgres (POSTGRES_URL / POSTGRES_PRISMA_URL / DATABASE_URL / POSTGRES_URL_NON_POOLING)
 * 2. Vercel Private Blob (BLOB_READ_WRITE_TOKEN)
 * 3. Local SQLite file (development/local server)
 */
export async function handleWithCloudDb(req, res, createAppFn) {
  const postgresUrl = getPostgresUrl();
  const usePostgres = Boolean(postgresUrl);
  const useBlob = !usePostgres && Boolean(process.env.BLOB_READ_WRITE_TOKEN);

  if (!usePostgres && !useBlob) {
    if (process.env.VERCEL && process.env.NODE_ENV !== 'test')
      throw Error('Database cloud (Supabase Postgres / Vercel Blob) belum dikonfigurasi');
    const localDb = getDb();
    const app = createAppFn(localDb);
    return app(req, res);
  }

  return runExclusive(async () => {
    const pool = usePostgres ? getPgPool(postgresUrl) : null;
    const latest = usePostgres
      ? await downloadLatestDbFromPostgres(pool)
      : await downloadLatestDbFromBlob();
    const existingBuffer = latest?.buf;
    let needsInitialUpload = false;

    removeTmpSqliteArtifacts(TMP_DB_FILE);

    if (existingBuffer) {
      fs.writeFileSync(TMP_DB_FILE, existingBuffer);
    } else {
      needsInitialUpload = true;
    }

    const db = createDatabase(TMP_DB_FILE);
    const app = createAppFn(db);
    const syncedBuffer = fs.readFileSync(TMP_DB_FILE);
    const catalogChanged = !existingBuffer || !existingBuffer.equals(syncedBuffer);
    const method = String(req.method || 'GET').toUpperCase();
    const isMutatingMethod =
      method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
    const isMutatingGet = method === 'GET' && /\/api\/(push\/key|cron\/reminders)/.test(req.url);
    const shouldPersist = needsInitialUpload || catalogChanged || isMutatingMethod || isMutatingGet;

    return new Promise((resolve) => {
      let finalized = false;
      const origEnd = res.end.bind(res);

      async function finalizeDb() {
        if (finalized) return;
        finalized = true;
        try {
          db.close();
        } catch {
          // already closed
        }
        if (shouldPersist && res.statusCode < 500) {
          try {
            if (!existingBuffer || !existingBuffer.equals(fs.readFileSync(TMP_DB_FILE))) {
              if (usePostgres) {
                await uploadDbToPostgres(pool, TMP_DB_FILE, latest?.version ?? null);
              } else {
                await uploadDbToBlob(TMP_DB_FILE, latest?.etag);
              }
            }
          } catch (uploadErr) {
            console.error('Gagal menyimpan database', uploadErr?.name, uploadErr?.message);
            return false;
          }
        }
      }

      res.end = function interceptedEnd(chunk, encoding, callback) {
        finalizeDb().then((ok) => {
          if (ok === false && !res.headersSent) {
            res.statusCode = 503;
            res.removeHeader('Content-Length');
            res.removeHeader('Set-Cookie');
            res.setHeader('Content-Type', 'application/json');
            origEnd(
              JSON.stringify({ error: 'Perubahan belum tersimpan. Muat ulang dan coba kembali.' }),
            );
          } else origEnd(chunk, encoding, callback);
          resolve();
        });
        return res;
      };

      res.on('close', () => {
        if (!finalized) {
          finalizeDb().finally(resolve);
        }
      });

      app(req, res);
    });
  });
}
