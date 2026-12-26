import Link from 'next/link'
import { connection } from 'next/server'
import { getViewer, HOME } from '@/lib/roles'
import SignOutButton from '@/components/SignOutButton'
import { Icon, Logo } from '@/components/Icon'

export default async function SiteHeader() {
  await connection()
  const v = await getViewer()
  const label = v?.role === 'student' ? 'My attendance' : v?.role === 'teacher' ? 'My classes' : 'Administration'
  return (
    <header className="sticky top-0 z-30 mb-4 border-b border-rule bg-paper/90 backdrop-blur">
    <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
      <Link href="/" className="flex items-center gap-2.5">
        <Logo size={34} />
        <span className="font-[family-name:var(--font-display)] text-2xl leading-none">Face Attendance</span>
      </Link>
      <nav className="flex items-center gap-2 text-sm sm:gap-3">
        {v ? (
          <>
            <Link href={HOME[v.role]} className="btn-secondary btn-sm">{label}</Link>
            <span className="hidden items-center gap-1.5 text-muted md:flex"><Icon name="user" size={15} />{v.name}</span>
            <SignOutButton />
          </>
        ) : (
          <Link href="/login" className="btn-primary btn-sm">Sign in</Link>
        )}
      </nav>
    </div>
    </header>
  )
}
