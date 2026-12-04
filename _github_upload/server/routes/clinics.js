import express from 'express';

export function createClinicsRouter(db) {
  const router = express.Router();

  router.get('/', (_req, res) => {
    const clinics = db.prepare('SELECT * FROM clinics ORDER BY id ASC').all();
    return res.json({ clinics });
  });

  return router;
}
