import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { getViewer, HOME } from '@/lib/roles'
import AutoKiosk from '@/components/AutoKiosk'
import { getSettings } from '@/lib/settings'
import PageSkeleton from '@/components/PageSkeleton'
import { createClient } from '@/lib/supabase/server'

async function Guard(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/teacher/kiosk')
  if (v.role === 'student') redirect(HOME.student)
  const supabase = await createClient()
  const { count } = await supabase.from('courses').select('id', { count: 'exact', head: true })
  if (!count) {
    return (
      <div className="card max-w-xl space-y-3 p-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl leading-tight">Create a course first</h2>
        <p className="text-muted">The classroom screen works on a course. You have no courses yet, so create one on My classes, add its students, and then come back here to register their faces.</p>
        <Link href="/teacher" className="btn-primary">Go to My classes</Link>
      </div>
    )
  }
  const settings = await getSettings()
  return <AutoKiosk defaultBlink={settings.requireBlink} />
}

export default function KioskPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <Link href="/teacher" className="btn-link">Back to my classes</Link>
      <h1 className="mb-4 mt-3 font-[family-name:var(--font-display)] text-4xl leading-tight sm:text-5xl">Classroom screen</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Guard />
      </Suspense>
    </main>
  )
}
