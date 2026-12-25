// Typical crowd shape through the day, per spot category (0..1). Used to seed history and drive the demo simulator.
export const CAMPUS_TZ = process.env.CAMPUS_TZ ?? 'Asia/Karachi'

const PEAKS: Record<string, [hour: number, weight: number][]> = {
  food: [[13, 1], [19, 0.6], [9, 0.3]],
  study: [[11, 0.9], [16, 1]],
  lab: [[10, 0.8], [14, 1]],
  service: [[11, 1], [14, 0.6]],
  parking: [[9, 1], [16, 0.8]],
  facility: [[13.3, 1], [12, 0.5]],
  academic: [[10, 1], [13, 0.5], [15, 0.6]],
  residential: [[20, 1], [8, 0.6]],
}

export function hourFactor(category: string, hour: number): number {
  const peaks = PEAKS[category] ?? PEAKS.service
  const v = peaks.reduce((sum, [h, w]) => sum + w * Math.exp(-((hour - h) ** 2) / 2.2), 0)
  return Math.min(1, v)
}

export function hourInCampus(date: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: CAMPUS_TZ }).format(date))
}

export function formatHour(h: number): string {
  const suffix = h >= 12 ? 'pm' : 'am'
  return `${((h + 11) % 12) + 1}${suffix}`
}
