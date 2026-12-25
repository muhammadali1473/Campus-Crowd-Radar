'use client'

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type Spot = { id: string; name: string; capacity: number }
type Cell = { spot_id: string; hour: number; avg_count: number }

const HOURS = Array.from({ length: 14 }, (_, i) => i + 8)
const label = (h: number) => `${((h + 11) % 12) + 1}${h >= 12 ? 'p' : 'a'}`

export default function AdminCharts({ spots, cells }: { spots: Spot[]; cells: Cell[] }) {
  const total = HOURS.map((h) => ({
    hour: label(h),
    people: Math.round(cells.filter((c) => c.hour === h).reduce((s, c) => s + c.avg_count, 0)),
  }))
  const value = (spotId: string, h: number) => cells.find((c) => c.spot_id === spotId && c.hour === h)?.avg_count ?? 0

  return (
    <div className="space-y-8">
      <div>
        <h3 className="mb-2 font-[family-name:var(--font-display)] text-2xl font-semibold">Campus-wide people by hour (today&apos;s weekday, 14-day average)</h3>
        <div className="h-60 rounded-md border border-rule bg-white p-3">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={total}>
              <defs>
                <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1f8a70" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#1f8a70" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#cbd2dc" vertical={false} />
              <XAxis dataKey="hour" stroke="#5b6678" fontSize={12} />
              <YAxis stroke="#5b6678" fontSize={12} />
              <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #cbd2dc', color: '#14213d' }} />
              <Area type="monotone" dataKey="people" stroke="#14213d" strokeWidth={2} fill="url(#g)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div>
        <h3 className="mb-2 font-[family-name:var(--font-display)] text-2xl font-semibold">Busy-ness heat map (darker red = closer to capacity)</h3>
        <div className="overflow-x-auto rounded-md border border-rule bg-white p-3">
          <table className="w-full min-w-[520px] border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th />
                {HOURS.map((h) => <th key={h} className="font-normal text-muted">{label(h)}</th>)}
              </tr>
            </thead>
            <tbody>
              {spots.map((s) => (
                <tr key={s.id}>
                  <th className="whitespace-nowrap pr-2 text-right font-normal">{s.name}</th>
                  {HOURS.map((h) => {
                    const v = value(s.id, h)
                    const r = Math.min(1, v / s.capacity / 0.5)
                    return (
                      <td key={h} title={`${s.name} ${label(h)}: ~${Math.round(v)} people`}
                          className="h-6 rounded" style={{ background: `rgba(200,48,31,${0.08 + r * 0.85})` }} />
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
