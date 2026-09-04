import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const rawAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

/**
 * Checks whether Supabase is actively configured with valid environment credentials.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    rawUrl &&
      rawAnonKey &&
      rawUrl !== 'https://placeholder.supabase.co' &&
      !rawUrl.includes('placeholder')
  );
}

// Fallback dummy values during build-time module evaluation to prevent instantiation crashes
const supabaseUrl =
  rawUrl && rawUrl.startsWith('http') ? rawUrl : 'https://placeholder.supabase.co';
const supabaseAnonKey = rawAnonKey || 'placeholder-anon-key';
const supabaseServiceKey = rawServiceKey || supabaseAnonKey;

// Anonymous client for public/client operations
export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey);

// Privileged server-only client using service role key (bypasses RLS)
export const supabaseAdmin: SupabaseClient = createClient(
  supabaseUrl,
  supabaseServiceKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);
