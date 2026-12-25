import { Suspense } from 'react'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import CrowdRadar from '@/components/CrowdRadar'
import AuthButton from '@/components/AuthButton'
import { Header, LangToggle, LoadingText } from '@/lib/i18n'
import { bestTimes, dowInCampus, loadProfile } from '@/lib/predict'
import type { Spot } from '@/lib/crowd'

async function Live() {
  await connection() // request-time data: opt out of prerendering before any clock/cookie reads
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [{ data: spots }, { data: occ }, { data: reportNet }, profile] = await Promise.all([
    supabase.from('spots').select('*').eq('active', true).order('name'),
    supabase.from('spot_occupancy').select('spot_id,current_count'),
    supabase.from('spot_report_net').select('spot_id,net'),
    loadProfile(supabase),
  ])
  const dow = dowInCampus(new Date())
  const todayProfile: Record<string, number[]> = {}
  for (const r of profile) if (r.dow === dow) (todayProfile[r.spot_id] ??= Array(24).fill(0))[r.hour] = r.avg_count

  let activeSpotId: string | null = null
  let favs: string[] = []
  if (user) {
    const [{ data: active }, { data: f }] = await Promise.all([
      supabase.from('checkins').select('spot_id').eq('user_id', user.id).is('left_at', null).gt('expires_at', new Date().toISOString()).maybeSingle(),
      supabase.from('favourites').select('spot_id').eq('user_id', user.id),
    ])
    activeSpotId = active?.spot_id ?? null
    favs = (f ?? []).map((r) => r.spot_id)
  }

  return (
    <CrowdRadar
      spots={(spots ?? []) as Spot[]}
      initialCounts={Object.fromEntries((occ ?? []).map((r) => [r.spot_id, r.current_count]))}
      bestTimes={bestTimes(profile)}
      profile={todayProfile}
      initialNet={Object.fromEntries((reportNet ?? []).map((r) => [r.spot_id, r.net]))}
      initialFavs={favs}
      userId={user?.id ?? null}
      initialActiveSpotId={activeSpotId}
    />
  )
}

async function TopBar() {
  await connection()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let isAdmin = false
  if (user) {
    const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    isAdmin = data?.role === 'admin'
  }
  return <AuthButton email={user?.email ?? null} isAdmin={isAdmin} />
}

export default function Home() {
  return (
    <main className="flex-1">
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-end gap-3 px-4 pt-4">
        <LangToggle />
        <Suspense fallback={null}>
          <TopBar />
        </Suspense>
      </div>
      <Header />
      <Suspense fallback={<LoadingText />}>
        <Live />
      </Suspense>
    </main>
  )
}
