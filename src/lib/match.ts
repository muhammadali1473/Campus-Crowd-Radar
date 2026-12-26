// Face matching rules. Pure functions, no camera or model code, so they can be tested on their own.

export const MATCH_THRESHOLD = 0.5 // max distance between two face descriptors to count as the same person
export const FRAMES_NEEDED = 3 // consecutive matching frames before a student is accepted
const EAR_CLOSED = 0.21
const EAR_OPEN = 0.26

export type Point = { x: number; y: number }
export type GalleryEntry = { id: string; name: string; descriptors: number[][] }

export function distance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2
  return Math.sqrt(sum)
}

// Closest enrolled student, or null when nobody is close enough.
export function bestMatch(descriptor: ArrayLike<number>, gallery: GalleryEntry[]): { id: string; name: string; distance: number } | null {
  let best: { id: string; name: string; distance: number } | null = null
  for (const g of gallery) {
    for (const d of g.descriptors) {
      const dist = distance(descriptor, d)
      if (!best || dist < best.distance) best = { id: g.id, name: g.name, distance: dist }
    }
  }
  return best && best.distance < MATCH_THRESHOLD ? best : null
}

export const DUPLICATE_THRESHOLD = 0.45 // stricter than a match: a new face this close to someone else is probably them

// Is a face being registered already registered to a different student? Returns that student, or null.
export function findDuplicate(descriptors: ArrayLike<number>[], gallery: GalleryEntry[], exceptId?: string): { id: string; name: string; distance: number } | null {
  let best: { id: string; name: string; distance: number } | null = null
  for (const g of gallery) {
    if (g.id === exceptId) continue
    for (const d of g.descriptors) {
      for (const mine of descriptors) {
        const dist = distance(mine, d)
        if (dist < DUPLICATE_THRESHOLD && (!best || dist < best.distance)) best = { id: g.id, name: g.name, distance: dist }
      }
    }
  }
  return best
}

// Eye aspect ratio from the 6 landmark points of one eye: small when the eye is closed.
export function eyeAspectRatio(eye: Point[]): number {
  const d = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
  return (d(eye[1], eye[5]) + d(eye[2], eye[4])) / (2 * d(eye[0], eye[3]))
}

type Track = { hits: number; sawOpen: boolean; sawClosed: boolean; blinked: boolean; lastSeen: number; open: number }

// Accepts a student after FRAMES_NEEDED matching frames and (optionally) one blink, which a held-up photo cannot do.
export class Verifier {
  private tracks = new Map<string, Track>()
  private requireBlink: boolean
  constructor(requireBlink: boolean) {
    this.requireBlink = requireBlink
  }

  setRequireBlink(v: boolean) {
    this.requireBlink = v
  }

  // returns { ok, blinked, hits } for this student after seeing one more frame
  update(id: string, ear: number, now: number) {
    for (const [k, t] of this.tracks) if (now - t.lastSeen > 2000) this.tracks.delete(k)
    const t = this.tracks.get(id) ?? { hits: 0, sawOpen: false, sawClosed: false, blinked: false, lastSeen: now, open: ear }
    t.hits++
    t.lastSeen = now
    // a blink is a drop from this person's own open-eye level (people's eyes differ), so no fixed number is needed
    t.open = Math.max(ear, t.open * 0.99)
    const closedBelow = Math.min(EAR_CLOSED, t.open * 0.78)
    const openAbove = Math.min(EAR_OPEN, t.open * 0.9)
    if (t.open >= 0.16 && ear > openAbove) {
      if (t.sawClosed && t.sawOpen) t.blinked = true
      t.sawOpen = true
    } else if (ear < closedBelow && t.sawOpen) t.sawClosed = true
    this.tracks.set(id, t)
    return { ok: t.hits >= FRAMES_NEEDED && (!this.requireBlink || t.blinked), blinked: t.blinked, hits: t.hits }
  }

  forget(id: string) {
    this.tracks.delete(id)
  }
}
