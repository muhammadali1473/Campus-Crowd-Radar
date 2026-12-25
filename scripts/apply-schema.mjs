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
  const { rows } = await client.query("select table_name from information_schema.tables where table_schema='public' and table_name in ('courses','enrollments','face_templates','class_sessions','attendance') order by 1")
  console.log('schema applied; tables:', rows.map((r) => r.table_name).join(', '))
} finally {
  await client.end()
}
