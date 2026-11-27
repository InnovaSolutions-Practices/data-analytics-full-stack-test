-- ========================================================
-- Supabase SQL Script (Files + Login Details + Run/Update Policies)
-- Run this in your Supabase Dashboard -> SQL Editor -> Click 'Run'
-- ========================================================

-- 1. Create files table if not exists
CREATE TABLE IF NOT EXISTS public.files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name TEXT NOT NULL,
  storage_path TEXT,
  file_url TEXT,
  mime_type TEXT,
  size_bytes BIGINT,
  description TEXT DEFAULT '',
  process_status TEXT DEFAULT 'Pending',
  uploaded_by TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Safely add new columns if the table already existed from an earlier version
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS process_status TEXT DEFAULT 'Pending';
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS uploaded_by TEXT DEFAULT '';
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL;

-- 2. Create user_logins table to store login details in Supabase
CREATE TABLE IF NOT EXISTS public.user_logins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  last_login_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Grant table permissions
GRANT ALL ON TABLE public.files TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.user_logins TO anon, authenticated, service_role;

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_logins ENABLE ROW LEVEL SECURITY;

-- 5. Recreate SELECT, INSERT, UPDATE, DELETE policies for public.files
DROP POLICY IF EXISTS "Public select" ON public.files;
DROP POLICY IF EXISTS "Allow public read access" ON public.files;
CREATE POLICY "Public select" ON public.files FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert" ON public.files;
DROP POLICY IF EXISTS "Allow public insert access" ON public.files;
CREATE POLICY "Public insert" ON public.files FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update" ON public.files;
CREATE POLICY "Public update" ON public.files FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete" ON public.files;
CREATE POLICY "Public delete" ON public.files FOR DELETE USING (true);

-- 6. Recreate SELECT, INSERT, UPDATE policies for public.user_logins
DROP POLICY IF EXISTS "Public select logins" ON public.user_logins;
CREATE POLICY "Public select logins" ON public.user_logins FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert logins" ON public.user_logins;
CREATE POLICY "Public insert logins" ON public.user_logins FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update logins" ON public.user_logins;
CREATE POLICY "Public update logins" ON public.user_logins FOR UPDATE USING (true) WITH CHECK (true);
