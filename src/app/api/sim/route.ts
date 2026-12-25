import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { createAdminClient } from '@/lib/supabase/server'

// Demo simulator: each tick nudges every spot's simulated crowd toward a slowly drifting target.
export async function POST(request: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Admins only' }, { status: 403 })
  const { action, intensity = 0.6 } = await request.json().catch(() => ({}))
  const db = createAdminClient()
  const now = new Date()

  if (action === 'clear') {
    await db.from('checkins').update({ left_at: now.toISOString() }).eq('is_sim', true).is('left_at', null)
    return NextResponse.json({ ok: true })
  }

  const [{ data: spots }, { data: active }] = await Promise.all([
    db.from('spots').select('id,capacity').eq('active', true),
    db.from('checkins').select('id,spot_id').eq('is_sim', true).is('left_at', null).gt('expires_at', now.toISOString()),
  ])
  const byspot = new Map<string, string[]>()
  for (const c of active ?? []) (byspot.get(c.spot_id) ?? byspot.set(c.spot_id, []).get(c.spot_id)!).push(c.id)

  const inserts: { spot_id: string; is_sim: boolean }[] = []
  const leaving: string[] = []
  const t = now.getTime() / 60000
  const clamp = Math.max(0.05, Math.min(1, Number(intensity)))
  ;(spots ?? []).forEach((s, i) => {
    const wave = 0.5 + 0.5 * Math.sin(t / 3 + i * 1.7) // drifts between 0 and 1 every few minutes
    const target = Math.round(s.capacity * clamp * (0.1 + 0.9 * wave))
    const current = byspot.get(s.id) ?? []
    const diff = target - current.length
    const step = Math.ceil(Math.abs(diff) * 0.35)
    if (diff > 0) for (let k = 0; k < step; k++) inserts.push({ spot_id: s.id, is_sim: true })
    else leaving.push(...current.slice(0, step))
  })
  if (inserts.length) await db.from('checkins').insert(inserts)
  if (leaving.length) await db.from('checkins').update({ left_at: now.toISOString() }).in('id', leaving)
  return NextResponse.json({ ok: true, added: inserts.length, removed: leaving.length })
}
