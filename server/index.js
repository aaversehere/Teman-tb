import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { getDb } from './db.js';
import { createAuthRouter } from './routes/auth.js';
import { createPatientRouter } from './routes/patient.js';
import { createEducationRouter } from './routes/education.js';
import { createClinicsRouter } from './routes/clinics.js';
import { createStaffRouter } from './routes/staff.js';

export function createApp(db) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'Teman TB API' });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/patient', createPatientRouter(db));
  app.use('/api/education', createEducationRouter(db));
  app.use('/api/clinics', createClinicsRouter(db));
  app.use('/api/staff', createStaffRouter(db));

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
        })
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
  app.listen(PORT, () => {
    console.log(`Teman TB server running on http://localhost:${PORT}`);
  });
}
