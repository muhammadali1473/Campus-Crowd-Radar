import { CAMPUS_TZ, hourInCampus } from '@/lib/profile'

export type ProfileRow = { spot_id: string; dow: number; hour: number; avg_count: number }

export async function loadProfile(supabase: {
  rpc: (fn: string, args: object) => PromiseLike<{ data: unknown }>
}): Promise<ProfileRow[]> {
  const { data } = await supabase.rpc('hourly_profile', { tz: CAMPUS_TZ })
  return ((data as ProfileRow[]) ?? []).map((r) => ({ ...r, avg_count: Number(r.avg_count) }))
}

export function dowInCampus(d: Date): number {
  const name = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: CAMPUS_TZ }).format(d)
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(name)
}

// For each spot: the quietest opening hour (8-21) still ahead today, based on the same weekday's history.
export function bestTimes(rows: ProfileRow[], now = new Date()): Record<string, number | null> {
  const dow = dowInCampus(now)
  const hour = hourInCampus(now)
  const out: Record<string, number | null> = {}
  const bySpot = new Map<string, ProfileRow[]>()
  for (const r of rows) if (r.dow === dow && r.hour >= 8 && r.hour <= 21) (bySpot.get(r.spot_id) ?? bySpot.set(r.spot_id, []).get(r.spot_id)!).push(r)
  for (const [spotId, list] of bySpot) {
    const ahead = list.filter((r) => r.hour >= hour)
    const pool = ahead.length ? ahead : list
    out[spotId] = pool.reduce((a, b) => (b.avg_count < a.avg_count ? b : a)).hour
  }
  return out
}
