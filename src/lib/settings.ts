import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export type Settings = { lateMinutes: number; passMark: number; requireBlink: boolean }
export const DEFAULT_SETTINGS: Settings = { lateMinutes: 15, passMark: 75, requireBlink: true }

// Department settings, falling back to the defaults if a row is missing or out of range.
export const getSettings = cache(async (): Promise<Settings> => {
  const supabase = await createClient()
  const { data } = await supabase.from('app_settings').select('key,value')
  const m = new Map((data ?? []).map((r) => [r.key as string, r.value as unknown]))
  const num = (k: string, d: number, lo: number, hi: number) => {
    const v = Number(m.get(k))
    return Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : d
  }
  return {
    lateMinutes: num('late_after_minutes', DEFAULT_SETTINGS.lateMinutes, 1, 120),
    passMark: num('pass_mark', DEFAULT_SETTINGS.passMark, 1, 100),
    requireBlink: m.get('require_blink') === false ? false : true,
  }
})

export const KIND_LABEL: Record<string, string> = { theory: 'Theory', lab: 'Lab' }
