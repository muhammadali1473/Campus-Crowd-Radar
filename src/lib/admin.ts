import { createClient } from '@/lib/supabase/server'

// Returns the signed-in admin's user id, or null for anyone else.
export async function requireAdmin(): Promise<string | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  return data?.role === 'admin' ? user.id : null
}
