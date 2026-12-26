import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import { MIN_PERCENT, STATUS_COLOR, shortDate, tally, type Status } from '@/lib/stats'
import DeleteFaceButton from '@/components/DeleteFaceButton'
import { STUDENT_PORTAL } from '@/lib/features'
import { Icon } from '@/components/Icon'
import { STATUS_ICON } from '@/components/Icon'
import PageSkeleton from '@/components/PageSkeleton'
import { closeOverdue } from '@/lib/sessions'

type Row = { status: Status; marked_at: string; class_sessions: { course_id: string; starts_at: string; status: string } }

async function Dashboard(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/student')
  if (v.role !== 'student') redirect(HOME[v.role])
  if (!STUDENT_PORTAL) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-16">
        <h1 className="font-[family-name:var(--font-display)] text-4xl leading-tight sm:text-5xl">Coming soon</h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted">Attendance is taken by your teacher&apos;s camera. A page where you can check your own attendance is on its way.</p>
        <p className="card inline-block px-4 py-3 text-sm">Your attendance ID: <span className="font-semibold tabular-nums">{v.code ?? '-'}</span></p>
      </div>
    )
  }
  const supabase = await createClient()
  await closeOverdue(supabase)

  const [{ data: face }, { data: enr }, { data: att }] = await Promise.all([
    supabase.from('face_templates').select('student_id').eq('student_id', v.id).maybeSingle(),
    supabase.from('enrollments').select('courses(id,code,name)').eq('student_id', v.id),
    supabase.from('attendance').select('status,marked_at,class_sessions!inner(course_id,starts_at,status)').eq('student_id', v.id).order('marked_at', { ascending: false }),
  ])
  const rows = ((att ?? []) as unknown as Row[]).filter((r) => r.class_sessions.status === 'closed')
  const courses = (enr ?? []).flatMap((e) => (e.courses ? [e.courses as unknown as { id: string; code: string; name: string }] : []))

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-16">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-4xl leading-tight sm:text-5xl">Hello, {v.name.split(' ')[0]}</h1>
        <p className="mt-2 text-muted">Your attendance across all courses.</p>
      </div>

      <section className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <p className="text-sm text-muted">Your attendance ID</p>
          <p className="font-[family-name:var(--font-display)] text-4xl leading-none tabular-nums">{v.code ?? '-'}</p>
        </div>
        <dl className="text-sm">
          <div className="flex gap-2"><dt className="text-muted">Name</dt><dd className="font-semibold">{v.name}</dd></div>
          <div className="flex gap-2"><dt className="text-muted">Roll no</dt><dd className="font-semibold">{v.roll ?? 'not set'}</dd></div>
        </dl>
        <p className="max-w-xs text-xs text-muted">Shown on the classroom screen when the camera recognises you. If the camera cannot, tell the teacher this code.</p>
      </section>

      <section className={`rounded-lg border bg-white p-4 ${face ? 'border-rule' : 'border-[#c98a0b]'}`}>
        {face ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-medium"><span style={{ color: '#0f8a63' }}>Face enrolled.</span> The camera can recognise you in class.</p>
            <div className="flex gap-3 text-sm">
              <Link href="/student/enrol" className="font-semibold underline">Scan again</Link>
              <DeleteFaceButton />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-medium">You have not enrolled your face yet. The class camera cannot mark you present until you do.</p>
            <Link href="/student/enrol" className="btn-primary"><Icon name="scan" size={16} />Enrol my face</Link>
          </div>
        )}
      </section>

      {courses.length === 0 && <p className="text-muted">You are not enrolled in any course yet. Ask the department admin to add you.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {courses.map((c) => {
          const mine = rows.filter((r) => r.class_sessions.course_id === c.id)
          const t = tally(mine.map((r) => r.status))
          const low = t.pct !== null && t.pct < MIN_PERCENT
          return (
            <section key={c.id} className="card p-4">
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight">{c.name}</h2>
              <p className="text-sm text-muted">{c.code}</p>
              <p className="mt-3 font-[family-name:var(--font-display)] text-4xl leading-tight sm:text-5xl tabular-nums" style={{ color: low ? '#b42a2a' : undefined }}>{t.pct === null ? '–' : `${t.pct}%`}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule" role="progressbar" aria-label={`${c.name} attendance`} aria-valuenow={t.pct ?? 0} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full" style={{ width: `${t.pct ?? 0}%`, background: low ? '#b42a2a' : '#0f8a63' }} />
              </div>
              <p className="mt-2 text-sm text-muted">Present {t.present} · Late {t.late} · Absent {t.absent}</p>
              {low && <p className="mt-1 text-sm font-semibold text-[#b42a2a]">Below {MIN_PERCENT}%. You risk not being allowed in the exam.</p>}
              <ul className="mt-3 divide-y divide-rule border-t border-rule text-sm">
                {mine.slice(0, 5).map((r, i) => (
                  <li key={i} className="flex justify-between py-1.5">
                    <span>{shortDate(r.class_sessions.starts_at)}</span>
                    <span className="flex items-center gap-1.5 font-medium capitalize" style={{ color: STATUS_COLOR[r.status] }}><Icon name={STATUS_ICON[r.status]} size={14} />{r.status}</span>
                  </li>
                ))}
                {mine.length === 0 && <li className="py-1.5 text-muted">No classes yet.</li>}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default function StudentPage() {
  return (
    <main className="flex-1">
      <Suspense fallback={<div className="mx-auto w-full max-w-6xl px-4"><PageSkeleton /></div>}>
        <Dashboard />
      </Suspense>
    </main>
  )
}
