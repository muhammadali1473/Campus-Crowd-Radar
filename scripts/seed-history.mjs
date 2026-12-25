// Generates 14 days of realistic simulated check-ins so charts and predictions have data.
import pg from 'pg'
import { hourFactor } from '../src/lib/profile.ts'

const client = new pg.Client({ connectionString: process.env.POSTGRES_URL_NON_POOLING?.split('?')[0], ssl: { rejectUnauthorized: false } })
await client.connect()
const { rows: spots } = await client.query('select id, category, capacity from public.spots')
await client.query('delete from public.checkins where is_sim = true')

const TZ_OFFSET_H = 5 // Asia/Karachi (UTC+5): local hour -> UTC hour
const ids = [], created = [], left = []
const now = Date.now()
for (let d = 14; d >= 0; d--) {
  const base = new Date(now - d * 86400000)
  const dow = base.getUTCDay()
  const dayScale = dow === 0 || dow === 6 ? 0.25 : 1 // quiet weekends
  for (const s of spots) {
    for (let hr = 7; hr <= 21; hr++) {
      const arrivals = Math.round(s.capacity * 0.25 * hourFactor(s.category, hr) * dayScale * (0.7 + Math.random() * 0.6))
      for (let i = 0; i < arrivals; i++) {
        const start = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), hr - TZ_OFFSET_H) + Math.random() * 3600000
        const end = start + (10 + Math.random() * 50) * 60000
        if (end > now) continue
        ids.push(s.id); created.push(new Date(start).toISOString()); left.push(new Date(end).toISOString())
      }
    }
  }
}
for (let i = 0; i < ids.length; i += 2000) {
  await client.query(
    `insert into public.checkins(spot_id,is_sim,created_at,expires_at,left_at)
     select unnest($1::uuid[]), true, unnest($2::timestamptz[]), unnest($3::timestamptz[]), unnest($3::timestamptz[])`,
    [ids.slice(i, i + 2000), created.slice(i, i + 2000), left.slice(i, i + 2000)],
  )
}
console.log(`seeded ${ids.length} simulated check-ins`)
await client.end()
