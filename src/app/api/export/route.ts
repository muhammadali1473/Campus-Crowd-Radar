import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole } from '@/lib/roles'

const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`

// CSV of one course: a row per student per class. Row-level security limits it to the teacher's own courses.
export async function GET(request: Request) {
  if (!(await requireRole('teacher'))) return NextResponse.json({ error: 'Teachers only' }, { status: 403 })
  const course = new URL(request.url).searchParams.get('course')
  if (!course) return NextResponse.json({ error: 'Missing course' }, { status: 400 })
  const supabase = await createClient()
  const { data: c } = await supabase.from('courses').select('code,name').eq('id', course).maybeSingle()
  if (!c) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { data } = await supabase
    .from('attendance')
    .select('status,marked_at,method,profiles(full_name,roll_no,student_code),class_sessions!inner(starts_at,course_id)')
    .eq('class_sessions.course_id', course)
    .order('marked_at', { ascending: true })
  type Row = { status: string; marked_at: string; method: string; profiles: { full_name: string; roll_no: string | null; student_code: string | null }; class_sessions: { starts_at: string } }
  const lines = [['Course', 'Class date', 'Student', 'Roll no', 'Student code', 'Status', 'Marked at', 'How'].map(cell).join(',')]
  for (const r of (data ?? []) as unknown as Row[]) {
    lines.push([c.code, r.class_sessions.starts_at.slice(0, 10), r.profiles.full_name, r.profiles.roll_no, r.profiles.student_code, r.status, r.marked_at, r.method].map(cell).join(','))
  }
  return new NextResponse(lines.join('\n'), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${c.code}-attendance.csv"` },
  })
}
