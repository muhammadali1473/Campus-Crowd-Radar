import Link from 'next/link'
import { connection } from 'next/server'
import { getViewer, HOME } from '@/lib/roles'
import SignOutButton from '@/components/SignOutButton'

export default async function SiteHeader() {
  await connection()
  const v = await getViewer()
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4">
      <Link href="/" className="font-[family-name:var(--font-display)] text-2xl font-bold leading-none">Face Attendance</Link>
      <nav className="flex items-center gap-3 text-sm">
        {v ? (
          <>
            <Link href={HOME[v.role]} className="font-semibold underline">{v.role === 'student' ? 'My attendance' : v.role === 'teacher' ? 'My classes' : 'Admin'}</Link>
            <span className="hidden text-muted sm:inline">{v.name}</span>
            <SignOutButton />
          </>
        ) : (
          <Link href="/login" className="rounded-md bg-ink px-4 py-2 font-semibold text-white hover:bg-[#24366a]">Sign in</Link>
        )}
      </nav>
    </header>
  )
}
