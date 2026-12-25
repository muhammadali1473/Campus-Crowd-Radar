// Demo data: one teacher, ten students, two courses and five weeks of simulated attendance.
// Passwords are random and written to .demo-accounts.txt (gitignored), never printed.
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).auth.admin
const db = new pg.Client({ connectionString: process.env.POSTGRES_URL_NON_POOLING?.split('?')[0], ssl: { rejectUnauthorized: false } })
await db.connect()

const lines = []
async function ensureUser(email, fullName) {
  const password = randomBytes(9).toString('base64url')
  const { data, error } = await auth.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } })
  if (data?.user) {
    lines.push(`${email}  ${password}`)
    return data.user.id
  }
  if (!/already|registered|exists/i.test(error?.message ?? '')) throw error
  const { rows } = await db.query('select id from auth.users where email = $1', [email])
  return rows[0].id
}

const students = [
  ['Ahmad Khan', '24MDB-CS601'], ['Bilal Hussain', '24MDB-CS602'], ['Hira Naz', '24MDB-CS603'], ['Usman Ali', '24MDB-CS604'],
  ['Sana Gul', '24MDB-CS605'], ['Zeeshan Afridi', '24MDB-CS606'], ['Maryam Bibi', '24MDB-CS607'], ['Faisal Shah', '24MDB-CS608'],
  ['Noor Fatima', '24MDB-CS609'], ['Hamza Yousaf', '24MDB-CS610'],
]
const probs = [0.97, 0.93, 0.9, 0.86, 0.82, 0.78, 0.72, 0.66, 0.6, 0.5]

const teacherId = await ensureUser('teacher@attendance.demo', 'Dr. Demo Teacher')
await db.query("update public.profiles set role = 'teacher' where id = $1", [teacherId])

const studentIds = []
for (let i = 0; i < students.length; i++) {
  const id = await ensureUser(`student${String(i + 1).padStart(2, '0')}@attendance.demo`, students[i][0])
  await db.query('update public.profiles set roll_no = $2 where id = $1', [id, students[i][1]])
  studentIds.push(id)
}

// code, name, timetable [weekday, 'HH:MM', minutes]. Codes and times are placeholders; edit them in the admin page.
const COURSES = [
  ['IS', 'Information Security', [[1, '09:00', 60], [3, '09:00', 60]]],
  ['WD', 'Web Design', [[2, '09:00', 60], [4, '09:00', 60]]],
  ['WL', 'Web Lab', [[5, '09:00', 180]]],
  ['ISL', 'Information Security Lab', [[1, '11:00', 180]]],
  ['PAI', 'Programming for AI', [[2, '11:00', 60], [4, '11:00', 60]]],
  ['PAIL', 'Programming for AI Lab', [[3, '11:00', 180]]],
  ['ML', 'Machine Learning (Theory)', [[1, '14:00', 60], [3, '14:00', 60]]],
  ['MLL', 'ML Lab', [[4, '14:00', 180]]],
]
const courses = COURSES.map(([code, name]) => [code, name])
for (const [code, name] of courses) {
  const { rows } = await db.query(
    'insert into public.courses(code, name, teacher_id) values ($1,$2,$3) on conflict (code) do update set name = excluded.name, teacher_id = excluded.teacher_id returning id',
    [code, name, teacherId],
  )
  const courseId = rows[0].id
  for (const sid of studentIds) await db.query('insert into public.enrollments(course_id, student_id) values ($1,$2) on conflict do nothing', [courseId, sid])

  const slots = COURSES.find((c) => c[0] === code)[2]
  const { rows: haveSlots } = await db.query('select count(*)::int as n from public.course_slots where course_id = $1', [courseId])
  if (haveSlots[0].n === 0) for (const [d, t, m] of slots) await db.query('insert into public.course_slots(course_id, weekday, start_time, minutes) values ($1,$2,$3,$4)', [courseId, d, t, m])

  const { rows: old } = await db.query("select count(*)::int as n from public.class_sessions where course_id = $1 and ends_at < now() - interval '1 day'", [courseId])
  if (old[0].n >= 5) continue
  let made = 0
  for (let back = 1; made < 12 && back < 60; back++) {
    const day = new Date(Date.now() - back * 86400000)
    if ([0, 6].includes(day.getUTCDay())) continue
    day.setUTCHours([4, 6, 9][COURSES.findIndex((c) => c[0] === code) % 3], 0, 0, 0) // 9am / 11am / 2pm Pakistan time
    const end = new Date(day.getTime() + 3600000)
    const s = await db.query("insert into public.class_sessions(course_id, starts_at, ends_at, status, closed_at) values ($1,$2,$3,'closed',$3) returning id", [courseId, day, end])
    for (let i = 0; i < studentIds.length; i++) {
      const present = Math.random() < probs[i]
      const late = present && Math.random() < 0.1
      const markedAt = new Date(day.getTime() + (present ? (late ? 20 + Math.random() * 20 : Math.random() * 10) : 60) * 60000)
      await db.query(
        'insert into public.attendance(session_id, student_id, status, marked_at, method, confidence) values ($1,$2,$3,$4,$5,$6) on conflict do nothing',
        [s.rows[0].id, studentIds[i], present ? (late ? 'late' : 'present') : 'absent', markedAt, present ? 'face' : 'auto', present ? 0.35 + Math.random() * 0.1 : null],
      )
    }
    made++
  }
}

if (lines.length) writeFileSync(new URL('../.demo-accounts.txt', import.meta.url), lines.join('\n') + '\n', { flag: 'a' })
console.log('demo data ready; new accounts written to .demo-accounts.txt:', lines.length)
await db.end()
