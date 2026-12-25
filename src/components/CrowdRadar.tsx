'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { LEVEL_META, levelFor, waitMinutes, type Level, type Spot } from '@/lib/crowd'
import { formatHour } from '@/lib/profile'
import { useI18n } from '@/lib/i18n'
import RoutePlanner from '@/components/RoutePlanner'

type Props = {
  spots: Spot[]
  initialCounts: Record<string, number>
  initialNet: Record<string, number>
  userId: string | null
  initialActiveSpotId: string | null
  initialFavs: string[]
  bestTimes: Record<string, number | null>
  profile: Record<string, number[]>
}

// Student reports nudge the count: each net report moves it 3% of capacity, capped at 15%.
function adjusted(count: number, net: number, capacity: number): number {
  const adj = Math.max(-0.15 * capacity, Math.min(0.15 * capacity, net * 0.03 * capacity))
  return Math.max(0, Math.round(count + adj))
}

export default function CrowdRadar({ spots, initialCounts, initialNet, userId, initialActiveSpotId, initialFavs, bestTimes, profile }: Props) {
  const { t, lang } = useI18n()
  const supabase = useMemo(() => createClient(), [])
  const [counts, setCounts] = useState(initialCounts)
  const [net, setNet] = useState(initialNet)
  const [activeSpot, setActiveSpot] = useState(initialActiveSpotId)
  const [favs, setFavs] = useState(new Set(initialFavs))
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [live, setLive] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [alerts, setAlerts] = useState<{ id: string; text: string }[]>([])
  const [nowMs, setNowMs] = useState(() => Date.now())
  const prevLevels = useRef<Record<string, Level>>({})
  const countsRef = useRef(counts)
  const netRef = useRef(net)
  const favsRef = useRef(favs)
  const spotsRef = useRef(spots)
  const tRef = useRef(t)
  const nameRef = useRef<(s: Spot) => string>(() => '')

  const nameOf = useCallback((s: Spot) => (lang === 'ur' && s.name_ur ? s.name_ur : s.name), [lang])
  useEffect(() => {
    countsRef.current = counts
    netRef.current = net
    favsRef.current = favs
    spotsRef.current = spots
    tRef.current = t
    nameRef.current = nameOf
    if (!Object.keys(prevLevels.current).length) {
      prevLevels.current = Object.fromEntries(spots.map((s) => [s.id, levelFor(adjusted(counts[s.id] ?? 0, net[s.id] ?? 0, s.capacity), s.capacity)]))
    }
  })

  const eff = useCallback((s: Spot) => adjusted(counts[s.id] ?? 0, net[s.id] ?? 0, s.capacity), [counts, net])

  const refresh = useCallback(async () => {
    const [occ, rep] = await Promise.all([
      supabase.from('spot_occupancy').select('spot_id,current_count'),
      supabase.from('spot_report_net').select('spot_id,net'),
    ])
    const nextCounts = occ.data ? Object.fromEntries(occ.data.map((r) => [r.spot_id, r.current_count])) : null
    const nextNet = rep.data ? Object.fromEntries(rep.data.map((r) => [r.spot_id, r.net])) : null
    if (nextCounts) setCounts(nextCounts)
    if (nextNet) setNet(nextNet)
    setNowMs(Date.now())

    // Favourite alert: a starred spot that just became Quiet.
    const c = nextCounts ?? countsRef.current
    const n = nextNet ?? netRef.current
    const fresh: { id: string; text: string }[] = []
    const levels: Record<string, Level> = {}
    for (const s of spotsRef.current) {
      const level = levelFor(adjusted(c[s.id] ?? 0, n[s.id] ?? 0, s.capacity), s.capacity)
      levels[s.id] = level
      const was = prevLevels.current[s.id]
      if (was && was !== 'quiet' && level === 'quiet' && favsRef.current.has(s.id)) {
        fresh.push({ id: `${s.id}-${Date.now()}`, text: tRef.current('alertDropped', { n: nameRef.current(s) }) })
      }
    }
    prevLevels.current = levels
    if (fresh.length) setAlerts((a) => [...a, ...fresh])
  }, [supabase])

  useEffect(() => {
    const channel = supabase
      .channel('radar-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checkins' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crowd_reports' }, refresh)
      .subscribe((status) => setLive(status === 'SUBSCRIBED'))
    const timer = setInterval(refresh, 30000) // catches 45-minute expiries and report timeouts
    return () => {
      clearInterval(timer)
      supabase.removeChannel(channel)
    }
  }, [supabase, refresh])

  async function checkIn(spotId: string) {
    if (!userId) return
    setBusy(true)
    setError(null)
    await supabase.from('checkins').update({ left_at: new Date().toISOString() }).eq('user_id', userId).is('left_at', null)
    const { error: err } = await supabase.from('checkins').insert({ spot_id: spotId, user_id: userId })
    if (err) setError(err.message)
    else setActiveSpot(spotId)
    await refresh()
    setBusy(false)
  }

  async function leave() {
    if (!userId) return
    setBusy(true)
    await supabase.from('checkins').update({ left_at: new Date().toISOString() }).eq('user_id', userId).is('left_at', null)
    setActiveSpot(null)
    await refresh()
    setBusy(false)
  }

  async function toggleFav(spotId: string) {
    if (!userId) return
    const has = favs.has(spotId)
    setFavs((f) => {
      const n = new Set(f)
      if (has) n.delete(spotId)
      else n.add(spotId)
      return n
    })
    if (has) await supabase.from('favourites').delete().eq('user_id', userId).eq('spot_id', spotId)
    else await supabase.from('favourites').insert({ user_id: userId, spot_id: spotId })
  }

  async function report(spotId: string, kind: 'busier' | 'quieter') {
    if (!userId) {
      setNotice(t('reportSignIn'))
      return
    }
    const { data } = await supabase.rpc('submit_report', { p_spot: spotId, p_kind: kind })
    setNotice(data === 'ok' ? t('reportThanks') : data === 'too_soon' ? t('reportSoon') : t('reportSignIn'))
    await refresh()
  }

  const total = spots.reduce((sum, s) => sum + eff(s), 0)
  const ratio = (s: Spot) => eff(s) / s.capacity
  const ranked = [...spots].sort((a, b) => ratio(b) - ratio(a))
  const ordered = [...spots].sort((a, b) => Number(favs.has(b.id)) - Number(favs.has(a.id)))
  const summary =
    total === 0 || ranked.length < 2
      ? t('summaryNone')
      : t('summary', { a: nameOf(ranked[0]), b: nameOf(ranked[ranked.length - 1]) })
  const effCounts = useMemo(() => Object.fromEntries(spots.map((s) => [s.id, eff(s)])), [spots, eff])

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 pb-16 pt-4 lg:grid-cols-[1.1fr_1fr]">
      <section aria-label="Campus map" className="lg:col-start-1 lg:row-start-1">
        <div>
          <p className="mb-3 text-lg font-medium">{summary}</p>
          <div className="map-bg relative aspect-[4/5] w-full overflow-hidden rounded-md border border-rule sm:aspect-[4/3]" dir="ltr">
            {spots.map((s) => {
              const r = Math.min(ratio(s), 1)
              const size = 9.8 + Math.sqrt(r) * 22.8 // % of map width
              const color = LEVEL_META[levelFor(eff(s), s.capacity)].color
              return (
                <span
                  key={`h-${s.id}`}
                  className="heat"
                  style={{ left: `${s.map_x}%`, top: `${s.map_y}%`, width: `${size}%`, aspectRatio: '1', background: `radial-gradient(circle, ${color}cc 0%, ${color}55 45%, transparent 70%)` }}
                />
              )
            })}
            {spots.map((s) => {
              const level = levelFor(eff(s), s.capacity)
              const color = LEVEL_META[level].color
              const isSel = selected === s.id
              return (
                <button
                  key={s.id}
                  onClick={() => setSelected(s.id)}
                  aria-label={`${nameOf(s)}: ${t(level)}`}
                  aria-pressed={isSel}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
                  style={{ left: `${s.map_x}%`, top: `${s.map_y}%` }}
                >
                  <span className="relative flex h-5 w-5 items-center justify-center">
                    {level === 'packed' && <span className="pulse-ring absolute inset-0 rounded-full border-2" style={{ borderColor: color }} />}
                    <span className={`h-3.5 w-3.5 rounded-full border-2 border-white ${isSel ? 'outline-2 outline-ink' : ''}`} style={{ background: color }} />
                  </span>
                  <span className={`w-max max-w-[78px] rounded-sm px-1.5 py-0.5 text-center font-[family-name:var(--font-display)] text-xs font-semibold leading-tight sm:max-w-none sm:whitespace-nowrap sm:text-sm sm:leading-none ${isSel ? 'bg-ink text-white' : 'bg-white/90 text-ink'}`}>
                    {nameOf(s)}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
            <span>{t('quieter')}</span>
            <span className="h-2 flex-1 rounded-full" style={{ background: 'linear-gradient(90deg,#1f8a70,#d99a00,#e4670f,#c8301f)' }} />
            <span>{t('busier')}</span>
          </div>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted">
            <span className={`h-2 w-2 rounded-full ${live ? 'bg-[#1f8a70]' : 'bg-rule'}`} />
            {live ? t('live', { n: total }) : t('connecting')}
          </p>
        </div>
      </section>

      <section aria-label="Spots" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div aria-live="polite">
          {alerts.map((a) => (
            <p key={a.id} className="mb-2 flex items-center justify-between gap-3 rounded-md border border-[#1f8a70] bg-white px-3 py-2 text-sm font-medium">
              {a.text}
              <button className="font-semibold underline" onClick={() => setAlerts((x) => x.filter((y) => y.id !== a.id))}>{t('dismiss')}</button>
            </p>
          ))}
          {notice && (
            <p className="mb-2 flex items-center justify-between gap-3 rounded-md border border-rule bg-white px-3 py-2 text-sm">
              {notice}
              <button className="font-semibold underline" onClick={() => setNotice(null)}>{t('dismiss')}</button>
            </p>
          )}
        </div>
        {error && <p role="alert" className="mb-3 rounded-md border border-[#c8301f] bg-white px-3 py-2 text-sm text-[#c8301f]">{error}</p>}
        <ul className="divide-y divide-rule border-y border-rule">
          {ordered.map((s) => {
            const count = eff(s)
            const level = levelFor(count, s.capacity)
            const color = LEVEL_META[level].color
            const here = activeSpot === s.id
            const isFav = favs.has(s.id)
            const pct = Math.min(100, Math.round((count / s.capacity) * 100))
            const wait = waitMinutes(count, s.capacity)
            const hasReports = (net[s.id] ?? 0) !== 0
            return (
              <li key={s.id} onClick={() => setSelected(s.id)} className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-4 ps-3 pe-1 ${selected === s.id ? 'bg-white' : ''}`} style={{ borderInlineStart: `4px solid ${selected === s.id ? color : 'transparent'}` }}>
                <div>
                  <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight">
                    {userId && (
                      <button
                        aria-pressed={isFav}
                        aria-label={t(isFav ? 'unfavourite' : 'favourite', { n: nameOf(s) })}
                        onClick={(e) => { e.stopPropagation(); toggleFav(s.id) }}
                        className="text-xl leading-none"
                        style={{ color: isFav ? '#d99a00' : '#5b6678' }}
                      >
                        {isFav ? '★' : '☆'}
                      </button>
                    )}
                    {nameOf(s)}
                  </h3>
                  <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden="true" />
                    <span className="font-medium">{t(level)}</span>
                    <span className="text-muted">{t('peopleOf', { n: count, c: s.capacity })}</span>
                  </p>
                  {hasReports && <p className="text-xs text-muted">{t('adjusted')}</p>}
                </div>
                <p className="shrink-0 text-end font-[family-name:var(--font-display)] leading-none tabular-nums">
                  <span className={`font-bold ${wait === 0 ? 'text-2xl sm:text-4xl' : 'text-3xl sm:text-4xl'}`}>{wait === 0 ? t('noWait') : wait}</span>
                  <span className="block text-sm font-medium text-muted">{wait === 0 ? t('rightNow') : t('minWait')}</span>
                </p>
                <div className="col-span-2 h-1 overflow-hidden rounded-full bg-rule" role="progressbar" aria-label={`${nameOf(s)}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: color }} />
                </div>
                <div className="col-span-2 flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                  {bestTimes[s.id] != null && <span className="text-sm text-muted">{t('bestTime', { t: formatHour(bestTimes[s.id]!) })}</span>}
                  {userId ? (
                    here ? (
                      <button disabled={busy} onClick={(e) => { e.stopPropagation(); leave() }} className="rounded-md border border-ink px-3 py-1.5 text-sm font-semibold hover:bg-ink hover:text-white disabled:opacity-50">
                        {t('iLeft')}
                      </button>
                    ) : (
                      <button disabled={busy} onClick={(e) => { e.stopPropagation(); checkIn(s.id) }} className="rounded-md bg-ink px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#24366a] disabled:opacity-50">
                        {t('imHere')}
                      </button>
                    )
                  ) : (
                    <Link href="/login" className="text-sm font-semibold underline">{t('signInToCheck')}</Link>
                  )}
                </div>
                <div className="col-span-2 flex gap-4 text-xs">
                  <button onClick={(e) => { e.stopPropagation(); report(s.id, 'busier') }} className="font-semibold text-muted underline hover:text-ink">{t('reportBusier')}</button>
                  <button onClick={(e) => { e.stopPropagation(); report(s.id, 'quieter') }} className="font-semibold text-muted underline hover:text-ink">{t('reportQuieter')}</button>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
      <div className="lg:col-start-1 lg:row-start-2">
        <RoutePlanner spots={spots} counts={effCounts} profile={profile} nowMs={nowMs} nameOf={nameOf} />
      </div>
    </div>
  )
}
