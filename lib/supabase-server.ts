import { createClient } from '@supabase/supabase-js'

/**
 * Server-side Supabase client.
 *
 * Uses SUPABASE_SERVICE_ROLE_KEY (never exposed to the browser) so it can:
 *   - bypass Row Level Security when needed
 *   - perform admin operations (deleteUser on rollback, etc.)
 *
 * SETUP: Add to your .env.local:
 *   SUPABASE_SERVICE_ROLE_KEY=<your service role key from Supabase → Settings → API>
 *
 * Falls back to the anon key in dev if the service role key is missing,
 * but admin operations (like deleteUser) will still fail — add the real key.
 */
export function createServerClient() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const serviceRoleKey =
        process.env.SUPABASE_SERVICE_ROLE_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

    return createClient(supabaseUrl, serviceRoleKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    })
}
