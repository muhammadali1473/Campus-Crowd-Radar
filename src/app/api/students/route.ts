import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { canManageCourse, teacherOrAdmin } from '@/lib/faceApi'

// Add a student who has no account yet, and put them on a course. They can then be registered at the classroom camera.
export async function POST(request: Request) {
  const v = await teacherOrAdmin()
  if (v instanceof NextResponse) return v
  const { fullName, rollNo, courseId } = await request.json().catch(() => ({}))
  const name = typeof fullName === 'string' ? fullName.trim().slice(0, 80) : ''
  const roll = typeof rollNo === 'string' ? rollNo.trim().toUpperCase().slice(0, 30) : ''
  if (!name || !/^[A-Z0-9-]{3,30}$/.test(roll) || typeof courseId !== 'string') {
    return NextResponse.json({ error: 'Enter a name and a roll number such as 24MDB-CS612.' }, { status: 400 })
  }
  if (!(await canManageCourse(v, courseId))) return NextResponse.json({ error: 'You do not teach this course.' }, { status: 403 })

  const db = createAdminClient()
  const { data: taken } = await db.from('profiles').select('id').eq('roll_no', roll).maybeSingle()
  if (taken) return NextResponse.json({ error: 'A student with this roll number already exists. Choose them from the list.' }, { status: 409 })

  // placeholder login: nobody knows the password, so the account only exists to hold attendance
  const { data, error } = await db.auth.admin.createUser({
    email: `${roll.toLowerCase()}@students.attendance.local`,
    password: randomBytes(24).toString('base64url'),
    email_confirm: true,
    user_metadata: { full_name: name },
  })
  if (error || !data.user) return NextResponse.json({ error: error?.message ?? 'Could not create the student' }, { status: 500 })
  await db.from('profiles').update({ roll_no: roll, full_name: name }).eq('id', data.user.id)
  await db.from('enrollments').insert({ course_id: courseId, student_id: data.user.id })
  return NextResponse.json({ ok: true, student: { id: data.user.id, name, roll } })
}
