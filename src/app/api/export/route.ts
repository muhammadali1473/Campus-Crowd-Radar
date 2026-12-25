import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/roles'
import { clockSec, dayKey, dayRange, isDayKey } from '@/lib/stats'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`

// Attendance as CSV. Filters (all optional): ?date=YYYY-MM-DD (one day), ?course=<id>, ?student=<id>.
// Row-level security limits it to the signed-in teacher's own courses.
export async function GET(request: Request) {
  if (!(await requireRole('teacher'))) return NextResponse.json({ error: 'Teachers only' }, { status: 403 })
  const q = new URL(request.url).searchParams
  const course = q.get('course')
  const student = q.get('student')
  const date = q.get('date')
  if (date && !isDayKey(date)) return NextResponse.json({ error: 'Bad date' }, { status: 400 })
  if ((course && !UUID.test(course)) || (student && !UUID.test(student))) return NextResponse.json({ error: 'Bad course or student id' }, { status: 400 })

  const supabase = await createClient()
  let query = supabase
    .from('attendance')
    .select('status,marked_at,method,profiles(full_name,roll_no,student_code),class_sessions!inner(starts_at,course_id,courses(code,name))')
    .order('marked_at', { ascending: true })
    .limit(20000)
  if (course) query = query.eq('class_sessions.course_id', course)
  if (student) query = query.eq('student_id', student)
  if (date) {
    const { from, to } = dayRange(date)
    query = query.gte('class_sessions.starts_at', from).lt('class_sessions.starts_at', to)
  }
  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  type Row = { status: string; marked_at: string; method: string; profiles: { full_name: string; roll_no: string | null; student_code: string | null }; class_sessions: { starts_at: string; courses: { code: string; name: string } } }
  const rows = ((data ?? []) as unknown as Row[]).sort((a, b) => a.class_sessions.starts_at.localeCompare(b.class_sessions.starts_at) || a.profiles.full_name.localeCompare(b.profiles.full_name))
  const lines = [['Student Name', 'Roll Number', 'Registration Code', 'Course', 'Date', 'Attendance Status', 'Face Scanning Time', 'How Marked'].map(cell).join(',')]
  for (const r of rows) {
    const scanned = r.method !== 'auto' && r.status !== 'absent'
    lines.push(
      [
        r.profiles.full_name,
        r.profiles.roll_no,
        r.profiles.student_code,
        r.class_sessions.courses.name,
        dayKey(r.class_sessions.starts_at),
        r.status === 'absent' ? 'Absent' : r.status === 'late' ? 'Present (late)' : 'Present',
        scanned ? clockSec(r.marked_at) : '',
        r.method === 'auto' ? 'automatic (not scanned)' : r.method === 'manual' ? 'by teacher' : 'face scan',
      ]
        .map(cell)
        .join(','),
    )
  }
  const name = [date ?? 'all-dates', student ? 'student' : course ? 'course' : 'all-courses'].join('-')
  return new NextResponse(lines.join('\n'), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="attendance-${name}.csv"` },
  })
}
