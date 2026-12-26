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

const { data: courses } = await teacher.from('courses').select('id,code').eq('code', 'WD')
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
  const enrolledWd = (await db.query('select count(*)::int as n from public.enrollments where course_id = $1', [courseId])).rows[0].n
  assert.equal(closed.data, enrolledWd - 2); ok(`closing the class marks the ${enrolledWd - 2} unscanned students absent (${enrolledWd} enrolled, 2 scanned)`)
  const after = await teacher.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student03@attendance.demo'], p_method: 'face' })
  assert.ok(after.error); ok('face scan after closing is refused')

  // manual override still works
  const man = await teacher.rpc('mark_attendance', { p_session: sessionId, p_student: ids['student03@attendance.demo'], p_method: 'manual', p_status: 'present', p_note: 'test' })
  assert.equal(man.data, 'present'); ok('teacher can fix a mark by hand after closing')

  // students cannot write attendance directly
  assert.ok((await student.from('attendance').update({ status: 'present' }).eq('session_id', sessionId)).data === null); ok('student update attempt has no effect')
  const row = await db.query("select status from public.attendance where session_id = $1 and student_id = $2", [sessionId, ids['student04@attendance.demo']])
  assert.equal(row.rows[0].status, 'absent'); ok('absent stays absent')
  // ---- phase 2: timetable, hands-free classes
  const local = new Date(Date.now() + 5 * 3600000) // Asia/Karachi is UTC+5
  const dow = local.getUTCDay()
  const startLocal = new Date(local.getTime() - 5 * 60000) // started 5 minutes ago
  const hhmm = `${String(startLocal.getUTCHours()).padStart(2, '0')}:${String(startLocal.getUTCMinutes()).padStart(2, '0')}:00`
  const { rows: dbs } = await db.query("select id from public.courses where code = 'IS'")
  const dbsId = dbs[0].id
  await db.query('delete from public.class_sessions where course_id = $1 and auto', [dbsId])
  const slot = (await db.query('insert into public.course_slots(course_id, weekday, start_time, minutes) values ($1,$2,$3,60) returning id', [dbsId, dow, hhmm])).rows[0].id
  try {
    assert.ok((await anonymous.rpc('sync_sessions')).error); ok('anonymous cannot sync the timetable')
    const first = await teacher.rpc('sync_sessions')
    assert.equal(first.data, 1); ok('class opens by itself when its slot is running')
    const again = await teacher.rpc('sync_sessions')
    assert.equal(again.data, 0); ok('syncing again does not open a second class')
    const auto = await db.query('select id, status, auto from public.class_sessions where slot_id = $1', [slot])
    assert.equal(auto.rows.length, 1); assert.equal(auto.rows[0].status, 'open'); assert.equal(auto.rows[0].auto, true); ok('exactly one automatic open class')
    assert.ok((await student.from('course_slots').insert({ course_id: dbsId, weekday: 1, start_time: '10:00', minutes: 60 })).error); ok('student cannot add timetable slots')
    // end the class in the past: the next sync closes it and marks everyone absent
    await db.query("update public.class_sessions set ends_at = now() - interval '1 minute' where slot_id = $1", [slot])
    await teacher.rpc('sync_sessions')
    const closedNow = await db.query("select s.status, (select count(*)::int from public.attendance a where a.session_id = s.id and a.status = 'absent') as absent from public.class_sessions s where s.slot_id = $1", [slot])
    assert.equal(closedNow.rows[0].status, 'closed'); const enrolledIs = (await db.query('select count(*)::int as n from public.enrollments where course_id = $1', [dbsId])).rows[0].n
    assert.equal(closedNow.rows[0].absent, enrolledIs); ok(`finished class closes by itself and marks all ${enrolledIs} absent`)
  } finally {
    await db.query('delete from public.class_sessions where slot_id = $1', [slot])
    await db.query('delete from public.course_slots where id = $1', [slot])
  }
  // ---- recognition must work with no class running: the gallery covers every course the teacher teaches
  const faceRow = Array.from({ length: 128 }, (_, i) => Math.sin(i))
  await db.query("insert into public.face_templates(student_id, descriptors) values ($1, $2) on conflict (student_id) do update set descriptors = excluded.descriptors", [ids['student05@attendance.demo'], JSON.stringify([faceRow])])
  try {
    const gal = await teacher.rpc('my_face_gallery')
    assert.ifError(gal.error)
    assert.ok(gal.data.some((g) => g.student_id === ids['student05@attendance.demo'])); ok('teacher gets the faces of students on any of their courses')
    assert.ok((await anonymous.rpc('my_face_gallery')).error); ok('anonymous cannot read faces')
    const sgal = await student.rpc('my_face_gallery')
    assert.equal(sgal.data?.length ?? 0, 0); ok('a student gets no faces')
  } finally {
    await db.query('delete from public.face_templates where student_id = $1', [ids['student05@attendance.demo']])
  }
  // ---- the late time comes from the settings table
  await db.query("update public.app_settings set value = '5'::jsonb where key = 'late_after_minutes'")
  const { rows: pai } = await db.query("select id from public.courses where code = 'PAI'")
  const ls2 = (await teacher.from('class_sessions').insert({ course_id: pai[0].id }).select('id').single()).data.id
  try {
    await db.query("update public.class_sessions set starts_at = now() - interval '8 minutes' where id = $1", [ls2])
    const lateNow = await teacher.rpc('mark_attendance', { p_session: ls2, p_student: ids['student06@attendance.demo'], p_method: 'face' })
    assert.equal(lateNow.data, 'late'); ok('with the late time set to 5 minutes, a scan after 8 minutes is Late')
    await db.query("update public.app_settings set value = '15'::jsonb where key = 'late_after_minutes'")
    const onTime = await teacher.rpc('mark_attendance', { p_session: ls2, p_student: ids['student07@attendance.demo'], p_method: 'face' })
    assert.equal(onTime.data, 'present'); ok('with the late time back at 15 minutes, a scan after 8 minutes is Present')
  } finally {
    await db.query("update public.app_settings set value = '15'::jsonb where key = 'late_after_minutes'")
    await db.query('delete from public.class_sessions where id = $1', [ls2])
  }
  const stuWrite = await student.from('app_settings').update({ value: 1 }).eq('key', 'pass_mark').select()
  assert.equal(stuWrite.data?.length ?? 0, 0); ok('a student cannot change a setting directly')
  assert.equal((await anonymous.from('app_settings').select('key')).data?.length ?? 0, 0); ok('anonymous cannot read the settings')
  const info = await teacher.rpc('my_face_info')
  assert.ifError(info.error); assert.ok(Array.isArray(info.data)); ok('teacher can read when faces were registered (no face data)')
  assert.ok((await anonymous.rpc('my_face_info')).error); ok('anonymous cannot read face registration info')
  console.log('\nall database checks passed')
} finally {
  if (sessionId) await db.query('delete from public.class_sessions where id = $1', [sessionId])
  await db.end()
}
