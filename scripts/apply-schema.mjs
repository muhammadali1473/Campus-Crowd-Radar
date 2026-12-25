import { readFileSync } from 'node:fs'
import pg from 'pg'

const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8')
const client = new pg.Client({
  connectionString: process.env.POSTGRES_URL_NON_POOLING?.split('?')[0],
  ssl: { rejectUnauthorized: false },
})
await client.connect()
try {
  await client.query(sql)
  await client.query(readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8'))
  const { rows } = await client.query('select slug from public.spots order by slug')
  console.log('schema applied; spots:', rows.map((r) => r.slug).join(', '))
} finally {
  await client.end()
}
