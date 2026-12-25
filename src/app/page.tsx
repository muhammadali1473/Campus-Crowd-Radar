import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { getViewer, HOME } from '@/lib/roles'
import { Icon, type IconName } from '@/components/Icon'

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'scan', title: 'Enrol once', text: 'A three-second scan on the student’s own device. Only a numeric template is stored, never the photograph.' },
  { icon: 'camera', title: 'Recognised on arrival', text: 'The teacher opens the class. Each student steps up to the camera and is marked present, or late after fifteen minutes.' },
  { icon: 'chart', title: 'Absence recorded automatically', text: 'When the class closes, anyone not scanned is marked absent. Reports, percentages and warnings follow.' },
]

const ROSTER = [
  ['Ahmad Khan', 'Present', '9:01', '#0f8a63', 'check'],
  ['Hira Naz', 'Present', '9:02', '#0f8a63', 'check'],
  ['Usman Ali', 'Late', '9:19', '#c98a0b', 'clock'],
  ['Bilal Hussain', 'Absent', '', '#b42a2a', 'x'],
] as const

async function Landing(): Promise<React.ReactNode> {
  await connection()
  const v = await getViewer()
  if (v) redirect(HOME[v.role])
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <section className="relative overflow-hidden rounded-[22px] bg-midnight text-[#f5f6f8]">
        <div className="grid items-center gap-10 p-8 md:grid-cols-[1.1fr_1fr] md:p-14">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-6xl leading-[0.98] md:text-7xl">Present, the moment you arrive.</h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-[#b8c2d3]">Face-recognition attendance for UET Mardan classrooms. Quiet, accurate and automatic.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="inline-flex items-center gap-2 rounded-[10px] bg-[#c4a068] px-5 py-3 font-semibold text-midnight hover:bg-[#d2b27d]">
                Sign in <Icon name="arrow" size={16} />
              </Link>
              <Link href="/login?mode=signup" className="inline-flex items-center rounded-[10px] border border-white/25 px-5 py-3 font-semibold hover:border-white/60">Create student account</Link>
            </div>
          </div>

          <div aria-hidden="true" className="mx-auto w-full max-w-sm">
            <div className="relative mx-auto h-[250px] w-[250px]">
              <svg viewBox="0 0 250 250" className="absolute inset-0" fill="none" stroke="#c4a068" strokeWidth="2.5" strokeLinecap="round">
                <path d="M10 70V30a20 20 0 0 1 20-20h40M180 10h40a20 20 0 0 1 20 20v40M240 180v40a20 20 0 0 1-20 20h-40M70 240H30a20 20 0 0 1-20-20v-40" />
              </svg>
              <svg viewBox="0 0 250 250" className="absolute inset-0 opacity-90" fill="none" stroke="#f5f6f8" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round">
                <ellipse cx="125" cy="118" rx="52" ry="66" strokeOpacity=".5" />
                <g stroke="#c4a068" strokeWidth="5" strokeOpacity=".95">
                  <path d="M101 100h.01M117 97h.01M133 97h.01M149 100h.01M125 112h.01M125 128h.01M114 135h.01M136 135h.01M105 152h.01M115 160h.01M125 163h.01M135 160h.01M145 152h.01M82 108h.01M168 108h.01M92 160h.01M158 160h.01" />
                </g>
                <path d="M101 100l16-3 16 0 16 3M125 112v16M114 135h22M105 152l10 8 10 3 10-3 10-8" strokeOpacity=".3" strokeWidth="1" />
              </svg>
              <div className="scan-line absolute left-[22px] right-[22px] top-[18px] h-px bg-[#c4a068] shadow-[0_0_14px_2px_rgba(196,160,104,.7)]" />
            </div>
            <ul className="mt-6 divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.04] text-sm">
              {ROSTER.map(([name, status, time, color, icon]) => (
                <li key={name} className="flex items-center justify-between px-4 py-2.5">
                  <span className="font-medium">{name}</span>
                  <span className="flex items-center gap-1.5 font-medium" style={{ color }}>
                    <Icon name={icon} size={15} />
                    {status} {time}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-label="How it works" className="mt-6 grid gap-4 md:grid-cols-3">
        {STEPS.map((s) => (
          <div key={s.title} className="card p-6">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-midnight text-[#c4a068]"><Icon name={s.icon} size={20} /></span>
            <h2 className="mt-4 font-[family-name:var(--font-display)] text-3xl leading-tight">{s.title}</h2>
            <p className="mt-2 leading-relaxed text-muted">{s.text}</p>
          </div>
        ))}
      </section>

      <section className="card mt-4 flex flex-wrap items-center gap-4 p-5">
        <Icon name="shield" size={26} className="text-brass" />
        <p className="min-w-0 flex-1 text-sm leading-relaxed text-muted">
          <span className="font-semibold text-ink">Your privacy comes first.</span> Recognition runs in the browser. The photograph is never saved or uploaded, enrolment needs your consent, and you can delete your data at any time.
        </p>
      </section>

      <footer className="mt-10 text-center text-xs text-muted">UET Mardan · Web Design · Muhammad Ali, 24MDB-CS612</footer>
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
