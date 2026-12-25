// Permission and rule checks against the real database, using the demo accounts (.demo-accounts.txt, gitignored).
// Creates one test class and deletes it again at the end.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const pw = Object.fromEntries(readFileSync(new URL('../.demo-accounts.txt', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => l.split(/\s+/)))

async function login(email) {
  const c = createClient(url, anon, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email, password: pw[email] })
  assert.ifError(error)
  return c
}

const db = new pg.Client({ connectionString: process.env.POSTGRES_URL_NON_POOLING?.split('?')[0], ssl: { rejectUnauthorized: false } })
await db.connect()
const teacher = await login('teacher@attendance.demo')
const student = await login('student01@attendance.demo')
const other = await login('student02@attendance.demo')
const anonymous = createClient(url, anon, { auth: { persistSession: false } })
const ok = (name) => console.log('ok  ', name)

const { data: courses } = await teacher.from('courses').select('id,code').eq('code', 'WEB-301')
const courseId = courses[0].id
const ids = Object.fromEntries((await db.query("select email, id from auth.users where email like '%@attendance.demo'")).rows.map((r) => [r.email, r.id]))
let sessionId

try {
  // students cannot start a class
  const bad = await student.from('class_sessions').insert({ course_id: courseId })
  assert.ok(bad.error, 'student must not insert a class'); ok('student cannot start a class')

  const { data: s, error: e1 } = await teacher.from('class_sessions').insert({ course_id: courseId }).select('id').single()
  assert.ifError(e1); sessionId = s.id; ok('teacher starts a class')

  // anonymous and students cannot mark or read the gallery
  assert.ok((await anonymous.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student01@attendance.demo'] })).error); ok('anonymous cannot mark')
  assert.ok((await student.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student01@attendance.demo'] })).error); ok('student cannot mark')
  assert.ok((await student.rpc('course_face_gallery', { p_course: courseId })).error); ok('student cannot read the face gallery')
  assert.ok((await anonymous.rpc('course_face_gallery', { p_course: courseId })).error); ok('anonymous cannot read the face gallery')

  // teacher marks: first is present, second is a duplicate
  const m1 = await teacher.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student01@attendance.demo'], p_method: 'face', p_confidence: 0.3 })
  assert.equal(m1.data, 'present'); ok('face mark -> present')
  const m2 = await teacher.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student01@attendance.demo'], p_method: 'face' })
  assert.equal(m2.data, 'already'); ok('second scan is a duplicate, ignored')

  // late rule: a class that started 20 minutes ago
  await db.query("update public.class_sessions set starts_at = now() - interval '20 minutes' where id = $1", [sessionId])
  const m3 = await teacher.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student02@attendance.demo'], p_method: 'face' })
  assert.equal(m3.data, 'late'); ok('scan after 15 minutes -> late')

  // visibility
  const mine = await student.from('attendance').select('student_id').eq('session_id', sessionId)
  assert.deepEqual([...new Set(mine.data.map((r) => r.student_id))], [ids['student01@attendance.demo']]); ok('student sees only their own record')
  const theirs = await other.from('attendance').select('student_id').eq('session_id', sessionId)
  assert.deepEqual(theirs.data.map((r) => r.student_id), [ids['student02@attendance.demo']]); ok('another student sees only theirs')
  assert.equal((await anonymous.from('attendance').select('id')).data?.length ?? 0, 0); ok('anonymous sees nothing')
  assert.equal((await student.from('face_templates').select('student_id')).data.length <= 1, true); ok('student cannot read other faces')

  // closing marks everyone else absent
  const closed = await teacher.rpc('close_session', { p_session: sessionId })
  assert.equal(closed.data, 8); ok('closing the class marks the 8 unscanned students absent')
  const after = await teacher.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student03@attendance.demo'], p_method: 'face' })
  assert.ok(after.error); ok('face scan after closing is refused')

  // manual override still works
  const man = await teacher.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student03@attendance.demo'], p_method: 'manual', p_status: 'present', p_note: 'test' })
  assert.equal(man.data, 'present'); ok('teacher can fix a mark by hand after closing')

  // students cannot write attendance directly
  assert.ok((await student.from('attendance').update({ status: 'present' }).eq('session_id', sessionId)).data === null); ok('student update attempt has no effect')
  const row = await db.query("select status from public.attendance where session_id = $1 and student_id = $2", [sessionId, ids['student04@attendance.demo']])
  assert.equal(row.rows[0].status, 'absent'); ok('absent stays absent')
  console.log('\nall database checks passed')
} finally {
  if (sessionId) await db.query('delete from public.class_sessions where id = $1', [sessionId])
  await db.end()
}
