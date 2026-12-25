export type Spot = {
  id: string
  slug: string
  name: string
  category: string
  description: string | null
  name_ur: string | null
  capacity: number
  map_x: number
  map_y: number
}

export type Level = 'quiet' | 'moderate' | 'busy' | 'packed'

export function levelFor(count: number, capacity: number): Level {
  const r = count / capacity
  if (r < 0.3) return 'quiet'
  if (r < 0.6) return 'moderate'
  if (r < 0.85) return 'busy'
  return 'packed'
}

export const LEVEL_META: Record<Level, { label: string; color: string }> = {
  quiet: { label: 'Quiet', color: '#1f8a70' },
  moderate: { label: 'Moderate', color: '#d99a00' },
  busy: { label: 'Busy', color: '#e4670f' },
  packed: { label: 'Packed', color: '#c8301f' },
}

export function waitMinutes(count: number, capacity: number): number {
  const r = Math.min(count / capacity, 1.2)
  return Math.round(r * r * 20)
}
