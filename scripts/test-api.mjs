// Checks the register and add-student routes against a running dev server (default http://localhost:3000).
// Signs in as demo accounts and sends the session cookie the way a browser would. Cleans up after itself.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

const base = process.env.BASE ?? 'http://localhost:3000'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const ref = new URL(url).hostname.split('.')[0]
const pw = Object.fromEntries(readFileSync(new URL('../.demo-accounts.txt', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => l.split(/\s+/)))

async function cookieFor(email) {
  const c = createClient(url, anon, { auth: { persistSession: false } })
  const { data, error } = await c.auth.signInWithPassword({ email, password: pw[email] })
  assert.ifError(error)
  const value = 'base64-' + Buffer.from(JSON.stringify(data.session)).toString('base64url')
  const parts = value.match(/.{1,3180}/g)
  return parts.length === 1 ? `sb-${ref}-auth-token=${parts[0]}` : parts.map((p, i) => `sb-${ref}-auth-token.${i}=${p}`).join('; ')
}
const post = (path, cookie, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', cookie: cookie ?? '' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }))
const ok = (n) => console.log('ok  ', n)

const db = new pg.Client({ connectionString: process.env.POSTGRES_URL_NON_POOLING?.split('?')[0], ssl: { rejectUnauthorized: false } })
await db.connect()
const id = async (email) => (await db.query('select id from auth.users where email = $1', [email])).rows[0].id
const s1 = await id('student01@attendance.demo'), s2 = await id('student02@attendance.demo')
const stranger = (await db.query("select p.id from public.profiles p where p.role = 'student' and not exists (select 1 from public.enrollments e where e.student_id = p.id) limit 1")).rows[0]?.id
const { rows: web } = await db.query("select id from public.courses where code = 'WD'")
const teacher = await cookieFor('teacher@attendance.demo')
const student = await cookieFor('student03@attendance.demo')
const rnd = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 }
const faceVec = (seed) => { const r = rnd(seed); return Array.from({ length: 128 }, () => r() - 0.5) }
const mine = [faceVec(101), faceVec(101), faceVec(101)]
let createdUser, walkIn

try {
  assert.equal((await post('/api/faces/register', null, { studentId: s1, descriptors: mine, consent: true })).status, 403); ok('anonymous cannot register a face')
  assert.equal((await post('/api/faces/register', student, { studentId: s1, descriptors: mine, consent: true })).status, 403); ok('a student cannot register a face')
  assert.equal((await post('/api/faces/register', teacher, { studentId: s1, descriptors: mine, consent: false })).status, 400); ok('no consent, no registration')
  assert.equal((await post('/api/faces/register', teacher, { studentId: s1, descriptors: [[1, 2, 3]], consent: true })).status, 400); ok('malformed face data is refused')
  if (stranger) { assert.equal((await post('/api/faces/register', teacher, { studentId: stranger, descriptors: mine, consent: true })).status, 403); ok('teacher cannot register a student from another course') }

  const reg = await post('/api/faces/register', teacher, { studentId: s1, descriptors: mine, consent: true })
  assert.equal(reg.status, 200, JSON.stringify(reg.body)); ok('teacher registers a student at the camera')
  const saved = await db.query('select jsonb_array_length(descriptors) as n from public.face_templates where student_id = $1', [s1])
  assert.equal(saved.rows[0].n, 3); ok('three face templates saved')
  const dup = await post('/api/faces/register', teacher, { studentId: s2, descriptors: mine, consent: true })
  assert.equal(dup.status, 409); ok(`the same face cannot be registered to a second student (${dup.body.error})`)
  assert.equal((await post('/api/faces/register', teacher, { studentId: s1, descriptors: mine, consent: true })).status, 200); ok('re-registering the same student works')

  assert.equal((await post('/api/students', student, { fullName: 'X Y', rollNo: 'TEST-001', courseId: web[0].id })).status, 403); ok('a student cannot add students')
  assert.equal((await post('/api/students', teacher, { fullName: 'X Y', rollNo: 'bad roll!', courseId: web[0].id })).status, 400); ok('bad roll number refused')
  const add = await post('/api/students', teacher, { fullName: 'Test Walkin', rollNo: 'TEST-777', courseId: web[0].id })
  assert.equal(add.status, 200, JSON.stringify(add.body)); createdUser = add.body.student.id; ok('teacher adds a walk-in student')
  assert.equal((await db.query('select 1 from public.enrollments where student_id = $1 and course_id = $2', [createdUser, web[0].id])).rowCount, 1); ok('the new student is on the course')
  const code = (await db.query('select student_code from public.profiles where id = $1', [createdUser])).rows[0].student_code
  assert.match(code, /^FA-\d{5}$/); ok(`the new student got a unique ID code (${code})`)
  const dupCodes = (await db.query('select count(*)::int as n from (select student_code from public.profiles group by 1 having count(*) > 1) d')).rows[0].n
  assert.equal(dupCodes, 0); ok('no two people share an ID code')
  assert.equal((await post('/api/students', teacher, { fullName: 'Again', rollNo: 'TEST-777', courseId: web[0].id })).status, 409); ok('the same roll number cannot be used twice')
  // ---- new face at the camera: name once, unique code, enrolled, present next time
  const fresh = [faceVec(303), faceVec(303), faceVec(303)]
  const w = (c, extra = {}) => post('/api/faces/walkin', c, { fullName: 'Walk In Tester', rollNo: 'TEST-WALK1', courseId: web[0].id, descriptors: fresh, consent: true, ...extra })
  assert.equal((await w(null)).status, 403); ok('anonymous cannot register a new face')
  assert.equal((await w(student)).status, 403); ok('a student cannot register a new face')
  assert.equal((await w(teacher, { consent: false })).status, 400); ok('a new face needs consent')
  assert.equal((await w(teacher, { fullName: 'A' })).status, 400); ok('a new face needs a name')
  assert.equal((await w(teacher, { rollNo: '' })).status, 400); ok('a new face needs a roll number')
  const wi = await w(teacher)
  assert.equal(wi.status, 200, JSON.stringify(wi.body)); walkIn = wi.body.student.id
  assert.match(wi.body.student.code, /^FA-[0-9]{5}$/); ok(`new face saved with a name and a unique code (${wi.body.student.code})`)
  const teacherCourses = (await db.query("select count(*)::int as n from public.courses where teacher_id = (select teacher_id from public.courses where id = $1)", [web[0].id])).rows[0].n
  const joined = (await db.query('select count(*)::int as n from public.enrollments where student_id = $1', [walkIn])).rows[0].n
  assert.equal(joined, teacherCourses); assert.ok(joined > 1); ok(`the new person joined all ${joined} of that teacher's courses`)
  assert.equal((await db.query('select jsonb_array_length(descriptors) as n from public.face_templates where student_id = $1', [walkIn])).rows[0].n, 3); ok('their face is stored for next time')
  const again = await w(teacher, { fullName: 'Same Person Again' })
  assert.equal(again.status, 409); ok(`the same face cannot become a second person (${again.body.error})`)
  const other = await post('/api/faces/register', teacher, { studentId: s2, descriptors: fresh, consent: true })
  assert.equal(other.status, 409); ok('and it cannot be registered to an existing student either')
  // ---- one registration per person per course
  const { rows: pc } = await db.query("select id from public.courses where code = 'PAI'")
  const er = (c, body) => post('/api/enrollments', c, body)
  const already = await er(teacher, { studentId: s1, courseId: web[0].id })
  assert.equal(already.status, 409); ok(`adding someone to a course they are already on is refused (${already.body.error})`)
  assert.equal((await er(null, { studentId: s1, courseId: web[0].id })).status, 403); ok('anonymous cannot add people to courses')
  assert.equal((await er(student, { studentId: s1, courseId: web[0].id })).status, 403); ok('a student cannot add people to courses')
  await db.query('delete from public.enrollments where student_id = $1 and course_id = $2', [s1, pc[0].id])
  const added = await er(teacher, { studentId: s1, courseId: pc[0].id })
  assert.equal(added.status, 200, JSON.stringify(added.body)); ok('a known student is added to one more course')
  assert.equal((await er(teacher, { studentId: s1, courseId: pc[0].id })).status, 409); ok('and a second add is refused')
  assert.equal((await db.query('select count(*)::int as n from public.enrollments where student_id = $1 and course_id = $2', [s1, pc[0].id])).rows[0].n, 1); ok('the database holds exactly one registration')
  await assert.rejects(db.query('insert into public.enrollments(course_id, student_id) values ($1, $2)', [pc[0].id, s1]), /duplicate key|unique/i); ok('the database itself rejects a duplicate registration')
  await db.query('insert into public.enrollments(course_id, student_id) values ($1, $2) on conflict do nothing', [pc[0].id, s1])
  // ---- teacher dashboard exports: one day, one student
  const get = (path, c) => fetch(base + path, { headers: { cookie: c ?? '' } }).then(async (r) => ({ status: r.status, text: await r.text(), type: r.headers.get('content-type') ?? '' }))
  const pk = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(d)
  const { rows: sample } = await db.query("select s.starts_at, s.course_id, a.student_id from public.class_sessions s join public.attendance a on a.session_id = s.id where s.slot_id is null and s.status = 'closed' order by s.starts_at desc limit 1")
  const day = pk(sample[0].starts_at)
  assert.equal((await get('/api/export?date=' + day, null)).status, 403); ok('anonymous cannot download attendance')
  assert.equal((await get('/api/export?date=' + day, student)).status, 403); ok('a student cannot download attendance')
  assert.equal((await get('/api/export?date=not-a-date', teacher)).status, 400); ok('a bad date is refused')
  const oneDay = await get('/api/export?date=' + day, teacher)
  assert.equal(oneDay.status, 200); assert.match(oneDay.type, /text\/csv/)
  const lines = oneDay.text.split('\n')
  assert.equal(lines[0], '"Student Name","Roll Number","Registration Code","Course","Date","Attendance Status","Face Scanning Time","How Marked"'); ok('the CSV has the columns from the brief')
  assert.ok(lines.length > 1 && lines.slice(1).every((l) => l.includes(`"${day}"`))); ok(`a one-day CSV holds only that day (${lines.length - 1} rows for ${day})`)
  const oneStudent = await get('/api/export?student=' + sample[0].student_id, teacher)
  const names = new Set(oneStudent.text.split('\n').slice(1).map((l) => l.split('","')[0]))
  assert.equal(names.size, 1); ok('a per-student CSV holds only that student')
  const tomorrow = pk(new Date(Date.now() + 10 * 86400000))
  assert.equal((await get('/api/export?date=' + tomorrow, teacher)).text.split('\n').length, 1); ok('a day with no classes gives just the header')
  console.log('\nall api checks passed')
} finally {
  await db.query('delete from public.face_templates where student_id = any($1)', [[s1, s2]])
  if (walkIn) await createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).auth.admin.deleteUser(walkIn)
  if (createdUser) {
    const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
    await admin.auth.admin.deleteUser(createdUser)
  }
  await db.end()
}
