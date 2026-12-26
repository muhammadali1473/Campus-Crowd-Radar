import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSettings } from '@/lib/settings'
import { getViewer, HOME } from '@/lib/roles'
import { clockSec, dayKey, longDate, STATUS_COLOR, tally, type Status } from '@/lib/stats'
import { Icon, STATUS_ICON } from '@/components/Icon'

type A = { status: Status; marked_at: string; method: string; class_sessions: { starts_at: string; status: string; courses: { id: string; code: string; name: string } } }

async function History({ params }: { params: Promise<{ id: string }> }): Promise<React.ReactNode> {
  await connection()
  const { id } = await params
  const v = await getViewer()
  if (!v) redirect(`/login?next=/teacher/student/${id}`)
  if (v.role === 'student') redirect(HOME.student)
  const supabase = await createClient()
  const { passMark } = await getSettings()
  await supabase.rpc('close_overdue_sessions')

  const { data: p } = await supabase.from('profiles').select('full_name,roll_no,student_code,created_at').eq('id', id).maybeSingle()
  if (!p) notFound()
  const [{ data: enr }, { data: att }, { data: faces }] = await Promise.all([
    supabase.from('enrollments').select('courses(id,code,name,kind,room,teacher:profiles!courses_teacher_id_fkey(full_name))').eq('student_id', id),
    supabase.from('attendance').select('status,marked_at,method,class_sessions!inner(starts_at,status,courses(id,code,name))').eq('student_id', id).limit(5000),
    supabase.rpc('my_face_info'),
  ])
  const rows = ((att ?? []) as unknown as A[]).filter((r) => r.class_sessions.status === 'closed').sort((a, b) => b.class_sessions.starts_at.localeCompare(a.class_sessions.starts_at))
  const courses = (enr ?? []).flatMap((e) => (e.courses ? [e.courses as unknown as { id: string; code: string; name: string; kind: string; room: string | null; teacher: { full_name: string } | null }] : []))
  const all = tally(rows.map((r) => r.status))
  const faceInfo = ((faces ?? []) as { student_id: string; consent_at: string; updated_at: string }[]).find((f) => f.student_id === id)
  const hasFace = !!faceInfo
  const scans = rows.filter((r) => r.method !== 'auto' && r.status !== 'absent').map((r) => r.marked_at).sort()
  const day = (iso: string) => longDate(dayKey(iso))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-6xl leading-none">{p.full_name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
            <span>Roll number: <span className="font-semibold text-ink">{p.roll_no ?? 'not set'}</span></span>
            <span>Code: <span className="font-semibold tabular-nums text-ink">{p.student_code ?? '-'}</span></span>
            <span>Face: <span className="font-semibold" style={{ color: hasFace ? '#0f8a63' : undefined }}>{hasFace ? 'registered' : 'not registered'}</span></span>
          </p>
        </div>
        <a href={`/api/export?student=${id}`} className="flex items-center gap-2 rounded-lg border border-rule bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink"><Icon name="download" size={15} />Download history (CSV)</a>
      </div>

      <section className="card p-5">
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-3xl">About this student</h2>
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-4"><dt className="text-muted">Full name</dt><dd className="font-medium">{p.full_name}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Roll number</dt><dd className="font-medium">{p.roll_no ?? 'not set'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Registration code</dt><dd className="font-medium tabular-nums">{p.student_code ?? '-'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Added to the system</dt><dd className="font-medium">{day(p.created_at)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Face registered</dt><dd className="font-medium">{faceInfo ? day(faceInfo.updated_at) : 'not yet'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Consent given</dt><dd className="font-medium">{faceInfo ? day(faceInfo.consent_at) : '-'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">First face scan</dt><dd className="font-medium">{scans.length ? `${day(scans[0])}, ${clockSec(scans[0])}` : '-'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Latest face scan</dt><dd className="font-medium">{scans.length ? `${day(scans[scans.length - 1])}, ${clockSec(scans[scans.length - 1])}` : '-'}</dd></div>
        </dl>
        <p className="mb-2 mt-4 text-sm font-semibold">Courses ({courses.length})</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {courses.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-rule px-3 py-2 text-sm">
              <span><span className="font-semibold">{c.name}</span><span className="block text-xs text-muted">{c.code} · {c.teacher?.full_name ?? 'no teacher'}{c.room ? ` · Room ${c.room}` : ''}</span></span>
              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold" style={c.kind === 'lab' ? { background: '#0b1b33', color: '#c4a068' } : { background: '#e9ecf1', color: '#0b1b33' }}>{c.kind === 'lab' ? 'Lab' : 'Theory'}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="card p-4"><p className="text-sm text-muted">Overall attendance</p><p className="mt-1 font-[family-name:var(--font-display)] text-5xl leading-none tabular-nums" style={{ color: all.pct !== null && all.pct < passMark ? '#b42a2a' : undefined }}>{all.pct === null ? '-' : `${all.pct}%`}</p></div>
        <div className="card p-4"><p className="text-sm text-muted">Present</p><p className="mt-1 font-[family-name:var(--font-display)] text-5xl leading-none tabular-nums" style={{ color: STATUS_COLOR.present }}>{all.present}</p></div>
        <div className="card p-4"><p className="text-sm text-muted">Late</p><p className="mt-1 font-[family-name:var(--font-display)] text-5xl leading-none tabular-nums" style={{ color: STATUS_COLOR.late }}>{all.late}</p></div>
        <div className="card p-4"><p className="text-sm text-muted">Absent</p><p className="mt-1 font-[family-name:var(--font-display)] text-5xl leading-none tabular-nums" style={{ color: STATUS_COLOR.absent }}>{all.absent}</p></div>
      </div>

      <section>
        <h2 className="mb-2 font-[family-name:var(--font-display)] text-3xl">By course</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {courses.map((c) => {
            const t = tally(rows.filter((r) => r.class_sessions.courses.id === c.id).map((r) => r.status))
            const low = t.pct !== null && t.pct < passMark
            return (
              <div key={c.id} className="card p-3">
                <p className="text-sm font-semibold leading-tight">{c.name}</p>
                <p className="mt-1 font-[family-name:var(--font-display)] text-3xl leading-none tabular-nums" style={{ color: low ? '#b42a2a' : undefined }}>{t.pct === null ? '-' : `${t.pct}%`}</p>
                <p className="mt-1 text-xs text-muted">{t.present + t.late} present, {t.absent} absent</p>
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-[family-name:var(--font-display)] text-3xl">Every class, by date</h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead>
              <tr className="border-b border-rule text-left"><th scope="col" className="px-3 py-2.5">Date</th><th scope="col" className="px-3 py-2.5">Course</th><th scope="col" className="px-3 py-2.5">Status</th><th scope="col" className="px-3 py-2.5">Face scan time</th><th scope="col" className="px-3 py-2.5">How</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-rule last:border-0">
                  <td className="px-3 py-2"><Link href={`/teacher/dashboard?date=${dayKey(r.class_sessions.starts_at)}`} className="hover:text-brass hover:underline">{longDate(dayKey(r.class_sessions.starts_at))}</Link></td>
                  <td className="px-3 py-2">{r.class_sessions.courses.name}</td>
                  <td className="px-3 py-2"><span className="flex items-center gap-1.5 font-medium capitalize" style={{ color: STATUS_COLOR[r.status] }}><Icon name={STATUS_ICON[r.status]} size={15} />{r.status}</span></td>
                  <td className="px-3 py-2 tabular-nums">{r.method !== 'auto' && r.status !== 'absent' ? clockSec(r.marked_at) : '-'}</td>
                  <td className="px-3 py-2 text-muted">{r.method === 'auto' ? 'not scanned' : r.method === 'manual' ? 'by teacher' : 'face scan'}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted">No finished classes yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default function StudentHistoryPage(props: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <nav className="flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/teacher/students" className="underline decoration-brass underline-offset-4">All students</Link>
        <Link href="/teacher/dashboard" className="underline decoration-brass underline-offset-4">Daily attendance</Link>
      </nav>
      <div className="mt-3">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <History params={props.params} />
        </Suspense>
      </div>
    </main>
  )
}
