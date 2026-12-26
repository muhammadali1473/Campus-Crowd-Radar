import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { STUDENT_PORTAL, TEACHER_SIGNUP } from '@/lib/features'

// Creates a pre-confirmed account so people can sign in immediately (no email step). While the student
// portal is closed, a new account is a teacher account with no courses until the administrator assigns one.
export async function POST(request: Request) {
  if (!STUDENT_PORTAL && !TEACHER_SIGNUP) return NextResponse.json({ error: 'Sign-up is closed. Accounts are issued by the department administrator.' }, { status: 403 })
  const { email, password, fullName } = await request.json().catch(() => ({}))
  if (typeof email !== 'string' || !email.includes('@') || typeof password !== 'string' || password.length < 6) {
    return NextResponse.json({ error: 'Enter a valid email and a password of 6+ characters.' }, { status: 400 })
  }
  const name = typeof fullName === 'string' ? fullName.trim().slice(0, 80) : ''
  if (!STUDENT_PORTAL && name.length < 2) return NextResponse.json({ error: 'Enter your full name.' }, { status: 400 })
  const db = createAdminClient()
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name || undefined },
  })
  if (error || !data.user) return NextResponse.json({ error: error?.message ?? 'Could not create the account.' }, { status: 400 })
  if (!STUDENT_PORTAL) await db.from('profiles').update({ role: 'teacher' }).eq('id', data.user.id)
  return NextResponse.json({ ok: true })
}
