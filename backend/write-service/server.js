
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import multer from 'multer';

import {
  uploadFile,
  replaceFile,
  deleteFile,
} from '../services/writeService.js';

import requireInternalServiceKey from '../services/requireInternalServiceKey.js';

dotenv.config({ path: new URL('../.env', import.meta.url) });

const app = express();

const PORT = process.env.WRITE_PORT || process.env.PORT || 8002;

const upload = multer({
  storage: multer.memoryStorage(),
});

const corsOrigins = (
  process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:3000'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
  })
);

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'write-service',
  });
});

// Protect all Write API routes
app.use('/write', requireInternalServiceKey);

// Upload file
app.post('/write/files/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      detail: 'File is required',
    });
  }

  try {
    const result = await uploadFile(
      req.file.originalname,
      req.file.buffer,
      req.file.mimetype
    );

    return res.json(result);
  } catch (err) {
    console.error('Upload error:', err);

    return res.status(err.statusCode || 500).json({
      detail: err.message,
    });
  }
});

// Replace file
app.put('/write/files/replace/:id', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      detail: 'File is required',
    });
  }

  try {
    const result = await replaceFile(
      req.params.id,
      req.file.originalname,
      req.file.buffer,
      req.file.mimetype
    );

    return res.json(result);
  } catch (err) {
    console.error('Replace error:', err);

    return res.status(err.statusCode || 500).json({
      detail: err.message,
    });
  }
});

// Delete file
app.delete('/write/files/delete/:id', async (req, res) => {
  try {
    const result = await deleteFile(req.params.id);

    return res.json(result);
  } catch (err) {
    console.error('Delete error:', err);

    return res.status(err.statusCode || 500).json({
      detail: err.message,
    });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Write service running on port ${PORT}`);
});
