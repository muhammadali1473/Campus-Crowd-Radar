import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import { clock, shortDate } from '@/lib/stats'
import StartClassButton from '@/components/StartClassButton'
import { Icon } from '@/components/Icon'

async function Classes(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/teacher')
  if (v.role === 'student') redirect(HOME.student)
  const supabase = await createClient()
  await supabase.rpc('close_overdue_sessions')

  let q = supabase.from('courses').select('id,code,name,enrollments(count)').order('code')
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
        </div>
      </div>
      {(courses ?? []).length === 0 && <p className="text-muted">No courses assigned to you yet. Ask the department admin.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {(courses ?? []).map((c) => {
          const o = openByCourse.get(c.id)
          const students = (c.enrollments as unknown as { count: number }[])?.[0]?.count ?? 0
          return (
            <section key={c.id} className="card p-4">
              <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight">{c.name}</h2>
              <p className="text-sm text-muted"><Icon name="users" size={14} className="mr-1 inline" />{c.code} · {students} students</p>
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
