import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { allFaces, canManageStudent, teacherOrAdmin, validDescriptors } from '@/lib/faceApi'
import { findDuplicate } from '@/lib/match'

// A teacher registers a student's face at the classroom camera. The student must be on one of the teacher's courses.
export async function POST(request: Request) {
  const v = await teacherOrAdmin()
  if (v instanceof NextResponse) return v
  const { studentId, descriptors, consent } = await request.json().catch(() => ({}))
  if (typeof studentId !== 'string' || !validDescriptors(descriptors)) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (consent !== true) return NextResponse.json({ error: 'The student must agree first.' }, { status: 400 })
  if (!(await canManageStudent(v, studentId))) return NextResponse.json({ error: 'This student is not in one of your courses.' }, { status: 403 })

  const db = createAdminClient()
  // one face, one person: refuse a face that is already registered to somebody else on campus
  const dup = findDuplicate(descriptors, await allFaces(studentId), studentId)
  if (dup) return NextResponse.json({ error: `This face is already registered to ${dup.name}.` }, { status: 409 })

  const now = new Date().toISOString()
  const { error } = await db.from('face_templates').upsert({ student_id: studentId, descriptors, consent_at: now, updated_at: now })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
