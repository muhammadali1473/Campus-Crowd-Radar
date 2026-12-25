import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import { clock, shortDate } from '@/lib/stats'
import StartClassButton from '@/components/StartClassButton'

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
        <h1 className="font-[family-name:var(--font-display)] text-5xl font-bold leading-none">My classes</h1>
        <p className="mt-2 text-muted">Open a class, then students look at the camera to be marked present.</p>
      </div>
      {(courses ?? []).length === 0 && <p className="text-muted">No courses assigned to you yet. Ask the department admin.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {(courses ?? []).map((c) => {
          const o = openByCourse.get(c.id)
          const students = (c.enrollments as unknown as { count: number }[])?.[0]?.count ?? 0
          return (
            <section key={c.id} className="rounded-md border border-rule bg-white p-4">
              <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight">{c.name}</h2>
              <p className="text-sm text-muted">{c.code} · {students} students</p>
              {o && <p className="mt-3 text-sm font-medium" style={{ color: '#1f8a70' }}>Class open since {clock(o.starts_at)} on {shortDate(o.starts_at)}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {o ? (
                  <Link href={`/teacher/session/${o.id}`} className="rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-[#24366a]">Resume class</Link>
                ) : (
                  <StartClassButton courseId={c.id} />
                )}
                <Link href={`/teacher/course/${c.id}`} className="text-sm font-semibold underline">Attendance report</Link>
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
