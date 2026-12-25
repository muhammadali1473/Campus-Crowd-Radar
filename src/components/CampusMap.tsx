'use client'

import { useEffect, useRef } from 'react'
import type { Map as LMap, Marker, Circle } from 'leaflet'
import 'leaflet/dist/leaflet.css'

export type MapItem = {
  id: string
  name: string
  lat: number
  lng: number
  color: string
  radius: number // heat radius in metres
  packed: boolean
  selected: boolean
}

type Props = {
  items: MapItem[]
  onSelect?: (id: string) => void
  onMove?: (id: string, lat: number, lng: number) => void // when set, markers can be dragged
  onMap?: (map: LMap) => void
  className?: string
}

const SATELLITE = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
}
const STREET = { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; OpenStreetMap contributors' }

function pinEl(it: MapItem): HTMLElement {
  const root = document.createElement('div')
  root.className = 'cm-pin'
  const dot = document.createElement('span')
  dot.className = 'cm-dot' + (it.packed ? ' cm-packed' : '') + (it.selected ? ' cm-selected' : '')
  dot.style.background = it.color
  dot.style.color = it.color
  const text = document.createElement('span')
  text.className = 'cm-label' + (it.selected ? ' cm-label-selected' : '')
  text.textContent = it.name
  root.append(dot, text)
  return root
}

type Entry = { marker: Marker; heat: Circle; sig: string }

export default function CampusMap({ items, onSelect, onMove, onMap, className }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const itemsRef = useRef(items)
  const cbRef = useRef({ onSelect, onMove, onMap })
  const syncRef = useRef<() => void>(() => {})

  useEffect(() => {
    itemsRef.current = items
    cbRef.current = { onSelect, onMove, onMap }
    syncRef.current()
  })

  useEffect(() => {
    let cancelled = false
    let map: LMap | null = null
    const entries = new Map<string, Entry>()
    let fitted = false

    ;(async () => {
      const L = (await import('leaflet')).default
      if (cancelled || !box.current) return
      const m = L.map(box.current, { maxZoom: 19 })
      map = m
      const sat = L.tileLayer(SATELLITE.url, { attribution: SATELLITE.attribution, maxZoom: 19 })
      const street = L.tileLayer(STREET.url, { attribution: STREET.attribution, maxZoom: 19 })
      sat.addTo(m)
      L.control.layers({ Satellite: sat, Street: street }, undefined, { position: 'topright' }).addTo(m)
      const first = itemsRef.current[0]
      m.setView(first ? [first.lat, first.lng] : [0, 0], 17)

      syncRef.current = () => {
        const seen = new Set<string>()
        for (const it of itemsRef.current) {
          seen.add(it.id)
          const sig = `${it.name}|${it.color}|${it.packed}|${it.selected}`
          const icon = () => L.divIcon({ html: pinEl(it), className: 'cm-icon', iconSize: [0, 0] })
          const e = entries.get(it.id)
          if (!e) {
            const heat = L.circle([it.lat, it.lng], { radius: it.radius, stroke: false, fillColor: it.color, fillOpacity: 0.4, interactive: false }).addTo(m)
            const marker = L.marker([it.lat, it.lng], { icon: icon(), draggable: !!cbRef.current.onMove, title: it.name }).addTo(m)
            marker.on('click', () => cbRef.current.onSelect?.(it.id))
            marker.on('dragend', () => {
              const p = marker.getLatLng()
              heat.setLatLng(p)
              cbRef.current.onMove?.(it.id, p.lat, p.lng)
            })
            entries.set(it.id, { marker, heat, sig })
            continue
          }
          e.heat.setStyle({ fillColor: it.color })
          e.heat.setRadius(it.radius)
          if (e.sig !== sig) {
            e.marker.setIcon(icon())
            e.marker.setZIndexOffset(it.selected ? 1000 : 0)
            e.sig = sig
          }
          const p = e.marker.getLatLng()
          if (Math.abs(p.lat - it.lat) > 1e-9 || Math.abs(p.lng - it.lng) > 1e-9) {
            e.marker.setLatLng([it.lat, it.lng])
            e.heat.setLatLng([it.lat, it.lng])
          }
        }
        for (const [id, e] of entries) {
          if (!seen.has(id)) {
            e.marker.remove()
            e.heat.remove()
            entries.delete(id)
          }
        }
        if (!fitted && itemsRef.current.length) {
          m.fitBounds(L.latLngBounds(itemsRef.current.map((i) => [i.lat, i.lng] as [number, number])).pad(0.3), { maxZoom: 18 })
          fitted = true
        }
      }
      cbRef.current.onMap?.(m)
      syncRef.current()
      setTimeout(() => m.invalidateSize(), 0)
    })()

    return () => {
      cancelled = true
      syncRef.current = () => {}
      entries.clear()
      map?.remove()
    }
  }, [])

  return <div ref={box} className={className} dir="ltr" role="application" aria-label="Campus map" />
}
