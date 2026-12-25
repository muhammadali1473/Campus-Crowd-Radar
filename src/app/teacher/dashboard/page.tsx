import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import { clockSec, isDayKey, longDate, shiftDay, STATUS_COLOR, todayKey, type Status } from '@/lib/stats'
import { dayRange } from '@/lib/stats'
import { Icon } from '@/components/Icon'

type SP = { date?: string; course?: string; q?: string; status?: string }
type Shown = Status | 'waiting'
type Row = { key: string; studentId: string; name: string; roll: string | null; code: string | null; course: string; status: Shown; time: string | null; method: string }

const LABEL: Record<Shown, string> = { present: 'Present', late: 'Late', absent: 'Absent', waiting: 'Waiting' }
const COLOR: Record<Shown, string> = { ...STATUS_COLOR, waiting: '#5e6b7e' }
const ICON = { present: 'check', late: 'clock', absent: 'x', waiting: 'clock' } as const

async function Day({ searchParams }: { searchParams: Promise<SP> }): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/teacher/dashboard')
  if (v.role === 'student') redirect(HOME.student)
  const sp = await searchParams
  const date = isDayKey(sp.date) ? sp.date : todayKey()
  const { from, to } = dayRange(date)
  const supabase = await createClient()
  await supabase.rpc('close_overdue_sessions')

  const { data: courses } = await supabase.from('courses').select('id,code,name').order('name')
  const courseId = (courses ?? []).some((c) => c.id === sp.course) ? sp.course! : ''

  let aq = supabase
    .from('attendance')
    .select('status,marked_at,method,student_id,profiles(full_name,roll_no,student_code),class_sessions!inner(id,starts_at,course_id,courses(code,name))')
    .gte('class_sessions.starts_at', from)
    .lt('class_sessions.starts_at', to)
    .limit(5000)
  let sq = supabase.from('class_sessions').select('id,course_id,status,courses(code,name)').gte('starts_at', from).lt('starts_at', to)
  if (courseId) {
    aq = aq.eq('class_sessions.course_id', courseId)
    sq = sq.eq('course_id', courseId)
  }
  const [{ data: att }, { data: sessions }] = await Promise.all([aq, sq])

  type A = { status: Status; marked_at: string; method: string; student_id: string; profiles: { full_name: string; roll_no: string | null; student_code: string | null }; class_sessions: { id: string; courses: { code: string; name: string } } }
  const rows: Row[] = ((att ?? []) as unknown as A[]).map((a) => ({
    key: `${a.class_sessions.id}:${a.student_id}`,
    studentId: a.student_id,
    name: a.profiles.full_name,
    roll: a.profiles.roll_no,
    code: a.profiles.student_code,
    course: a.class_sessions.courses.code,
    status: a.status,
    time: a.method !== 'auto' && a.status !== 'absent' ? a.marked_at : null,
    method: a.method,
  }))

  // classes still open: enrolled students who have not scanned yet are "waiting", not absent
  const open = (sessions ?? []).filter((s) => s.status === 'open')
  if (open.length) {
    const { data: roster } = await supabase.from('enrollments').select('course_id,student_id,profiles(full_name,roll_no,student_code)').in('course_id', open.map((s) => s.course_id))
    const have = new Set(rows.map((r) => r.key))
    for (const e of (roster ?? []) as unknown as { course_id: string; student_id: string; profiles: { full_name: string; roll_no: string | null; student_code: string | null } }[]) {
      const s = open.find((x) => x.course_id === e.course_id)!
      const key = `${s.id}:${e.student_id}`
      if (have.has(key)) continue
      rows.push({ key, studentId: e.student_id, name: e.profiles.full_name, roll: e.profiles.roll_no, code: e.profiles.student_code, course: (s.courses as unknown as { code: string }).code, status: 'waiting', time: null, method: 'none' })
    }
  }

  const totals = { present: 0, late: 0, absent: 0, waiting: 0 }
  for (const r of rows) totals[r.status]++
  const needle = (sp.q ?? '').trim().toLowerCase()
  const wanted = (['present', 'late', 'absent', 'waiting'] as string[]).includes(sp.status ?? '') ? (sp.status as Shown) : ''
  const shown = rows
    .filter((r) => (!needle || [r.name, r.roll, r.code].some((x) => x?.toLowerCase().includes(needle))) && (!wanted || r.status === wanted))
    .sort((a, b) => a.course.localeCompare(b.course) || a.name.localeCompare(b.name))
  const base = (d: string) => `?date=${d}${courseId ? `&course=${courseId}` : ''}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ''}`
  const csv = `/api/export?date=${date}${courseId ? `&course=${courseId}` : ''}`
  const field = 'rounded-lg border border-rule bg-white px-3 py-2 text-sm focus:border-brass focus:outline-none'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-6xl leading-none">Daily attendance</h1>
          <p className="mt-2 text-lg">{longDate(date)}{date === todayKey() && <span className="ml-2 rounded-full bg-midnight px-2.5 py-0.5 align-middle text-xs font-semibold text-white">Today</span>}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={base(shiftDay(date, -1))} className="rounded-lg border border-rule bg-white px-3 py-2 text-sm font-semibold hover:border-ink" aria-label="Previous day">Previous day</Link>
          <Link href={base(shiftDay(date, 1))} className="rounded-lg border border-rule bg-white px-3 py-2 text-sm font-semibold hover:border-ink" aria-label="Next day">Next day</Link>
        </div>
      </div>

      <form method="get" className="card flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm font-medium">Date<input type="date" name="date" defaultValue={date} className={`${field} mt-1 block`} /></label>
        <label className="text-sm font-medium">Course
          <select name="course" defaultValue={courseId} className={`${field} mt-1 block`}>
            <option value="">All my courses</option>
            {(courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Show
          <select name="status" defaultValue={wanted} className={`${field} mt-1 block`}>
            <option value="">Everyone</option><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="waiting">Waiting</option>
          </select>
        </label>
        <label className="min-w-48 flex-1 text-sm font-medium">Search name, roll number or code<input type="search" name="q" defaultValue={sp.q ?? ''} placeholder="e.g. Ahmad or 24MDB-CS601" className={`${field} mt-1 block w-full`} /></label>
        <button className="btn-primary px-4 py-2 text-sm">Show</button>
        <a href={csv} className="flex items-center gap-2 rounded-lg border border-rule bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink"><Icon name="download" size={15} />Download this day (CSV)</a>
      </form>

      <div className="grid gap-3 sm:grid-cols-4">
        {(['present', 'late', 'absent', 'waiting'] as Shown[]).map((k) => (
          <div key={k} className="card p-4">
            <p className="flex items-center gap-2 text-sm text-muted"><span style={{ color: COLOR[k] }}><Icon name={ICON[k]} size={15} /></span>{LABEL[k]}</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-5xl leading-none tabular-nums" style={{ color: COLOR[k] }}>{totals[k]}</p>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted">{rows.length} attendance records on this day{sessions?.length ? ` from ${sessions.length} ${sessions.length === 1 ? 'class' : 'classes'}` : ''}. Waiting means the class is still open and the student has not scanned yet.</p>

      {rows.length === 0 ? (
        <p className="card p-6 text-muted">No classes were held on this day{courseId ? ' for this course' : ''}.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead>
              <tr className="border-b border-rule text-left">
                <th scope="col" className="px-3 py-2.5">Student</th><th scope="col" className="px-3 py-2.5">Roll number</th><th scope="col" className="px-3 py-2.5">Code</th><th scope="col" className="px-3 py-2.5">Course</th><th scope="col" className="px-3 py-2.5">Status</th><th scope="col" className="px-3 py-2.5">Face scan time</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className="border-b border-rule last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-semibold"><Link href={`/teacher/student/${r.studentId}`} className="hover:text-brass hover:underline">{r.name}</Link></th>
                  <td className="px-3 py-2 text-muted">{r.roll ?? '-'}</td>
                  <td className="px-3 py-2 tabular-nums text-muted">{r.code ?? '-'}</td>
                  <td className="px-3 py-2">{r.course}</td>
                  <td className="px-3 py-2"><span className="flex items-center gap-1.5 font-medium" style={{ color: COLOR[r.status] }}><Icon name={ICON[r.status]} size={15} />{LABEL[r.status]}</span></td>
                  <td className="px-3 py-2 tabular-nums">{r.time ? clockSec(r.time) : '-'}{r.method === 'manual' && r.time ? <span className="ml-1 text-xs text-muted">(by teacher)</span> : null}</td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted">Nobody matches this search.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default function DashboardPage(props: { searchParams: Promise<SP> }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <nav className="flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/teacher" className="underline decoration-brass underline-offset-4">My classes</Link>
        <Link href="/teacher/students" className="underline decoration-brass underline-offset-4">All students</Link>
      </nav>
      <div className="mt-3">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Day searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  )
}
