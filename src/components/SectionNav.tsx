'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/teacher', label: 'My classes' },
  { href: '/teacher/dashboard', label: 'Daily attendance' },
  { href: '/teacher/students', label: 'All students' },
  { href: '/teacher/settings', label: 'Settings' },
]

// Tabs shared by every teacher page; the current page is marked so people know where they are.
export default function SectionNav({ admin = false }: { admin?: boolean }) {
  const path = usePathname()
  const tabs = admin ? [{ href: '/admin', label: 'Administration' }, ...TABS] : TABS
  const current = (href: string) => (href === '/teacher' ? path === href || path.startsWith('/teacher/course') || path.startsWith('/teacher/session') || path.startsWith('/teacher/kiosk') : path === href || path.startsWith(href + '/'))
  return (
    <nav aria-label="Sections" className="tabs">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className="tab" aria-current={current(t.href) ? 'page' : undefined}>{t.label}</Link>
      ))}
    </nav>
  )
}
