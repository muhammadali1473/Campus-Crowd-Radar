'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

// Lets a student remove their own face data at any time.
export default function DeleteFaceButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      disabled={busy}
      className="font-semibold text-[#c8301f] underline disabled:opacity-50"
      onClick={async () => {
        if (!window.confirm('Delete your face data? The camera will no longer recognise you until you enrol again.')) return
        setBusy(true)
        const supabase = createClient()
        const { data } = await supabase.auth.getUser()
        if (data.user) await supabase.from('face_templates').delete().eq('student_id', data.user.id)
        router.refresh()
        setBusy(false)
      }}
    >
      Delete my face data
    </button>
  )
}
