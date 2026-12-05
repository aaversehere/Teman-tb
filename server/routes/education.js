import express from 'express';

function parseScenes(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createEducationRouter(db) {
  const router = express.Router();

  router.get('/', (req, res) => {
    const category = String(req.query.category || '').trim();
    const rows = category && category !== 'Semua'
      ? db
          .prepare('SELECT * FROM education_articles WHERE category = ? ORDER BY sort_order ASC, id ASC')
          .all(category)
      : db.prepare('SELECT * FROM education_articles ORDER BY sort_order ASC, id ASC').all();

    const articles = rows.map((row) => ({
      ...row,
      video_scenes: parseScenes(row.video_scenes),
    }));

    return res.json({ articles });
  });

  return router;
}
