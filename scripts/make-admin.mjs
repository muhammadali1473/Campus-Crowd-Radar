import pg from 'pg'
const email = process.argv[2]
if (!email) { console.error('usage: node scripts/make-admin.mjs <email>'); process.exit(1) }
const client = new pg.Client({ connectionString: process.env.POSTGRES_URL_NON_POOLING?.split('?')[0], ssl: { rejectUnauthorized: false } })
await client.connect()
const { rowCount } = await client.query("update public.profiles set role='admin' where id=(select id from auth.users where email=$1)", [email])
console.log(rowCount ? `${email} is now an admin` : `no account found for ${email} (sign up first)`)
await client.end()
