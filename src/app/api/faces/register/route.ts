import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { canManageStudent, teacherOrAdmin, validDescriptors } from '@/lib/faceApi'
import { findDuplicate, type GalleryEntry } from '@/lib/match'

// A teacher registers a student's face at the classroom camera. The student must be on one of the teacher's courses.
export async function POST(request: Request) {
  const v = await teacherOrAdmin()
  if (v instanceof NextResponse) return v
  const { studentId, descriptors, consent } = await request.json().catch(() => ({}))
  if (typeof studentId !== 'string' || !validDescriptors(descriptors)) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (consent !== true) return NextResponse.json({ error: 'The student must agree first.' }, { status: 400 })
  if (!(await canManageStudent(v, studentId))) return NextResponse.json({ error: 'This student is not in one of your courses.' }, { status: 403 })

  const db = createAdminClient()
  // is this face already registered to somebody else in the same courses?
  const { data: mine } = await db.from('enrollments').select('course_id').eq('student_id', studentId)
  const courseIds = (mine ?? []).map((e) => e.course_id)
  const { data: others } = await db.from('enrollments').select('student_id, profiles(full_name, face_templates(descriptors))').in('course_id', courseIds).neq('student_id', studentId)
  type Face = { descriptors: number[][] }
  type Row = { student_id: string; profiles: { full_name: string; face_templates: Face | Face[] | null } | null }
  const seen = new Set<string>()
  const gallery: GalleryEntry[] = ((others ?? []) as unknown as Row[]).flatMap((r) => {
    const ft = r.profiles?.face_templates
    const d = Array.isArray(ft) ? ft[0]?.descriptors : ft?.descriptors
    if (!d || seen.has(r.student_id)) return []
    seen.add(r.student_id)
    return [{ id: r.student_id, name: r.profiles?.full_name ?? 'another student', descriptors: d }]
  })
  const dup = findDuplicate(descriptors, gallery, studentId)
  if (dup) return NextResponse.json({ error: `This face is already registered to ${dup.name}.` }, { status: 409 })

  const now = new Date().toISOString()
  const { error } = await db.from('face_templates').upsert({ student_id: studentId, descriptors, consent_at: now, updated_at: now })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
