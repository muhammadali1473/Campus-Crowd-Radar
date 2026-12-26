import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export type Role = 'student' | 'teacher' | 'admin'
export type Viewer = { id: string; email: string; name: string; role: Role; code: string | null; roll: string | null }

// Profiles are remembered for a minute so a page does not pay for a database round trip on every load.
// Anything that changes data (API routes) asks for a fresh read instead.
const profiles = new Map<string, { at: number; row: { full_name: string | null; role: string | null; student_code: string | null; roll_no: string | null } | null }>()

async function loadViewer(allowCached: boolean): Promise<Viewer | null> {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const claims = auth?.claims
  if (!claims?.sub) return null
  let hit = allowCached ? profiles.get(claims.sub) : undefined
  if (!hit || Date.now() - hit.at > 60000) {
    const { data } = await supabase.from('profiles').select('full_name,role,student_code,roll_no').eq('id', claims.sub).maybeSingle()
    hit = { at: Date.now(), row: data }
    profiles.set(claims.sub, hit)
  }
  const data = hit.row
  const email = typeof claims.email === 'string' ? claims.email : ''
  return { id: claims.sub, email, name: data?.full_name ?? email ?? 'User', role: (data?.role as Role) ?? 'student', code: data?.student_code ?? null, roll: data?.roll_no ?? null }
}

// The signed-in user with their role, or null. The token is checked locally and the result is
// shared by the header and the page within one request.
export const getViewer = cache(() => loadViewer(true))

// The viewer if their role is allowed, otherwise null. Admins may do anything a teacher can.
export async function requireRole(...allowed: Role[]): Promise<Viewer | null> {
  const v = await loadViewer(false)
  if (!v) return null
  if (allowed.includes(v.role) || (v.role === 'admin' && allowed.includes('teacher'))) return v
  return null
}

export const HOME: Record<Role, string> = { student: '/student', teacher: '/teacher', admin: '/admin' }
