import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { createAdminClient } from '@/lib/supabase/server'

// Admin-only: save where each spot sits on the real map.
export async function POST(request: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Admins only' }, { status: 403 })
  const body = await request.json().catch(() => null)
  const list: unknown = body?.positions
  if (!Array.isArray(list) || list.length === 0 || list.length > 100) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  const db = createAdminClient()
  for (const p of list) {
    const { id, lat, lng } = p ?? {}
    if (typeof id !== 'string' || typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return NextResponse.json({ error: 'Bad position' }, { status: 400 })
    }
    const { error } = await db.from('spots').update({ lat, lng }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
