import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import AdminPanel, { type AdminCourse, type AdminUser } from '@/components/AdminPanel'

async function Dashboard(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/admin')
  if (v.role !== 'admin') redirect(HOME[v.role])
  const supabase = await createClient()
  await supabase.rpc('close_overdue_sessions')
  const [{ data: courses }, { data: users }, { data: faces }, { count: sessions }, { count: marks }] = await Promise.all([
    supabase.from('courses').select('id,code,name,teacher_id,enrollments(student_id)').order('code'),
    supabase.from('profiles').select('id,full_name,roll_no,role').order('full_name'),
    supabase.rpc('enrolled_faces'),
    supabase.from('class_sessions').select('id', { count: 'exact', head: true }),
    supabase.from('attendance').select('id', { count: 'exact', head: true }),
  ])
  const faceSet = new Set((faces ?? []) as unknown as string[])
  const people: AdminUser[] = (users ?? []).map((u) => ({ id: u.id, name: u.full_name ?? '', roll: u.roll_no, role: u.role as AdminUser['role'], face: faceSet.has(u.id) }))
  const list: AdminCourse[] = (courses ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    teacherId: c.teacher_id,
    students: (c.enrollments as unknown as { student_id: string }[]).map((e) => e.student_id),
  }))
  const studentCount = people.filter((p) => p.role === 'student').length

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-16">
      <div className="grid gap-3 sm:grid-cols-4">
        {[['Students', studentCount], ['Faces enrolled', people.filter((p) => p.role === 'student' && p.face).length], ['Classes held', sessions ?? 0], ['Attendance records', marks ?? 0]].map(([l, n]) => (
          <div key={l} className="rounded-md border border-rule bg-white p-4">
            <p className="text-sm text-muted">{l}</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-5xl font-bold leading-none tabular-nums">{n}</p>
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
        <h1 className="font-[family-name:var(--font-display)] text-5xl font-bold leading-none">Department admin</h1>
      </div>
      <Suspense fallback={<p className="mx-auto max-w-6xl px-4 text-muted">Loading…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  )
}
