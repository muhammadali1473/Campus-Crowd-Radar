import { NextResponse } from 'next/server'
import { requireRole, type Viewer } from '@/lib/roles'
import { createAdminClient } from '@/lib/supabase/server'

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
