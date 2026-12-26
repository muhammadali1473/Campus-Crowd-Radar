import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export type Role = 'student' | 'teacher' | 'admin'
export type Viewer = { id: string; email: string; name: string; role: Role; code: string | null; roll: string | null }

// The signed-in user with their role, or null. The token is checked locally (no round trip to the
// auth server) and the result is shared by the header and the page within one request.
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const claims = auth?.claims
  if (!claims?.sub) return null
  const { data } = await supabase.from('profiles').select('full_name,role,student_code,roll_no').eq('id', claims.sub).maybeSingle()
  const email = typeof claims.email === 'string' ? claims.email : ''
  return { id: claims.sub, email, name: data?.full_name ?? email ?? 'User', role: (data?.role as Role) ?? 'student', code: data?.student_code ?? null, roll: data?.roll_no ?? null }
})

// The viewer if their role is allowed, otherwise null. Admins may do anything a teacher can.
export async function requireRole(...allowed: Role[]): Promise<Viewer | null> {
  const v = await getViewer()
  if (!v) return null
  if (allowed.includes(v.role) || (v.role === 'admin' && allowed.includes('teacher'))) return v
  return null
}

export const HOME: Record<Role, string> = { student: '/student', teacher: '/teacher', admin: '/admin' }
