import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url) });

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_BUCKET = process.env.SUPABASE_BUCKET || 'files';

let bucketVerified = false;

export function getSupabaseClient() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in backend/.env'
    );
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
}

export async function getStorageBucket() {
  const client = getSupabaseClient();

  if (!bucketVerified) {
    const { error: getError } = await client.storage.getBucket(SUPABASE_BUCKET);
    if (getError) {
      const { error: createError } = await client.storage.createBucket(
        SUPABASE_BUCKET,
        { public: false }
      );
      if (
        createError &&
        !createError.message.toLowerCase().includes('already exists')
      ) {
        throw new Error(createError.message);
      }
    }
    bucketVerified = true;
  }

  return client.storage.from(SUPABASE_BUCKET);
}
