import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { getViewer, HOME } from '@/lib/roles'
import AutoKiosk from '@/components/AutoKiosk'
import { getSettings } from '@/lib/settings'

async function Guard(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/teacher/kiosk')
  if (v.role === 'student') redirect(HOME.student)
  const settings = await getSettings()
  return <AutoKiosk defaultBlink={settings.requireBlink} />
}

export default function KioskPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <Link href="/teacher" className="text-sm font-semibold underline decoration-brass underline-offset-4">Back to my classes</Link>
      <h1 className="mb-4 mt-3 font-[family-name:var(--font-display)] text-6xl leading-none">Classroom screen</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Guard />
      </Suspense>
    </main>
  )
}
