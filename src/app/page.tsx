import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { getViewer, HOME } from '@/lib/roles'
import { Icon, type IconName } from '@/components/Icon'

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'scan', title: 'Introduce once', text: 'A new face types their name at the classroom camera and receives a unique code. Only a numeric template is stored, never the photograph.' },
  { icon: 'camera', title: 'Recognised on arrival', text: 'Classes open by themselves from the timetable. Each person steps up to the camera and is marked present, or late after the time the department sets.' },
  { icon: 'chart', title: 'Absence recorded automatically', text: 'When the class closes, anyone not scanned is marked absent. Reports, percentages and warnings follow for the teacher.' },
]

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'camera', title: 'Real-time recognition', text: 'Faces are matched in the browser as people walk up, so a student is marked in about a second.' },
  { icon: 'scan', title: 'Easy registration', text: 'Five quick angles at the classroom camera. No forms to fill in for the student and no photo is kept.' },
  { icon: 'lock', title: 'Blink check', text: 'A short blink proves a real person is there, so a photo held up to the camera does not count.' },
  { icon: 'users', title: 'One face, one person', text: 'A face that is already registered cannot be registered again under another name.' },
  { icon: 'chart', title: 'Reports and warnings', text: 'Attendance by day, course and student, with a warning when someone drops below the pass mark.' },
  { icon: 'download', title: 'Export to CSV', text: 'Download a day, a course or a single student as a spreadsheet in one click.' },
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
      <section className="relative overflow-hidden rounded-[22px] bg-midnight text-[#f3faf8]">
        <div className="grid items-center gap-10 p-8 md:grid-cols-[1.1fr_1fr] md:p-14">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-5xl leading-[1.02] md:text-6xl">Present, the moment you arrive.</h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-[#b7d4cf]">Face-recognition attendance for UET Mardan classrooms. Quiet, accurate and automatic.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="btn-accent btn-lg">
                Sign in <Icon name="arrow" size={16} />
              </Link>
              <Link href="/login?mode=signup" className="btn-lg inline-flex items-center justify-center gap-2 rounded-full border border-[#5ee0b4]/50 px-6 font-semibold text-[#f3faf8] transition-colors hover:bg-white/10">
                Create teacher account
              </Link>
            </div>
          </div>

          <div aria-hidden="true" className="mx-auto w-full max-w-sm">
            <div className="relative mx-auto h-[250px] w-[250px]">
              <svg viewBox="0 0 250 250" className="absolute inset-0" fill="none" stroke="#5ee0b4" strokeWidth="2.5" strokeLinecap="round">
                <path d="M10 70V30a20 20 0 0 1 20-20h40M180 10h40a20 20 0 0 1 20 20v40M240 180v40a20 20 0 0 1-20 20h-40M70 240H30a20 20 0 0 1-20-20v-40" />
              </svg>
              <svg viewBox="0 0 250 250" className="absolute inset-0 opacity-90" fill="none" stroke="#f3faf8" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round">
                <ellipse cx="125" cy="118" rx="52" ry="66" strokeOpacity=".5" />
                <g stroke="#5ee0b4" strokeWidth="5" strokeOpacity=".95">
                  <path d="M101 100h.01M117 97h.01M133 97h.01M149 100h.01M125 112h.01M125 128h.01M114 135h.01M136 135h.01M105 152h.01M115 160h.01M125 163h.01M135 160h.01M145 152h.01M82 108h.01M168 108h.01M92 160h.01M158 160h.01" />
                </g>
                <path d="M101 100l16-3 16 0 16 3M125 112v16M114 135h22M105 152l10 8 10 3 10-3 10-8" strokeOpacity=".3" strokeWidth="1" />
              </svg>
              <div className="scan-line absolute left-[22px] right-[22px] top-[18px] h-px bg-[#5ee0b4] shadow-[0_0_14px_2px_rgba(196,160,104,.7)]" />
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
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-midnight text-[#5ee0b4]"><Icon name={s.icon} size={20} /></span>
            <h2 className="mt-4 font-[family-name:var(--font-display)] text-2xl leading-tight">{s.title}</h2>
            <p className="mt-2 leading-relaxed text-muted">{s.text}</p>
          </div>
        ))}
      </section>

      <section aria-label="Features" className="mt-10">
        <h2 className="font-[family-name:var(--font-display)] text-3xl leading-tight">What it does</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="card flex gap-4 p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e2eeeb] text-midnight"><Icon name={f.icon} size={20} /></span>
              <div>
                <h3 className="font-semibold leading-tight">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card mt-6 flex flex-wrap items-center gap-4 p-5">
        <Icon name="shield" size={26} className="text-brass" />
        <p className="min-w-0 flex-1 text-sm leading-relaxed text-muted">
          <span className="font-semibold text-ink">Your privacy comes first.</span> Recognition runs in the browser. The photograph is never saved or uploaded, registration needs consent, and the administrator can delete anyone&apos;s face data at any time.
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
