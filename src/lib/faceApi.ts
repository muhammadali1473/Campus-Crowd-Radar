import { randomBytes, randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { requireRole, type Viewer } from '@/lib/roles'
import { createAdminClient } from '@/lib/supabase/server'
import type { GalleryEntry } from '@/lib/match'

// Shared checks for the routes that register faces and students on someone else's behalf.
export async function teacherOrAdmin(): Promise<Viewer | NextResponse> {
  const v = await requireRole('teacher')
  return v ?? NextResponse.json({ error: 'Teachers only' }, { status: 403 })
}

// May this person manage this student? Admins always; teachers only for students in a course they teach.
export async function canManageStudent(v: Viewer, studentId: string): Promise<boolean> {
  if (v.role === 'admin') return true
  const { data } = await createAdminClient().from('enrollments').select('course_id, courses!inner(teacher_id)').eq('student_id', studentId).eq('courses.teacher_id', v.id).limit(1)
  return (data ?? []).length > 0
}

export async function canManageCourse(v: Viewer, courseId: string): Promise<boolean> {
  if (v.role === 'admin') return true
  const { data } = await createAdminClient().from('courses').select('id').eq('id', courseId).eq('teacher_id', v.id).maybeSingle()
  return !!data
}

export function validDescriptors(x: unknown): x is number[][] {
  return Array.isArray(x) && x.length >= 1 && x.length <= 5 && x.every((d) => Array.isArray(d) && d.length === 128 && d.every((n) => typeof n === 'number' && Number.isFinite(n)))
}

// Every registered face on campus. One face must belong to one person, whatever course they are on.
export async function allFaces(exceptId?: string): Promise<GalleryEntry[]> {
  const { data } = await createAdminClient().from('face_templates').select('student_id, descriptors, profiles(full_name, student_code)')
  type Row = { student_id: string; descriptors: number[][]; profiles: { full_name: string; student_code: string | null } | null }
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.student_id !== exceptId)
    .map((r) => ({ id: r.student_id, name: `${r.profiles?.full_name ?? 'another student'}${r.profiles?.student_code ? ` (${r.profiles.student_code})` : ''}`, descriptors: r.descriptors }))
}

// Creates a student account that only exists to hold attendance (nobody knows its password) and puts them on a course.
export async function createStudent(name: string, roll: string | null, courseId: string, allOfTeachersCourses = false): Promise<{ id: string; name: string; roll: string | null; code: string | null } | { error: string; status: number }> {
  const db = createAdminClient()
  if (roll) {
    const { data: taken } = await db.from('profiles').select('id').eq('roll_no', roll).maybeSingle()
    if (taken) return { error: 'A student with this roll number already exists. Choose them from the list.', status: 409 }
  }
  const { data, error } = await db.auth.admin.createUser({
    email: `${roll ? roll.toLowerCase() : `walkin-${randomUUID().slice(0, 12)}`}@students.attendance.local`,
    password: randomBytes(24).toString('base64url'),
    email_confirm: true,
    user_metadata: { full_name: name },
  })
  if (error || !data.user) return { error: error?.message ?? 'Could not create the student', status: 500 }
  await db.from('profiles').update({ roll_no: roll, full_name: name }).eq('id', data.user.id)
  // by default one course; for a new face at the camera, every course that course's teacher teaches
  let courseIds = [courseId]
  if (allOfTeachersCourses) {
    const { data: c } = await db.from('courses').select('teacher_id').eq('id', courseId).maybeSingle()
    if (c?.teacher_id) {
      const { data: mine } = await db.from('courses').select('id').eq('teacher_id', c.teacher_id)
      courseIds = [...new Set([courseId, ...(mine ?? []).map((x) => x.id)])]
    }
  }
  await db.from('enrollments').upsert(courseIds.map((id) => ({ course_id: id, student_id: data.user.id })), { onConflict: 'course_id,student_id', ignoreDuplicates: true })
  const { data: p } = await db.from('profiles').select('student_code').eq('id', data.user.id).maybeSingle()
  return { id: data.user.id, name, roll, code: p?.student_code ?? null }
}
