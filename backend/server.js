import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { listFiles, getFileContent } from './services/readService.js';
import { uploadFile, replaceFile, deleteFile } from './services/writeService.js';

const app = express();
const PORT = process.env.PORT || 8001;
const upload = multer({ storage: multer.memoryStorage() });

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

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// --- READ Endpoints ---

app.get('/files', async (_req, res) => {
  try {
    const files = await listFiles();
    res.json({ files });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.get('/files/view/:id', async (req, res) => {
  try {
    const { buffer, mimeType, fileName } = await getFileContent(req.params.id);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    res.status(404).json({ detail: `Unable to view file: ${err.message}` });
  }
});

app.get('/files/download/:id', async (req, res) => {
  try {
    const { buffer, mimeType, fileName } = await getFileContent(req.params.id);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    res.status(404).json({ detail: `Unable to download file: ${err.message}` });
  }
});

// --- WRITE Endpoints ---

app.post('/files/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'File is required' });
  }
  try {
    const result = await uploadFile(
      req.file.originalname,
      req.file.buffer,
      req.file.mimetype
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.put('/files/replace/:id', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'File is required' });
  }
  try {
    const result = await replaceFile(
      req.params.id,
      req.file.originalname,
      req.file.buffer,
      req.file.mimetype
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.delete('/files/delete/:id', async (req, res) => {
  try {
    const result = await deleteFile(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
