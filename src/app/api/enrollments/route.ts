import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { canManageCourse, canManageStudent, teacherOrAdmin } from '@/lib/faceApi'

// Put a known student on one more course. A person can be on a course only once.
export async function POST(request: Request) {
  const v = await teacherOrAdmin()
  if (v instanceof NextResponse) return v
  const { studentId, courseId } = await request.json().catch(() => ({}))
  if (typeof studentId !== 'string' || typeof courseId !== 'string') return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (!(await canManageCourse(v, courseId))) return NextResponse.json({ error: 'You do not teach this course.' }, { status: 403 })
  if (!(await canManageStudent(v, studentId))) return NextResponse.json({ error: 'This person is not one of your students.' }, { status: 403 })

  const db = createAdminClient()
  const { data: already } = await db.from('enrollments').select('student_id').eq('course_id', courseId).eq('student_id', studentId).maybeSingle()
  if (already) return NextResponse.json({ error: 'Already registered in this course.' }, { status: 409 })
  const { error } = await db.from('enrollments').insert({ course_id: courseId, student_id: studentId })
  if (error) return NextResponse.json({ error: error.code === '23505' ? 'Already registered in this course.' : error.message }, { status: error.code === '23505' ? 409 : 500 })
  return NextResponse.json({ ok: true })
}
