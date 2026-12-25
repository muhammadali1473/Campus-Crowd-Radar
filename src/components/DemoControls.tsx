'use client'

import { useEffect, useRef, useState } from 'react'

export default function DemoControls() {
  const [on, setOn] = useState(false)
  const [intensity, setIntensity] = useState(0.6)
  const [status, setStatus] = useState('')
  const intensityRef = useRef(intensity)
  useEffect(() => {
    intensityRef.current = intensity
  }, [intensity])

  async function call(body: object) {
    const res = await fetch('/api/sim', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    setStatus(res.ok ? 'ok' : `error ${res.status}`)
  }

  useEffect(() => {
    if (!on) return
    const run = () => call({ action: 'tick', intensity: intensityRef.current })
    run()
    const id = setInterval(run, 4000)
    return () => clearInterval(id)
  }, [on])

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-md border border-rule bg-white p-4">
      <button onClick={() => setOn(!on)} className={`rounded-md px-4 py-2 font-semibold ${on ? 'bg-[#c8301f] text-white' : 'bg-ink text-white'}`}>
        {on ? 'Stop demo traffic' : 'Start demo traffic'}
      </button>
      <label className="flex items-center gap-2 text-sm">
        Crowd size
        <input type="range" min={0.1} max={1} step={0.05} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} />
      </label>
      <button onClick={() => { setOn(false); call({ action: 'clear' }) }} className="rounded-md border border-ink px-3 py-2 text-sm font-semibold hover:bg-ink hover:text-white">
        Clear simulated people
      </button>
      <span className="text-sm text-muted">{on ? 'Simulating. Keep this tab open and watch the map in another tab.' : status}</span>
    </div>
  )
}
