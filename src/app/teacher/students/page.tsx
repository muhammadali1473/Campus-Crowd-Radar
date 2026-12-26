import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSettings } from '@/lib/settings'
import { getViewer, HOME } from '@/lib/roles'
import { tally, type Status } from '@/lib/stats'
import { Icon } from '@/components/Icon'

type SP = { q?: string }

async function Students({ searchParams }: { searchParams: Promise<SP> }): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/teacher/students')
  if (v.role === 'student') redirect(HOME.student)
  const { q } = await searchParams
  const supabase = await createClient()
  const { passMark } = await getSettings()
  await supabase.rpc('close_overdue_sessions')

  const [{ data: enr }, { data: att }, { data: faces }] = await Promise.all([
    supabase.from('enrollments').select('student_id,courses(code),profiles(full_name,roll_no,student_code)').limit(5000),
    supabase.from('attendance').select('student_id,status,class_sessions!inner(status)').eq('class_sessions.status', 'closed').limit(20000),
    supabase.rpc('my_face_ids'),
  ])
  const hasFace = new Set((faces ?? []) as unknown as string[])
  const marks = new Map<string, Status[]>()
  for (const a of (att ?? []) as unknown as { student_id: string; status: Status }[]) (marks.get(a.student_id) ?? marks.set(a.student_id, []).get(a.student_id)!).push(a.status)

  type P = { id: string; name: string; roll: string | null; code: string | null; courses: string[] }
  const people = new Map<string, P>()
  for (const e of (enr ?? []) as unknown as { student_id: string; courses: { code: string } | null; profiles: { full_name: string; roll_no: string | null; student_code: string | null } | null }[]) {
    if (!e.profiles) continue
    const p = people.get(e.student_id) ?? { id: e.student_id, name: e.profiles.full_name, roll: e.profiles.roll_no, code: e.profiles.student_code, courses: [] }
    if (e.courses?.code) p.courses.push(e.courses.code)
    people.set(e.student_id, p)
  }
  const needle = (q ?? '').trim().toLowerCase()
  const list = [...people.values()].filter((p) => !needle || [p.name, p.roll, p.code].some((x) => x?.toLowerCase().includes(needle))).sort((a, b) => a.name.localeCompare(b.name))
  const field = 'rounded-lg border border-rule bg-white px-3 py-2 text-sm focus:border-brass focus:outline-none'

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-6xl leading-none">All students</h1>
        <p className="mt-2 text-muted">{people.size} registered. Open a student to see their full attendance history.</p>
      </div>
      <form method="get" className="card flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-56 flex-1 text-sm font-medium">Search by name, roll number or code<input type="search" name="q" defaultValue={q ?? ''} placeholder="e.g. Hira or FA-00008" className={`${field} mt-1 block w-full`} /></label>
        <button className="btn-primary px-4 py-2 text-sm">Search</button>
        {q && <Link href="/teacher/students" className="text-sm font-semibold underline decoration-brass underline-offset-4">Clear</Link>}
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-rule text-left">
              <th scope="col" className="px-3 py-2.5">Student</th><th scope="col" className="px-3 py-2.5">Roll number</th><th scope="col" className="px-3 py-2.5">Code</th><th scope="col" className="px-3 py-2.5">Courses</th><th scope="col" className="px-3 py-2.5">Face</th><th scope="col" className="px-3 py-2.5">Attendance</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const t = tally(marks.get(p.id) ?? [])
              const low = t.pct !== null && t.pct < passMark
              return (
                <tr key={p.id} className="border-b border-rule last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-semibold"><Link href={`/teacher/student/${p.id}`} className="hover:text-brass hover:underline">{p.name}</Link></th>
                  <td className="px-3 py-2 text-muted">{p.roll ?? '-'}</td>
                  <td className="px-3 py-2 tabular-nums text-muted">{p.code ?? '-'}</td>
                  <td className="px-3 py-2">{[...p.courses].sort().join(', ')}</td>
                  <td className="px-3 py-2">{hasFace.has(p.id) ? <span className="flex items-center gap-1.5" style={{ color: '#0f8a63' }}><Icon name="check" size={15} />Registered</span> : <span className="text-muted">Not yet</span>}</td>
                  <td className="px-3 py-2 font-semibold tabular-nums" style={{ color: low ? '#b42a2a' : undefined }}>{t.pct === null ? '-' : `${t.pct}%`}<span className="ml-2 text-xs font-normal text-muted">{t.present + t.late} present, {t.absent} absent</span></td>
                </tr>
              )
            })}
            {list.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted">No student matches this search.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function StudentsPage(props: { searchParams: Promise<SP> }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <nav className="flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/teacher" className="underline decoration-brass underline-offset-4">My classes</Link>
        <Link href="/teacher/dashboard" className="underline decoration-brass underline-offset-4">Daily attendance</Link>
      </nav>
      <div className="mt-3">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Students searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  )
}
