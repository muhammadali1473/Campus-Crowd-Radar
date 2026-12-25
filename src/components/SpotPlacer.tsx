'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Map as LMap } from 'leaflet'
import CampusMap, { type MapItem } from '@/components/CampusMap'
import { posOf } from '@/lib/crowd'

type Spot = { id: string; name: string; lat: number | null; lng: number | null }

export default function SpotPlacer({ spots }: { spots: Spot[] }) {
  const router = useRouter()
  const [pos, setPos] = useState<Record<string, { lat: number; lng: number }>>(() => Object.fromEntries(spots.map((s) => [s.id, posOf(s)])))
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const map = useRef<LMap | null>(null)

  const items = useMemo<MapItem[]>(
    () => spots.map((s) => ({ id: s.id, name: s.name, ...pos[s.id], color: '#14213d', radius: 0, packed: false, selected: false })),
    [spots, pos],
  )

  function move(id: string, lat: number, lng: number) {
    setPos((p) => ({ ...p, [id]: { lat, lng } }))
    setDirty(true)
    setMsg(null)
  }

  // Pan the map to the campus, then pull every spot to the middle of the view so they are easy to drag from there.
  function gather() {
    const c = map.current?.getCenter()
    if (!c) return
    const cols = 4
    setPos(Object.fromEntries(spots.map((s, i) => [s.id, { lat: c.lat + 0.00025 - Math.floor(i / cols) * 0.00025, lng: c.lng + ((i % cols) - 1.5) * 0.0003 }])))
    setDirty(true)
    setMsg(null)
  }

  async function save() {
    setSaving(true)
    const res = await fetch('/api/spots/place', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positions: spots.map((s) => ({ id: s.id, ...pos[s.id] })) }),
    })
    setSaving(false)
    if (res.ok) {
      setDirty(false)
      setMsg('Saved. The live map now uses these positions.')
      router.refresh()
    } else setMsg('Could not save. Check you are signed in as admin.')
  }

  return (
    <div>
      <CampusMap items={items} onMove={move} onMap={(m) => { map.current = m }} className="relative z-0 aspect-[4/5] w-full overflow-hidden rounded-md border border-rule sm:aspect-[16/9]" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={gather} className="rounded-md border border-ink px-3 py-1.5 text-sm font-semibold hover:bg-ink hover:text-white">Gather spots at map centre</button>
        <button onClick={save} disabled={!dirty || saving} className="rounded-md bg-ink px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">{saving ? 'Saving…' : 'Save positions'}</button>
        {msg && <p role="status" className="text-sm">{msg}</p>}
      </div>
    </div>
  )
}
