import { NextResponse } from 'next/server'
import { canManageStudent, teacherOrAdmin } from '@/lib/faceApi'
import { createAdminClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Change a student's name or roll number. Teachers can change students on their own courses.
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const v = await teacherOrAdmin()
  if (v instanceof NextResponse) return v
  const { id } = await ctx.params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Bad student id' }, { status: 400 })
  if (!(await canManageStudent(v, id))) return NextResponse.json({ error: 'This student is not on one of your courses.' }, { status: 403 })
  const { fullName, rollNo } = await request.json().catch(() => ({}))
  const name = typeof fullName === 'string' ? fullName.trim().slice(0, 80) : ''
  const roll = typeof rollNo === 'string' ? rollNo.trim().toUpperCase().slice(0, 30) : ''
  if (name.length < 2 || !/^[A-Z0-9-]{3,30}$/.test(roll)) return NextResponse.json({ error: 'Enter a name and a roll number such as 24MDB-CS612.' }, { status: 400 })
  const db = createAdminClient()
  const { data: p } = await db.from('profiles').select('role').eq('id', id).maybeSingle()
  if (!p || p.role !== 'student') return NextResponse.json({ error: 'Student not found.' }, { status: 404 })
  const { error } = await db.from('profiles').update({ full_name: name, roll_no: roll }).eq('id', id)
  if (error) return NextResponse.json({ error: error.code === '23505' ? 'Another student already has this roll number.' : error.message }, { status: error.code === '23505' ? 409 : 500 })
  return NextResponse.json({ ok: true })
}

// Delete a student with their attendance and face data. This cannot be undone. A teacher can only delete a
// student who is on that teacher's courses alone; a student shared with another teacher needs an administrator.
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const v = await teacherOrAdmin()
  if (v instanceof NextResponse) return v
  const { id } = await ctx.params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Bad student id' }, { status: 400 })
  if (!(await canManageStudent(v, id))) return NextResponse.json({ error: 'This student is not on one of your courses.' }, { status: 403 })
  const db = createAdminClient()
  const { data: p } = await db.from('profiles').select('role').eq('id', id).maybeSingle()
  if (!p || p.role !== 'student') return NextResponse.json({ error: 'Student not found.' }, { status: 404 })
  if (v.role !== 'admin') {
    const { data: all } = await db.from('enrollments').select('courses!inner(teacher_id)').eq('student_id', id)
    const shared = ((all ?? []) as unknown as { courses: { teacher_id: string | null } }[]).some((e) => e.courses.teacher_id !== v.id)
    if (shared) return NextResponse.json({ error: 'This student is also on another teacher’s course. Ask the administrator to delete them.' }, { status: 409 })
  }
  const { error } = await db.auth.admin.deleteUser(id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
