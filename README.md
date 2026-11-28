# File Management Web Application

Simple File Management Web Application built with **React.js** (frontend), **Node.js Express** (backend), and **Supabase Storage**.

## 1. Supabase Setup

1. Create a Supabase project.
2. Go to **Storage** and create a bucket named `files`.
3. Update `backend/.env` with your project credentials:
   ```env
   SUPABASE_URL=https://your-project-id.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   SUPABASE_BUCKET=files
   CORS_ORIGINS=http://localhost:5173,http://localhost:3000
   ```
4. Verify `frontend/.env` points to your backend URL:
   ```env
   VITE_API_URL=http://localhost:8001
   ```

## 2. Run Locally (Without Docker)

### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## 3. Run with Docker

```bash
cd docker
docker compose up --build
```

Open `http://localhost:5173` in your browser.
