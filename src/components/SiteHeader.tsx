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
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5">
      <Link href="/" className="flex items-center gap-2.5">
        <Logo size={34} />
        <span className="font-[family-name:var(--font-display)] text-2xl leading-none">Face Attendance</span>
      </Link>
      <nav className="flex items-center gap-4 text-sm">
        {v ? (
          <>
            <Link href={HOME[v.role]} className="font-semibold hover:text-brass">{label}</Link>
            <span className="hidden items-center gap-1.5 text-muted sm:flex"><Icon name="user" size={15} />{v.name}</span>
            <SignOutButton />
          </>
        ) : (
          <Link href="/login" className="btn-primary px-4 py-2 text-sm">Sign in</Link>
        )}
      </nav>
    </header>
  )
}
