import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { getViewer, HOME } from '@/lib/roles'

const STEPS = [
  ['Enrol once', 'A student signs up and the camera scans their face one time. Only numbers are saved, never the photo.'],
  ['Look at the camera', 'The teacher opens the class. Each student steps in front of the camera and is marked present in a second.'],
  ['Absent is automatic', 'When the class closes, everyone who was not scanned is marked absent. No roll call, no paper.'],
]

async function Landing(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (v) redirect(HOME[v.role])
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <section className="grid items-center gap-8 py-8 md:grid-cols-2 md:py-16">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-6xl font-bold leading-[0.95] md:text-7xl">Look at the camera. You are present.</h1>
          <p className="mt-5 max-w-md text-lg text-muted">Attendance for UET Mardan classes. No roll call, no sign-in sheet, no proxy marking.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/login" className="rounded-md bg-ink px-5 py-3 font-semibold text-white hover:bg-[#24366a]">Sign in</Link>
            <Link href="/login?mode=signup" className="rounded-md border border-ink px-5 py-3 font-semibold hover:bg-ink hover:text-white">Create student account</Link>
          </div>
        </div>
        <div className="rounded-md border border-rule bg-white p-5" aria-hidden="true">
          <p className="text-sm text-muted">Web Design · 9:00 am · live</p>
          <ul className="mt-3 divide-y divide-rule">
            {[['Ahmad Khan', 'Present 9:01', '#1f8a70'], ['Hira Naz', 'Present 9:02', '#1f8a70'], ['Usman Ali', 'Late 9:19', '#d99a00'], ['Bilal Hussain', 'Absent', '#c8301f']].map(([n, s, c]) => (
              <li key={n} className="flex items-center justify-between py-2.5">
                <span className="font-semibold">{n}</span>
                <span className="font-medium" style={{ color: c }}>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section aria-label="How it works" className="grid gap-4 md:grid-cols-3">
        {STEPS.map(([title, text], i) => (
          <div key={title} className="rounded-md border border-rule bg-white p-5">
            <p className="font-[family-name:var(--font-display)] text-5xl font-bold leading-none text-muted">{i + 1}</p>
            <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold">{title}</h2>
            <p className="mt-1 text-muted">{text}</p>
          </div>
        ))}
      </section>
      <p className="mt-8 max-w-2xl text-sm text-muted">Privacy: your face is turned into a list of numbers on your own device. The photo is never saved or uploaded. You can delete your face data at any time.</p>
    </main>
  )
}

export default function Home() {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Landing />
    </Suspense>
  )
}
