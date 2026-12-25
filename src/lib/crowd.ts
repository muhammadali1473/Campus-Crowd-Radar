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
  lat: number | null
  lng: number | null
}

export const CAMPUS_CENTER = { lat: 34.1990191, lng: 72.0197985 }

// Straight-line distance in metres between two map points.
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad)
  const y = (b.lat - a.lat) * rad
  return Math.hypot(x, y) * 6371000
}

export function posOf(s: { lat: number | null; lng: number | null }): { lat: number; lng: number } {
  return { lat: s.lat ?? CAMPUS_CENTER.lat, lng: s.lng ?? CAMPUS_CENTER.lng }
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
