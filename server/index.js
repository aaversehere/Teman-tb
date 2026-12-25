import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { authenticate, ensureDefaultStaff, provisionStaff } from './security.js';
import { installPush, sendDue } from './push.js';
import { getDb } from './db.js';
import { createAuthRouter } from './routes/auth.js';
import { createPatientRouter } from './routes/patient.js';
import { createEducationRouter } from './routes/education.js';
import { createClinicsRouter } from './routes/clinics.js';
import { createStaffRouter } from './routes/staff.js';

export function createApp(db) {
  const app = express();
  if (process.env.VERCEL) app.set('trust proxy', 1);
  if (process.env.STAFF_ACCOUNTS !== undefined) provisionStaff(db);
  else ensureDefaultStaff(db);
  const auth = authenticate(db);
  app.use(express.json({ limit: '500kb' }));
  app.use((req, res, next) => {
    if (req.headers['sec-fetch-site'] === 'cross-site' && req.method !== 'GET')
      return res.sendStatus(403);
    next();
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'Teman TB API' });
  });

  installPush(app, db, auth);
  app.get('/api/evidence/:id', auth, (req, res) => {
    const row = db
      .prepare(
        `SELECT e.jpeg FROM evidence e JOIN medication_logs l ON l.id=e.log_id
      JOIN users u ON u.id=l.patient_id WHERE e.log_id=? AND u.completed_at IS NULL AND
      ((?='patient' AND u.id=?) OR (?='staff' AND u.clinic_id=?))`,
      )
      .get(Number(req.params.id), req.user.role, req.user.id, req.user.role, req.user.clinic_id);
    if (!row) return res.sendStatus(404);
    res.set('X-Content-Type-Options', 'nosniff').type('jpeg').send(Buffer.from(row.jpeg));
  });
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/patient', auth, createPatientRouter(db));
  app.use('/api/education', createEducationRouter(db));
  app.use('/api/clinics', createClinicsRouter(db));
  app.use('/api/staff', auth, createStaffRouter(db));

  // Serve built client static files in local production mode (on Vercel, CDN serves client/dist directly)
  if (!process.env.VERCEL) {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const distDir = path.resolve(__dirname, '../client/dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('index.html')) {
              res.setHeader('Cache-Control', 'no-store');
            }
          },
        }),
      );
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) return next();
        res.setHeader('Cache-Control', 'no-store');
        return res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const portFlagIndex = process.argv.indexOf('--port');
  const cliPort = portFlagIndex !== -1 ? Number(process.argv[portFlagIndex + 1]) : null;
  const PORT = cliPort || Number(process.env.PORT || 3001);
  const db = getDb();
  const app = createApp(db);
  setInterval(
    () => sendDue(db).catch(() => console.error('Pengiriman pengingat gagal')),
    30000,
  ).unref();
  app.listen(PORT, () => {
    console.log(`Teman TB server running on http://localhost:${PORT}`);
  });
}
