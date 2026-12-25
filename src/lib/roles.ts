import { createClient } from '@/lib/supabase/server'

export type Role = 'student' | 'teacher' | 'admin'
export type Viewer = { id: string; email: string; name: string; role: Role }

// The signed-in user with their role, or null.
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('profiles').select('full_name,role').eq('id', user.id).maybeSingle()
  return { id: user.id, email: user.email ?? '', name: data?.full_name ?? user.email ?? 'User', role: (data?.role as Role) ?? 'student' }
}

// The viewer if their role is allowed, otherwise null. Admins may do anything a teacher can.
export async function requireRole(...allowed: Role[]): Promise<Viewer | null> {
  const v = await getViewer()
  if (!v) return null
  if (allowed.includes(v.role) || (v.role === 'admin' && allowed.includes('teacher'))) return v
  return null
}

export const HOME: Record<Role, string> = { student: '/student', teacher: '/teacher', admin: '/admin' }
