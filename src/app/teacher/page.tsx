import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import { clock, shortDate, slotsText } from '@/lib/stats'
import { KIND_LABEL } from '@/lib/settings'
import StartClassButton from '@/components/StartClassButton'
import { Icon } from '@/components/Icon'

async function Classes(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/teacher')
  if (v.role === 'student') redirect(HOME.student)
  const supabase = await createClient()
  await supabase.rpc('close_overdue_sessions')

  let q = supabase.from('courses').select('id,code,name,kind,room,teacher:profiles!courses_teacher_id_fkey(full_name),course_slots(weekday,start_time,minutes),enrollments(count)').order('name')
  if (v.role === 'teacher') q = q.eq('teacher_id', v.id)
  const [{ data: courses }, { data: open }] = await Promise.all([q, supabase.from('class_sessions').select('id,course_id,starts_at').eq('status', 'open')])
  const openByCourse = new Map((open ?? []).map((s) => [s.course_id, s]))

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-16">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-6xl leading-none">My classes</h1>
        <p className="mt-2 text-muted">Open a class and each student is marked present as they face the camera.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/teacher/kiosk" className="btn-primary px-4 py-2.5 text-sm"><Icon name="camera" size={16} />Open the classroom screen</Link>
          <Link href="/teacher/dashboard" className="flex items-center gap-2 rounded-lg border border-rule bg-white px-4 py-2.5 text-sm font-semibold hover:border-ink"><Icon name="chart" size={16} />Daily attendance</Link>
          <Link href="/teacher/students" className="flex items-center gap-2 rounded-lg border border-rule bg-white px-4 py-2.5 text-sm font-semibold hover:border-ink"><Icon name="users" size={16} />All students</Link>
          <Link href="/teacher/settings" className="flex items-center gap-2 rounded-lg border border-rule bg-white px-4 py-2.5 text-sm font-semibold hover:border-ink"><Icon name="shield" size={16} />Settings</Link>
        </div>
      </div>
      {(courses ?? []).length === 0 && <p className="text-muted">No courses assigned to you yet. Ask the department admin.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {(courses ?? []).map((c) => {
          const o = openByCourse.get(c.id)
          const students = (c.enrollments as unknown as { count: number }[])?.[0]?.count ?? 0
          return (
            <section key={c.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight">{c.name}</h2>
                <span className="mt-1 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold" style={c.kind === 'lab' ? { background: '#0b1b33', color: '#c4a068' } : { background: '#e9ecf1', color: '#0b1b33' }}>{KIND_LABEL[c.kind] ?? c.kind}</span>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted">Code</dt><dd>{c.code}</dd>
                <dt className="text-muted">Students</dt><dd>{students}</dd>
                <dt className="text-muted">Teacher</dt><dd>{(c.teacher as unknown as { full_name: string } | null)?.full_name ?? 'Not assigned'}</dd>
                <dt className="text-muted">Room</dt><dd>{c.room ?? 'Not set'}</dd>
                <dt className="text-muted">Timetable</dt><dd>{slotsText(c.course_slots as unknown as { weekday: number; start_time: string; minutes: number }[]) || 'Not set'}</dd>
              </dl>
              {o && <p className="mt-3 text-sm font-medium" style={{ color: '#0f8a63' }}>Class open since {clock(o.starts_at)} on {shortDate(o.starts_at)}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {o ? (
                  <Link href={`/teacher/session/${o.id}`} className="btn-primary px-4 py-2 text-sm "><Icon name="play" size={14} />Resume class</Link>
                ) : (
                  <StartClassButton courseId={c.id} />
                )}
                <Link href={`/teacher/course/${c.id}`} className="flex items-center gap-1.5 text-sm font-semibold hover:text-brass"><Icon name="chart" size={15} />Attendance report</Link>
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default function TeacherPage() {
  return (
    <main className="flex-1">
      <Suspense fallback={<p className="mx-auto max-w-6xl px-4 text-muted">Loading…</p>}>
        <Classes />
      </Suspense>
    </main>
  )
}
