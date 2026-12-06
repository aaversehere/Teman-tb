import { createApp } from '../server/index.js';
import { handleWithCloudDb } from '../server/cloudDb.js';

export const maxDuration = 60;

export default async function handler(req, res) {
  try {
    if (req.url && !req.url.startsWith('/api')) {
      req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
    }
    await handleWithCloudDb(req, res, createApp);
  } catch (err) {
    console.error('Unhandled API error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Terjadi gangguan pada server aplikasi. Silakan coba beberapa saat lagi.',
      });
    }
  }
}
