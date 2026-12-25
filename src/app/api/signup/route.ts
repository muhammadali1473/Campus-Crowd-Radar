import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { STUDENT_PORTAL } from '@/lib/features'

// Creates a pre-confirmed account so students can sign in immediately (no email step).
export async function POST(request: Request) {
  if (!STUDENT_PORTAL) return NextResponse.json({ error: 'Student sign-up is not open yet. Teachers receive their accounts from the department administrator.' }, { status: 403 })
  const { email, password, fullName } = await request.json().catch(() => ({}))
  if (typeof email !== 'string' || !email.includes('@') || typeof password !== 'string' || password.length < 6) {
    return NextResponse.json({ error: 'Enter a valid email and a password of 6+ characters.' }, { status: 400 })
  }
  const { error } = await createAdminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: typeof fullName === 'string' ? fullName.slice(0, 80) : undefined },
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
