import { requireAdmin } from '@/lib/admin'
import { createAdminClient } from '@/lib/supabase/server'

// CSV of the last 7 days of check-ins (admins only).
export async function GET() {
  if (!(await requireAdmin())) return new Response('Admins only', { status: 403 })
  const db = createAdminClient()
  const since = new Date(Date.now() - 7 * 86400000).toISOString()
  const { data: spots } = await db.from('spots').select('id,name')
  const names = new Map((spots ?? []).map((s) => [s.id, s.name]))
  const lines = ['spot,checked_in_at,left_at,simulated']
  for (let from = 0; from < 20000; from += 1000) {
    const { data } = await db
      .from('checkins')
      .select('spot_id,created_at,left_at,is_sim')
      .gte('created_at', since)
      .order('created_at')
      .range(from, from + 999)
    if (!data?.length) break
    for (const r of data) lines.push(`"${names.get(r.spot_id) ?? r.spot_id}",${r.created_at},${r.left_at ?? ''},${r.is_sim}`)
    if (data.length < 1000) break
  }
  return new Response(lines.join('\n'), {
    headers: { 'content-type': 'text/csv', 'content-disposition': 'attachment; filename="crowd-radar-checkins.csv"' },
  })
}
