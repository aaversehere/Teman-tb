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
    return buf.length > 0 ? buf : null;
  } catch (err) {
    // BlobNotFoundError or store still empty on very first cold boot
    const msg = String(err?.message || '');
    if (
      err?.name === 'BlobNotFoundError' ||
      msg.includes('not found') ||
      msg.includes('404')
    ) {
      return null;
    }
    console.error('Warning reading DB blob:', err);
    return null;
  }
}

async function uploadDbToBlob(filePath) {
  const buffer = fs.readFileSync(filePath);
  await put(BLOB_DB_PATHNAME, buffer, {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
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
    const localDb = getDb();
    const app = createAppFn(localDb);
    return app(req, res);
  }

  return runExclusive(async () => {
    const existingBuffer = await downloadLatestDbFromBlob();
    let needsInitialUpload = false;

    removeTmpSqliteArtifacts(TMP_DB_FILE);

    if (existingBuffer) {
      fs.writeFileSync(TMP_DB_FILE, existingBuffer);
    } else {
      needsInitialUpload = true;
    }

    const db = createDatabase(TMP_DB_FILE);
    const syncedBuffer = fs.readFileSync(TMP_DB_FILE);
    const catalogChanged = !existingBuffer || !existingBuffer.equals(syncedBuffer);
    const app = createAppFn(db);

    const method = String(req.method || 'GET').toUpperCase();
    const isMutatingMethod =
      method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
    const isMutatingGet = method === 'GET' && String(req.url || '').includes('/ai-consult');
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
            await uploadDbToBlob(TMP_DB_FILE);
          } catch (uploadErr) {
            console.error('Failed to persist SQLite DB to Vercel Blob:', uploadErr);
          }
        }
      }

      res.end = function interceptedEnd(chunk, encoding, callback) {
        finalizeDb().finally(() => {
          origEnd(chunk, encoding, callback);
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
