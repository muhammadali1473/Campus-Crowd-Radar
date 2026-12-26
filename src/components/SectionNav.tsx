'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/teacher', label: 'My classes' },
  { href: '/teacher/dashboard', label: 'Daily attendance' },
  { href: '/teacher/students', label: 'All students' },
  { href: '/teacher/settings', label: 'Settings' },
]

// Tabs shared by every teacher page; the current page is marked so people know where they are.
function Tabs({ admin, path }: { admin: boolean; path: string | null }) {
  const tabs = admin ? [{ href: '/admin', label: 'Administration' }, ...TABS] : TABS
  const here = path ?? ''
  const current = (href: string) => (path === null ? false : (href === '/teacher' ? here === href || here.startsWith('/teacher/course') || here.startsWith('/teacher/session') || here.startsWith('/teacher/kiosk') : here === href || here.startsWith(href + '/')))
  return (
    <nav aria-label="Sections" className="tabs">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className="tab" aria-current={current(t.href) ? 'page' : undefined}>{t.label}</Link>
      ))}
    </nav>
  )
}

function Current({ admin }: { admin: boolean }) {
  return <Tabs admin={admin} path={usePathname()} />
}

export default function SectionNav({ admin = false }: { admin?: boolean }) {
  // the current page is only known at request time, so the tabs show without a highlight until it arrives
  return (
    <Suspense fallback={<Tabs admin={admin} path={null} />}>
      <Current admin={admin} />
    </Suspense>
  )
}
