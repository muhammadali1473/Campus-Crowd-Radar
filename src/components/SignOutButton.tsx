'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Icon } from '@/components/Icon'

export default function SignOutButton() {
  const router = useRouter()
  return (
    <button
      className="btn-secondary btn-sm"
      onClick={async () => {
        await createClient().auth.signOut()
        router.push('/')
        router.refresh()
      }}
    >
      <Icon name="arrow" size={14} className="rotate-180" />
      Sign out
    </button>
  )
}
