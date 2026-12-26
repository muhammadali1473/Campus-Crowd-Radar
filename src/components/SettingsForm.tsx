'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Settings } from '@/lib/settings'

export default function SettingsForm({ initial, canEdit }: { initial: Settings; canEdit: boolean }) {
  const router = useRouter()
  const [late, setLate] = useState(String(initial.lateMinutes))
  const [pass, setPass] = useState(String(initial.passMark))
  const [blink, setBlink] = useState(initial.requireBlink)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const field = 'mt-1 w-28 rounded-lg border border-rule bg-white px-3 py-2 text-sm focus:border-brass focus:outline-none disabled:bg-paper disabled:text-muted'

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const res = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lateMinutes: Number(late), passMark: Number(pass), requireBlink: blink }) })
    const body = await res.json().catch(() => ({}))
    setBusy(false)
    setMsg(res.ok ? { ok: true, text: 'Saved. New classes use these settings straight away.' } : { ok: false, text: body.error ?? 'Could not save.' })
    if (res.ok) router.refresh()
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-5 sm:grid-cols-3">
        <label className="block text-sm font-medium">Late after (minutes)
          <input type="number" min={1} max={120} step={1} className={field} value={late} onChange={(e) => setLate(e.target.value)} disabled={!canEdit} required />
          <span className="mt-1 block text-xs font-normal text-muted">A scan later than this after the class starts counts as Late.</span>
        </label>
        <label className="block text-sm font-medium">Pass mark (%)
          <input type="number" min={1} max={100} step={1} className={field} value={pass} onChange={(e) => setPass(e.target.value)} disabled={!canEdit} required />
          <span className="mt-1 block text-xs font-normal text-muted">Students below this attendance are shown in red.</span>
        </label>
        <label className="block text-sm font-medium">Blink check
          <span className="mt-2 flex items-center gap-2 font-normal"><input type="checkbox" checked={blink} onChange={(e) => setBlink(e.target.checked)} disabled={!canEdit} />Required by default</span>
          <span className="mt-1 block text-xs font-normal text-muted">Stops a held-up photo. The classroom screen starts with this setting.</span>
        </label>
      </div>
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={busy} className="btn-primary px-4 py-2 text-sm">{busy ? 'Saving…' : 'Save settings'}</button>
          {msg && <p role="status" className="text-sm font-medium" style={{ color: msg.ok ? '#0f8a63' : '#b42a2a' }}>{msg.text}</p>}
        </div>
      ) : (
        <p className="text-sm text-muted">Only the department administrator can change these.</p>
      )}
    </form>
  )
}
