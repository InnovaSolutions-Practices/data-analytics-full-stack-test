
import express from 'express';
import cors from 'cors';
import multer from 'multer';

const app = express();
const PORT = process.env.PORT || 8000;

const READ_SERVICE_URL =
  process.env.READ_SERVICE_URL || 'http://localhost:8001';

const WRITE_SERVICE_URL =
  process.env.WRITE_SERVICE_URL || 'http://localhost:8002';

const upload = multer({ storage: multer.memoryStorage() });

app.use(cors({
  origin: true,
  credentials: true
}));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'api-gateway' });
});

// Read service routes
app.get('/files', async (_req, res) => {
  try {
    const response = await fetch(`${READ_SERVICE_URL}/files`);
    res.status(response.status).send(await response.text());
  } catch (error) {
    res.status(502).json({ detail: 'Read service unavailable' });
  }
});

app.get('/files/view/:id', async (req, res) => {
  try {
    const response = await fetch(
      `${READ_SERVICE_URL}/files/view/${encodeURIComponent(req.params.id)}`
    );
    res.status(response.status);
    res.setHeader(
      'Content-Type',
      response.headers.get('content-type') || 'application/octet-stream'
    );
    res.setHeader(
      'Content-Disposition',
      response.headers.get('content-disposition') || 'inline'
    );
    res.send(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.status(502).json({ detail: 'Read service unavailable' });
  }
});

app.get('/files/download/:id', async (req, res) => {
  try {
    const response = await fetch(
      `${READ_SERVICE_URL}/files/download/${encodeURIComponent(req.params.id)}`
    );
    res.status(response.status);
    res.setHeader(
      'Content-Type',
      response.headers.get('content-type') || 'application/octet-stream'
    );
    res.setHeader(
      'Content-Disposition',
      response.headers.get('content-disposition') || 'attachment'
    );
    res.send(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.status(502).json({ detail: 'Read service unavailable' });
  }
});

// Write service routes
app.post('/files/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'File is required' });
  }

  try {
    const form = new FormData();
    form.append(
      'file',
      new Blob([req.file.buffer], { type: req.file.mimetype }),
      req.file.originalname
    );

    const response = await fetch(`${WRITE_SERVICE_URL}/files/upload`, {
      method: 'POST',
      body: form
    });

    res.status(response.status).send(await response.text());
  } catch {
    res.status(502).json({ detail: 'Write service unavailable' });
  }
});

app.put('/files/replace/:id', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'File is required' });
  }

  try {
    const form = new FormData();
    form.append(
      'file',
      new Blob([req.file.buffer], { type: req.file.mimetype }),
      req.file.originalname
    );

    const response = await fetch(
      `${WRITE_SERVICE_URL}/files/replace/${encodeURIComponent(req.params.id)}`,
      { method: 'PUT', body: form }
    );

    res.status(response.status).send(await response.text());
  } catch {
    res.status(502).json({ detail: 'Write service unavailable' });
  }
});

app.delete('/files/delete/:id', async (req, res) => {
  try {
    const response = await fetch(
      `${WRITE_SERVICE_URL}/files/delete/${encodeURIComponent(req.params.id)}`,
      { method: 'DELETE' }
    );
    res.status(response.status).send(await response.text());
  } catch {
    res.status(502).json({ detail: 'Write service unavailable' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`API Gateway running on port ${PORT}`);
});
