import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const DEFAULT_SUPABASE_URL = 'https://orlamjpjqkymmhfjurho.supabase.co'
const DEFAULT_SUPABASE_KEY = 'sb_publishable_a6-RZ5VYFhl3vySBUosILg_LrXrL5Tf'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || DEFAULT_SUPABASE_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null

export function sendKeepaliveRpc(fnName: string, body: Record<string, unknown>) {
  if (!isSupabaseConfigured) return
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: supabaseAnonKey,
    }
    if (!supabaseAnonKey.startsWith('sb_publishable_')) {
      headers.Authorization = `Bearer ${supabaseAnonKey}`
    }
    void fetch(`${supabaseUrl}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      keepalive: true,
      headers,
      body: JSON.stringify(body),
    })
  } catch {
    // Ignore unload errors; heartbeat sweep will clean up stale connections.
  }
}
