'use client'

import { useMemo, useState } from 'react'
import { waitMinutes, type Spot } from '@/lib/crowd'
import { CAMPUS_TZ } from '@/lib/profile'
import { useI18n } from '@/lib/i18n'

type Props = {
  spots: Spot[]
  counts: Record<string, number> // current people per spot, after student reports
  profile: Record<string, number[]> // typical people per hour (0-23) for today's weekday
  nowMs: number
  nameOf: (s: Spot) => string
}

const WALK_MIN_PER_MAP_PERCENT = 0.05 // map is ~7 min corner to corner
const MAX_STOPS = 3

function permutations<T>(a: T[]): T[][] {
  if (a.length <= 1) return [a]
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]))
}

function hourAt(ms: number): number {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: CAMPUS_TZ }).format(ms))
}

function clock(ms: number): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: CAMPUS_TZ }).format(ms)
}

type Step = { spot: Spot; arriveMs: number; wait: number }

// Wait now comes from live counts; later stops blend toward the usual crowd for that hour (live data fades out over ~30 min).
function simulate(order: Spot[], p: Props): { steps: Step[]; total: number } {
  let t = 0
  const steps: Step[] = []
  order.forEach((s, i) => {
    if (i > 0) {
      const prev = order[i - 1]
      t += Math.hypot(s.map_x - prev.map_x, s.map_y - prev.map_y) * WALK_MIN_PER_MAP_PERCENT
    }
    const arriveMs = p.nowMs + t * 60000
    const live = p.counts[s.id] ?? 0
    const usual = p.profile[s.id]?.[hourAt(arriveMs)] ?? live
    const w = Math.exp(-t / 30)
    const wait = waitMinutes(w * live + (1 - w) * usual, s.capacity)
    steps.push({ spot: s, arriveMs, wait })
    t += wait
  })
  return { steps, total: Math.round(t) }
}

export default function RoutePlanner(props: Props) {
  const { t } = useI18n()
  const [picked, setPicked] = useState<string[]>([])

  const result = useMemo(() => {
    if (picked.length < 2) return null
    const chosen = picked.map((id) => props.spots.find((s) => s.id === id)!).filter(Boolean)
    const yours = simulate(chosen, props)
    const best = permutations(chosen).map((o) => simulate(o, props)).sort((a, b) => a.total - b.total)[0]
    return { yours, best }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, props.spots, props.counts, props.profile, props.nowMs])

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX_STOPS ? [...p, id] : p))
  }

  const saved = result ? result.yours.total - result.best.total : 0

  return (
    <section aria-label={t('planTitle')} className="mt-8 rounded-md border border-rule bg-white p-4">
      <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold">{t('planTitle')}</h2>
      <p className="mt-1 text-sm text-muted">{t('planHelp')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {props.spots.map((s) => {
          const idx = picked.indexOf(s.id)
          return (
            <button
              key={s.id}
              aria-pressed={idx >= 0}
              onClick={() => toggle(s.id)}
              className={`rounded-md border px-3 py-1.5 text-sm font-semibold ${idx >= 0 ? 'border-ink bg-ink text-white' : 'border-rule hover:border-ink'}`}
            >
              {idx >= 0 ? `${idx + 1}. ` : ''}{props.nameOf(s)}
            </button>
          )
        })}
      </div>

      {!result && <p className="mt-3 text-sm text-muted">{t('planPick')}</p>}
      {result && (
        <div className="mt-4">
          <p className="font-semibold">{t('planBest')}</p>
          <ol className="mt-1 space-y-1 text-sm">
            {result.best.steps.map((st) => (
              <li key={st.spot.id}>
                <span className="font-semibold">{props.nameOf(st.spot)}</span>{' '}
                <span className="text-muted">{t('planAt', { t: clock(st.arriveMs) })}, {t('planWaitMin', { n: st.wait })}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-sm">
            {t('planTotal', { n: result.best.total })}{' '}
            <span className="font-semibold">{saved >= 1 ? t('planSaves', { n: saved }) : t('planSame')}</span>
          </p>
        </div>
      )}
    </section>
  )
}
