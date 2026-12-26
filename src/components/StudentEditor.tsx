'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Icon } from '@/components/Icon'

// Edit a student's name and roll number, or delete the student.
export default function StudentEditor({ id, name, roll }: { id: string; name: string; roll: string | null }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState(name)
  const [rollNo, setRollNo] = useState(roll ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const res = await fetch(`/api/students/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fullName, rollNo }) })
    const body = await res.json().catch(() => ({}))
    setBusy(false)
    if (res.ok) {
      setMsg({ ok: true, text: 'Saved.' })
      router.refresh()
    } else setMsg({ ok: false, text: body.error ?? 'Could not save.' })
  }

  async function remove() {
    if (!window.confirm(`Delete ${name}? Their attendance and face data are removed and this cannot be undone.`)) return
    setBusy(true)
    const res = await fetch(`/api/students/${id}`, { method: 'DELETE' })
    const body = await res.json().catch(() => ({}))
    if (res.ok) {
      router.push('/teacher/students')
      router.refresh()
    } else {
      setBusy(false)
      setMsg({ ok: false, text: body.error ?? 'Could not delete.' })
    }
  }

  if (!open) return <button className="btn-secondary" onClick={() => setOpen(true)}><Icon name="user" size={15} />Edit details</button>
  return (
    <form onSubmit={save} className="card w-full space-y-3 p-4 sm:w-auto sm:min-w-96">
      <label className="block text-sm font-medium">Full name
        <input className="field mt-1.5 block w-full" value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} maxLength={80} />
      </label>
      <label className="block text-sm font-medium">Roll number
        <input className="field mt-1.5 block w-full" value={rollNo} onChange={(e) => setRollNo(e.target.value)} required placeholder="24MDB-CS612" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy} className="btn-primary btn-sm">{busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => { setOpen(false); setMsg(null) }}>Cancel</button>
        <button type="button" disabled={busy} className="btn-danger btn-sm ml-auto" onClick={remove}>Delete student</button>
      </div>
      {msg && <p role="status" className="text-sm font-medium" style={{ color: msg.ok ? '#0f8a63' : '#b42a2a' }}>{msg.text}</p>}
    </form>
  )
}
