import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import { getSettings } from '@/lib/settings'
import { MATCH_THRESHOLD, DUPLICATE_THRESHOLD, FRAMES_NEEDED } from '@/lib/match'
import SettingsForm from '@/components/SettingsForm'

async function Settings(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/teacher/settings')
  if (v.role === 'student') redirect(HOME.student)
  const supabase = await createClient()
  const settings = await getSettings()
  const [{ count: courses }, { count: classes }, { count: marks }, { data: faces }, { data: enr }] = await Promise.all([
    supabase.from('courses').select('id', { count: 'exact', head: true }),
    supabase.from('class_sessions').select('id', { count: 'exact', head: true }),
    supabase.from('attendance').select('id', { count: 'exact', head: true }),
    supabase.rpc('my_face_ids'),
    supabase.from('enrollments').select('student_id').limit(5000),
  ])
  const students = new Set((enr ?? []).map((e) => e.student_id)).size
  const fixed: [string, string][] = [
    ['Time zone', 'Asia/Karachi (Pakistan Standard Time)'],
    ['Classes open', '10 minutes before the timetable start, close at the timetable end'],
    ['Face match distance', `below ${MATCH_THRESHOLD} (smaller is stricter)`],
    ['Duplicate-face guard', `a new face closer than ${DUPLICATE_THRESHOLD} to a registered one is refused`],
    ['Frames before accepting', `${FRAMES_NEEDED} in a row`],
    ['Class ends early', 'A class nobody closes is closed after its end time and the rest are marked Absent'],
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-6xl leading-none">Settings</h1>
        <p className="mt-2 text-muted">How attendance is decided, and what the system holds.</p>
      </div>

      <section className="card p-5">
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-3xl">Attendance rules</h2>
        <SettingsForm initial={settings} canEdit={v.role === 'admin'} />
      </section>

      <section className="grid gap-3 sm:grid-cols-5">
        {([['Courses', courses ?? 0], ['Students', students], ['Faces registered', ((faces ?? []) as unknown[]).length], ['Classes held', classes ?? 0], ['Attendance records', marks ?? 0]] as [string, number][]).map(([l, n]) => (
          <div key={l} className="card p-4">
            <p className="text-sm text-muted">{l}</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-5xl leading-none tabular-nums">{n}</p>
          </div>
        ))}
      </section>

      <section className="card p-5">
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-3xl">Fixed in the system</h2>
        <dl className="divide-y divide-rule text-sm">
          {fixed.map(([k, val]) => (
            <div key={k} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2">
              <dt className="font-medium">{k}</dt>
              <dd className="text-muted sm:text-right">{val}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-3xl">About</h2>
        <dl className="divide-y divide-rule text-sm">
          {([
            ['Signed in as', `${v.name} (${v.role})`],
            ['Project', 'Face Attendance, UET Mardan, by Muhammad Ali (24MDB-CS612)'],
            ['Face data', 'Only numbers are stored, never photographs. An administrator can delete anyone’s face data.'],
            ['Student page', 'Not open yet in this version'],
          ] as [string, string][]).map(([k, val]) => (
            <div key={k} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2">
              <dt className="font-medium">{k}</dt>
              <dd className="text-muted sm:text-right">{val}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <nav className="flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/teacher" className="underline decoration-brass underline-offset-4">My classes</Link>
        <Link href="/teacher/dashboard" className="underline decoration-brass underline-offset-4">Daily attendance</Link>
        <Link href="/teacher/students" className="underline decoration-brass underline-offset-4">All students</Link>
      </nav>
      <div className="mt-3">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Settings />
        </Suspense>
      </div>
    </main>
  )
}
