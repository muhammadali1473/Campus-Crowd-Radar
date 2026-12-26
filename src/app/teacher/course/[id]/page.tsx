import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSettings } from '@/lib/settings'
import { getViewer, HOME } from '@/lib/roles'
import { Icon } from '@/components/Icon'
import { shortDate, STATUS_COLOR, tally, type Status } from '@/lib/stats'

const MARK: Record<Status, string> = { present: 'P', late: 'L', absent: 'A' }

async function Report({ params }: { params: Promise<{ id: string }> }): Promise<React.ReactNode> {
  await connection()
  const { id } = await params
  const v = await getViewer()
  if (!v) redirect(`/login?next=/teacher/course/${id}`)
  if (v.role === 'student') redirect(HOME.student)
  const supabase = await createClient()
  const { passMark } = await getSettings()
  await supabase.rpc('close_overdue_sessions')

  const { data: course } = await supabase.from('courses').select('id,code,name,kind,room,teacher:profiles!courses_teacher_id_fkey(full_name)').eq('id', id).maybeSingle()
  if (!course) notFound()
  const [{ data: roster }, { data: sessions }] = await Promise.all([
    supabase.from('enrollments').select('profiles(id,full_name,roll_no,student_code)').eq('course_id', id),
    supabase.from('class_sessions').select('id,starts_at').eq('course_id', id).eq('status', 'closed').order('starts_at', { ascending: true }),
  ])
  const sessionIds = (sessions ?? []).map((s) => s.id)
  const { data: att } = sessionIds.length ? await supabase.from('attendance').select('session_id,student_id,status').in('session_id', sessionIds) : { data: [] }
  const cell = new Map((att ?? []).map((a) => [`${a.session_id}:${a.student_id}`, a.status as Status]))
  const students = (roster ?? [])
    .flatMap((r) => (r.profiles ? [r.profiles as unknown as { id: string; full_name: string; roll_no: string | null; student_code: string | null }] : []))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
  const list = sessions ?? []
  const rows = students.map((s) => {
    const marks = list.map((x) => cell.get(`${x.id}:${s.id}`))
    return { s, marks, t: tally(marks.filter((m): m is Status => !!m)) }
  })
  const low = rows.filter((r) => r.t.pct !== null && r.t.pct < passMark)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-6xl leading-none">{course.name}</h1>
          <p className="mt-1 text-muted">{course.kind === 'lab' ? 'Lab' : 'Theory'} · {course.code}{course.room ? ` · Room ${course.room}` : ''} · {(course.teacher as unknown as { full_name: string } | null)?.full_name ?? 'no teacher'} · {list.length} classes held · {students.length} students</p>
        </div>
        <a href={`/api/export?course=${course.id}`} className="flex items-center gap-2 rounded-lg border border-rule bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink"><Icon name="download" size={15} />Download CSV</a>
      </div>

      {low.length > 0 && (
        <p role="alert" className="rounded-lg border border-[#b42a2a] bg-white p-3 text-sm font-medium text-[#b42a2a]">
          Below {passMark}%: {low.map((r) => `${r.s.full_name} (${r.t.pct}%)`).join(', ')}
        </p>
      )}

      <div className="overflow-x-auto card">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-rule text-left">
              <th scope="col" className="sticky left-0 bg-white px-3 py-2">Student</th>
              <th scope="col" className="px-3 py-2">%</th>
              {list.map((x) => <th key={x.id} scope="col" className="px-2 py-2 text-center font-medium text-muted">{shortDate(x.starts_at)}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ s, marks, t }) => (
              <tr key={s.id} className="border-b border-rule last:border-0">
                <th scope="row" className="sticky left-0 whitespace-nowrap bg-white px-3 py-2 text-left font-semibold">
                  <Link href={`/teacher/student/${s.id}`} className="hover:text-brass hover:underline">{s.full_name}</Link>
                  <span className="block text-xs font-normal text-muted">{[s.roll_no, s.student_code].filter(Boolean).join(' · ')}</span>
                </th>
                <td className="px-3 py-2 font-bold tabular-nums" style={{ color: t.pct !== null && t.pct < passMark ? '#b42a2a' : undefined }}>{t.pct === null ? '–' : `${t.pct}%`}</td>
                {marks.map((m, i) => (
                  <td key={i} className="px-2 py-2 text-center font-bold" style={{ color: m ? STATUS_COLOR[m] : undefined }} title={m}>{m ? MARK[m] : '·'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">P present · L late (counts as attended) · A absent</p>
    </div>
  )
}

export default function CoursePage(props: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <Link href="/teacher" className="text-sm font-semibold underline">Back to my classes</Link>
      <div className="mt-3">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Report params={props.params} />
        </Suspense>
      </div>
    </main>
  )
}
