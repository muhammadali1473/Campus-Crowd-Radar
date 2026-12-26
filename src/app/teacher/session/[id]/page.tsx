import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getViewer, HOME } from '@/lib/roles'
import Kiosk from '@/components/Kiosk'
import type { Status } from '@/lib/stats'
import PageSkeleton from '@/components/PageSkeleton'

async function Session({ params }: { params: Promise<{ id: string }> }): Promise<React.ReactNode> {
  await connection()
  const { id } = await params
  const v = await getViewer()
  if (!v) redirect(`/login?next=/teacher/session/${id}`)
  if (v.role === 'student') redirect(HOME.student)
  const supabase = await createClient()
  const { data: session } = await supabase.from('class_sessions').select('id,course_id,starts_at,status,courses(name)').eq('id', id).maybeSingle()
  if (!session) notFound()
  const [{ data: roster }, { data: att }] = await Promise.all([
    supabase.from('enrollments').select('profiles(id,full_name,roll_no)').eq('course_id', session.course_id),
    supabase.from('attendance').select('student_id,status,marked_at,method').eq('session_id', id),
  ])
  const students = (roster ?? [])
    .flatMap((r) => (r.profiles ? [r.profiles as unknown as { id: string; full_name: string; roll_no: string | null }] : []))
    .map((p) => ({ id: p.id, name: p.full_name, roll: p.roll_no }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const initial = Object.fromEntries((att ?? []).map((r) => [r.student_id, { status: r.status as Status, marked_at: r.marked_at, method: r.method }]))
  const course = session.courses as unknown as { name: string }

  return (
    <Kiosk sessionId={id} courseId={session.course_id} courseName={course.name} startsAt={session.starts_at} closed={session.status === 'closed'} students={students} initial={initial} />
  )
}

export default function SessionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <Link href="/teacher" className="text-sm font-semibold underline">Back to my classes</Link>
      <div className="mt-3">
        <Suspense fallback={<PageSkeleton />}>
          <Session params={props.params} />
        </Suspense>
      </div>
    </main>
  )
}
