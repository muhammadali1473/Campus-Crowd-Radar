import type { SupabaseClient } from '@supabase/supabase-js'

// Closes classes whose time is over and marks the unscanned students absent. Page loads share one
// run every 15 seconds instead of each waiting for its own.
let lastRun = 0
export async function closeOverdue(supabase: SupabaseClient) {
  const now = Date.now()
  if (now - lastRun < 15000) return
  lastRun = now
  await supabase.rpc('close_overdue_sessions')
}
