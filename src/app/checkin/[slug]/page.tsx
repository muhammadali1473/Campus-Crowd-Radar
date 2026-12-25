import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

// Target of the QR code printed at each spot: scan -> signed in -> checked in -> back to the map.
async function Scan({ params }: { params: Promise<{ slug: string }> }): Promise<never> {
  const { slug } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/checkin/${slug}`)}`)
  const { data: spot } = await supabase.from('spots').select('id').eq('slug', slug).maybeSingle()
  if (!spot) redirect('/')
  await supabase.from('checkins').update({ left_at: new Date().toISOString() }).eq('user_id', user.id).is('left_at', null)
  await supabase.from('checkins').insert({ spot_id: spot.id, user_id: user.id })
  redirect('/')
}

export default function CheckinPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Checking you in…</p>}>
      <Scan params={params} />
    </Suspense>
  )
}
