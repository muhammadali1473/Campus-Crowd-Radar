import { Suspense } from 'react'
import { connection } from 'next/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import { Icon, type IconName } from '@/components/Icon'
import AdminPanel, { type AdminCourse, type AdminUser } from '@/components/AdminPanel'

async function Dashboard(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/admin')
  if (v.role !== 'admin') redirect(HOME[v.role])
  const supabase = await createClient()
  await supabase.rpc('close_overdue_sessions')
  const [{ data: courses }, { data: users }, { data: faces }, { count: sessions }, { count: marks }] = await Promise.all([
    supabase.from('courses').select('id,code,name,kind,room,teacher_id,enrollments(student_id),course_slots(id,weekday,start_time,minutes)').order('code'),
    supabase.from('profiles').select('id,full_name,roll_no,role,student_code').order('full_name'),
    supabase.rpc('enrolled_faces'),
    supabase.from('class_sessions').select('id', { count: 'exact', head: true }),
    supabase.from('attendance').select('id', { count: 'exact', head: true }),
  ])
  const faceSet = new Set((faces ?? []) as unknown as string[])
  const people: AdminUser[] = (users ?? []).map((u) => ({ id: u.id, name: u.full_name ?? '', roll: u.roll_no, code: u.student_code, role: u.role as AdminUser['role'], face: faceSet.has(u.id) }))
  const list: AdminCourse[] = (courses ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    kind: c.kind,
    room: c.room,
    teacherId: c.teacher_id,
    students: (c.enrollments as unknown as { student_id: string }[]).map((e) => e.student_id),
    slots: (c.course_slots as unknown as { id: string; weekday: number; start_time: string; minutes: number }[]).map((s) => ({ id: s.id, weekday: s.weekday, start: s.start_time.slice(0, 5), minutes: s.minutes })),
  }))
  const studentCount = people.filter((p) => p.role === 'student').length

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-16">
      <div className="grid gap-3 sm:grid-cols-4">
        {([['Students', studentCount, 'users'], ['Faces enrolled', people.filter((p) => p.role === 'student' && p.face).length, 'scan'], ['Classes held', sessions ?? 0, 'book'], ['Attendance records', marks ?? 0, 'check']] as [string, number, IconName][]).map(([l, n, ic]) => (
          <div key={l} className="card p-4">
            <p className="flex items-center gap-2 text-sm text-muted"><Icon name={ic} size={15} className="text-brass" />{l}</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-5xl leading-none tabular-nums">{n}</p>
          </div>
        ))}
      </div>
      <AdminPanel courses={list} users={people} />
    </div>
  )
}

export default function AdminPage() {
  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-6xl px-4 pb-4">
        <h1 className="font-[family-name:var(--font-display)] text-6xl leading-none">Administration</h1>
        <p className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
          <Link href="/teacher" className="underline decoration-brass underline-offset-4">Classes and classroom screen</Link>
          <Link href="/teacher/dashboard" className="underline decoration-brass underline-offset-4">Daily attendance</Link>
          <Link href="/teacher/settings" className="underline decoration-brass underline-offset-4">Settings</Link>
        </p>
      </div>
      <Suspense fallback={<p className="mx-auto max-w-6xl px-4 text-muted">Loading…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  )
}
