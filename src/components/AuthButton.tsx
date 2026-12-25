'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useI18n } from '@/lib/i18n'

export default function AuthButton({ email, isAdmin }: { email: string | null; isAdmin: boolean }) {
  const router = useRouter()
  const { t } = useI18n()
  if (!email) {
    return <Link href="/login" className="rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-[#24366a]">{t('signIn')}</Link>
  }
  return (
    <div className="flex items-center gap-4 text-sm">
      {isAdmin && <Link href="/admin" className="font-semibold underline">{t('admin')}</Link>}
      <span className="hidden text-muted sm:inline">{email}</span>
      <button
        className="rounded-md border border-ink px-3 py-1.5 font-semibold hover:bg-ink hover:text-white"
        onClick={async () => {
          await createClient().auth.signOut()
          router.refresh()
        }}
      >
        {t('signOut')}
      </button>
    </div>
  )
}
