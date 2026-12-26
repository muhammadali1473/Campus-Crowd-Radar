export type Status = 'present' | 'late' | 'absent'
export const STATUS_COLOR: Record<Status, string> = { present: '#1f8a70', late: '#d99a00', absent: '#c8301f' }
export const MIN_PERCENT = 75 // below this a student is flagged

export type Tally = { present: number; late: number; absent: number; total: number; pct: number | null }

// Late still counts as attended; only absent lowers the percentage.
export function tally(statuses: Status[]): Tally {
  const present = statuses.filter((s) => s === 'present').length
  const late = statuses.filter((s) => s === 'late').length
  const absent = statuses.filter((s) => s === 'absent').length
  const total = present + late + absent
  return { present, late, absent, total, pct: total ? Math.round(((present + late) / total) * 100) : null }
}

export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' }).format(new Date(iso))
}

export function clock(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' }).format(new Date(iso))
}

// ---- calendar days in campus time (Pakistan has no daylight saving, so +05:00 is constant)
const TZ = 'Asia/Karachi'

export function dayKey(d: string | Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d))
}

export function todayKey(): string {
  return dayKey(new Date())
}

// A real calendar day written YYYY-MM-DD. Impossible dates such as 2026-02-30 are rejected, not rolled into March.
export function isDayKey(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T12:00:00+05:00`)
  return !Number.isNaN(d.getTime()) && dayKey(d) === s
}

// Start and end (ISO, UTC) of one campus day.
export function dayRange(key: string): { from: string; to: string } {
  const start = new Date(`${key}T00:00:00+05:00`)
  return { from: start.toISOString(), to: new Date(start.getTime() + 86400000).toISOString() }
}

export function shiftDay(key: string, days: number): string {
  const d = new Date(`${key}T12:00:00+05:00`)
  d.setUTCDate(d.getUTCDate() + days)
  return dayKey(d)
}

export function longDate(key: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }).format(new Date(`${key}T12:00:00+05:00`))
}

// Exact scan time with seconds, e.g. 9:02:41 AM
export function clockSec(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: TZ }).format(new Date(iso))
}

const DAY3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// Weekly timetable as short text, e.g. "Mon, Wed 09:00 (1 hr)"; slots with the same time share a line.
export function slotsText(slots: { weekday: number; start_time: string; minutes: number }[]): string {
  const groups = new Map<string, number[]>()
  for (const s of [...slots].sort((a, b) => a.weekday - b.weekday)) {
    const key = `${s.start_time.slice(0, 5)}|${s.minutes}`
    groups.set(key, [...(groups.get(key) ?? []), s.weekday])
  }
  return [...groups.entries()]
    .map(([k, days]) => {
      const [time, mins] = k.split('|')
      const m = Number(mins)
      const len = m % 60 === 0 ? `${m / 60} hr` : `${m} min`
      return `${days.map((d) => DAY3[d]).join(', ')} ${time} (${len})`
    })
    .join(' · ')
}
