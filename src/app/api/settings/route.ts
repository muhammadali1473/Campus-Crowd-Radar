import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/roles'
import { createAdminClient } from '@/lib/supabase/server'

// Admin-only: change the department settings.
export async function POST(request: Request) {
  if (!(await requireRole('admin'))) return NextResponse.json({ error: 'Administrators only' }, { status: 403 })
  const { lateMinutes, passMark, requireBlink } = await request.json().catch(() => ({}))
  const intIn = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
  if (!intIn(lateMinutes, 1, 120)) return NextResponse.json({ error: 'Late time must be a whole number of minutes from 1 to 120.' }, { status: 400 })
  if (!intIn(passMark, 1, 100)) return NextResponse.json({ error: 'Pass mark must be a whole number from 1 to 100.' }, { status: 400 })
  if (typeof requireBlink !== 'boolean') return NextResponse.json({ error: 'Blink setting must be on or off.' }, { status: 400 })

  const now = new Date().toISOString()
  const { error } = await createAdminClient().from('app_settings').upsert([
    { key: 'late_after_minutes', value: lateMinutes, updated_at: now },
    { key: 'pass_mark', value: passMark, updated_at: now },
    { key: 'require_blink', value: requireBlink, updated_at: now },
  ])
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
