'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function StartClassButton({ courseId }: { courseId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      <button
        disabled={busy}
        className="rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-[#24366a] disabled:opacity-50"
        onClick={async () => {
          setBusy(true)
          setError(null)
          const { data, error: err } = await createClient().from('class_sessions').insert({ course_id: courseId }).select('id').single()
          if (err || !data) {
            setError(err?.message ?? 'Could not start the class')
            setBusy(false)
            return
          }
          router.push(`/teacher/session/${data.id}`)
        }}
      >
        {busy ? 'Starting…' : 'Start class'}
      </button>
      {error && <p role="alert" className="w-full text-sm text-[#c8301f]">{error}</p>}
    </>
  )
}
