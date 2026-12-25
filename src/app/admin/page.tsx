import { Suspense } from 'react'
import { connection } from 'next/server'
import Link from 'next/link'
import Image from 'next/image'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import QRCode from 'qrcode'
import { createClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/admin'
import { dowInCampus, loadProfile } from '@/lib/predict'
import { hourInCampus } from '@/lib/profile'
import { LEVEL_META, levelFor } from '@/lib/crowd'
import AdminCharts from '@/components/AdminCharts'
import DemoControls from '@/components/DemoControls'
import SpotPlacer from '@/components/SpotPlacer'

async function Dashboard() {
  await connection()
  if (!(await requireAdmin())) redirect('/')
  const supabase = await createClient()
  const h = await headers()
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`

  const [{ data: spots }, { data: occ }, profile] = await Promise.all([
    supabase.from('spots').select('id,slug,name,capacity,lat,lng').order('name'),
    supabase.from('spot_occupancy').select('spot_id,current_count'),
    loadProfile(supabase),
  ])
  const counts = new Map((occ ?? []).map((r) => [r.spot_id, r.current_count]))
  const list = spots ?? []
  const total = list.reduce((s, x) => s + (counts.get(x.id) ?? 0), 0)
  const alerts = list.filter((s) => levelFor(counts.get(s.id) ?? 0, s.capacity) === 'packed')
  const dow = dowInCampus(new Date())
  const hour = hourInCampus(new Date())
  const peakCells = profile.filter((r) => r.dow === dow)
  const peakHour = peakCells.length
    ? Object.entries(peakCells.reduce<Record<number, number>>((a, r) => ({ ...a, [r.hour]: (a[r.hour] ?? 0) + r.avg_count }), {})).sort((a, b) => b[1] - a[1])[0][0]
    : null
  const qrs = await Promise.all(list.map(async (s) => ({ ...s, qr: await QRCode.toDataURL(`${origin}/checkin/${s.slug}`, { margin: 1, width: 220 }) })))

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pb-16">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="People on campus now" value={String(total)} />
        <Stat label="Typical peak hour today" value={peakHour ? `${Number(peakHour)}:00` : '—'} />
        <Stat label="Spots at capacity" value={String(alerts.length)} tone={alerts.length ? 'bad' : 'ok'} />
      </div>

      {alerts.length > 0 && (
        <div role="alert" className="rounded-md border border-[#c8301f] bg-white p-4 text-sm font-medium text-[#c8301f]">
          Capacity alert: {alerts.map((s) => `${s.name} (${counts.get(s.id)}/${s.capacity})`).join(', ')}
        </div>
      )}

      <section>
        <h2 className="mb-2 font-[family-name:var(--font-display)] text-3xl font-semibold">Demo mode</h2>
        <DemoControls />
      </section>

      <section>
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-3xl font-semibold">Right now · {hour}:00</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {list.map((s) => {
            const c = counts.get(s.id) ?? 0
            const m = LEVEL_META[levelFor(c, s.capacity)]
            return (
              <div key={s.id} className="flex items-center justify-between rounded-md border border-rule bg-white px-3 py-2 text-sm">
                <span className="">{s.name}</span>
                <span style={{ color: m.color }}>{c}/{s.capacity} · {m.label}</span>
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold">Analytics</h2>
          <a href="/api/export" className="rounded-md border border-ink px-3 py-1.5 text-sm font-semibold hover:bg-ink hover:text-white">Download CSV (7 days)</a>
        </div>
        <AdminCharts
          spots={list}
          cells={profile.filter((r) => r.dow === dow).map((r) => ({ spot_id: r.spot_id, hour: r.hour, avg_count: r.avg_count }))}
        />
      </section>

      <section>
        <h2 className="mb-1 font-[family-name:var(--font-display)] text-3xl font-semibold">Place spots on the map</h2>
        <p className="mb-3 text-sm text-muted">Zoom to the campus (use Satellite), click Gather, then drag each pin onto its real building and save.</p>
        <SpotPlacer spots={list.map((s) => ({ id: s.id, name: s.name, lat: s.lat, lng: s.lng }))} />
      </section>

      <section>
        <h2 className="mb-1 font-[family-name:var(--font-display)] text-3xl font-semibold">Check-in QR codes</h2>
        <p className="mb-3 text-sm text-muted">Print one per spot. Scanning checks the student in.</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {qrs.map((s) => (
            <figure key={s.id} className="rounded-md border border-rule bg-white p-2 text-center text-sm text-ink">
              <Image src={s.qr} alt={`QR code for ${s.name}`} width={220} height={220} unoptimized className="mx-auto" />
              <figcaption className="font-medium">{s.name}</figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'bad' }) {
  return (
    <div className="rounded-md border border-rule bg-white p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 font-[family-name:var(--font-display)] text-5xl font-bold leading-none tabular-nums ${tone === 'bad' ? 'text-[#c8301f]' : ''}`}>{value}</p>
    </div>
  )
}

export default function AdminPage() {
  return (
    <main className="flex-1">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6">
        <h1 className="font-[family-name:var(--font-display)] text-5xl font-bold leading-none">Admin dashboard</h1>
        <Link href="/" className="text-sm font-semibold underline">Back to live map</Link>
      </header>
      <Suspense fallback={<p className="mx-auto max-w-6xl px-4 text-muted">Loading…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  )
}
