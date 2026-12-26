import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { getViewer, HOME } from '@/lib/roles'
import FaceEnroll from '@/components/FaceEnroll'
import { STUDENT_PORTAL } from '@/lib/features'
import PageSkeleton from '@/components/PageSkeleton'

async function Guard(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (!v) redirect('/login?next=/student/enrol')
  if (v.role !== 'student' || !STUDENT_PORTAL) redirect(HOME[v.role])
  return <FaceEnroll />
}

export default function EnrolPage() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-16">
      <Link href="/student" className="text-sm font-semibold underline">Back to my attendance</Link>
      <h1 className="mt-3 font-[family-name:var(--font-display)] text-5xl font-bold leading-none">Enrol your face</h1>
      <p className="mb-5 mt-2 text-muted">Takes about 5 seconds. Sit in good light and take off sunglasses or a mask.</p>
      <Suspense fallback={<PageSkeleton />}>
        <Guard />
      </Suspense>
    </main>
  )
}
