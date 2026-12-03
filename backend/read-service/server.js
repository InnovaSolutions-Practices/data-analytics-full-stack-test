
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { listFiles, getFileContent } from '../services/readService.js';
import requireInternalServiceKey from '../services/requireInternalServiceKey.js';
dotenv.config({ path: new URL('../.env', import.meta.url) });

const app = express();
const PORT = process.env.READ_PORT || process.env.PORT || 8001;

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
  res.json({ status: 'ok', service: 'read-service' });
});
app.use('/read', requireInternalServiceKey);
// Read routes with /read prefix
app.get('/read/files', async (req, res) => {
 
  try {
    const files = await listFiles();
    res.json({ files });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.get('/read/files/view/:id', async (req, res) => {
  try {
    const { buffer, mimeType, fileName } = await getFileContent(req.params.id);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    res.status(404).json({ detail: `Unable to view file: ${err.message}` });
  }
});

app.get('/read/files/download/:id', async (req, res) => {
  try {
    const { buffer, mimeType, fileName } = await getFileContent(req.params.id);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    res.status(404).json({ detail: `Unable to download file: ${err.message}` });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Read service running on http://localhost:${PORT}`);
});
