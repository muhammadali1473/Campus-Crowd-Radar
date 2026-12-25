import { NextResponse } from 'next/server'
import { canManageCourse, createStudent, teacherOrAdmin } from '@/lib/faceApi'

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
  const s = await createStudent(name, roll, courseId)
  if ('error' in s) return NextResponse.json({ error: s.error }, { status: s.status })
  return NextResponse.json({ ok: true, student: { id: s.id, name: s.name, roll: s.roll } })
}
