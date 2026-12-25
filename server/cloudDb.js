import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { get, put } from '@vercel/blob';
import { createDatabase, getDb } from './db.js';

const BLOB_DB_PATHNAME = 'db/teman-tb.sqlite';
const TMP_DB_FILE = path.join(os.tmpdir(), 'teman-tb-serverless.sqlite');

// Serialize requests within the same warm Fluid Compute instance so concurrent
// requests never collide on the temporary SQLite file.
let instanceQueue = Promise.resolve();

function runExclusive(fn) {
  const next = instanceQueue.then(fn, fn);
  instanceQueue = next.catch(() => {});
  return next;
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
 * Execute an HTTP request against Express + SQLite with automatic Vercel Private Blob persistence.
 * Falls back transparently to local disk SQLite when BLOB_READ_WRITE_TOKEN is not set.
 */
export async function handleWithCloudDb(req, res, createAppFn) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    if (process.env.VERCEL && process.env.NODE_ENV !== 'test')
      throw Error('Private Blob belum dikonfigurasi');
    const localDb = getDb();
    const app = createAppFn(localDb);
    return app(req, res);
  }

  return runExclusive(async () => {
    const latest = await downloadLatestDbFromBlob();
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
            if (!existingBuffer || !existingBuffer.equals(fs.readFileSync(TMP_DB_FILE)))
              await uploadDbToBlob(TMP_DB_FILE, latest?.etag);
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
