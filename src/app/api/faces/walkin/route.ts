import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { allFaces, canManageCourse, createStudent, teacherOrAdmin, validDescriptors } from '@/lib/faceApi'
import { findDuplicate } from '@/lib/match'

// A new face at the classroom camera: save the person with their name, give them a unique code, enrol them in
// all of that teacher's courses and store their face, all in one step. Next time the camera recognises them by themselves.
export async function POST(request: Request) {
  const v = await teacherOrAdmin()
  if (v instanceof NextResponse) return v
  const { fullName, rollNo, courseId, descriptors, consent } = await request.json().catch(() => ({}))
  const name = typeof fullName === 'string' ? fullName.trim().replace(/\s+/g, ' ').slice(0, 80) : ''
  const roll = typeof rollNo === 'string' && rollNo.trim() ? rollNo.trim().toUpperCase().slice(0, 30) : null
  if (name.length < 2 || typeof courseId !== 'string' || !validDescriptors(descriptors)) return NextResponse.json({ error: 'Please type your full name.' }, { status: 400 })
  if (roll && !/^[A-Z0-9-]{3,30}$/.test(roll)) return NextResponse.json({ error: 'The roll number should look like 24MDB-CS612.' }, { status: 400 })
  if (consent !== true) return NextResponse.json({ error: 'Please agree to the face registration first.' }, { status: 400 })
  if (!(await canManageCourse(v, courseId))) return NextResponse.json({ error: 'You do not teach this course.' }, { status: 403 })

  // already registered? then this is somebody we know, not a new person
  const dup = findDuplicate(descriptors, await allFaces())
  if (dup) return NextResponse.json({ error: `This face is already registered as ${dup.name}. Ask the admin to add them to this course.` }, { status: 409 })

  const s = await createStudent(name, roll, courseId, true)
  if ('error' in s) return NextResponse.json({ error: s.error }, { status: s.status })
  const now = new Date().toISOString()
  const { error } = await createAdminClient().from('face_templates').upsert({ student_id: s.id, descriptors, consent_at: now, updated_at: now })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, student: s })
}
