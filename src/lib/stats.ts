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
