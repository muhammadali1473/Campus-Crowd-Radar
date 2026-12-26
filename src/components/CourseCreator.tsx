'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Icon } from '@/components/Icon'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// Lets a teacher create their own course (and, if they want, its weekly class time) so they can start registering students.
export default function CourseCreator({ teacherId, startOpen = false }: { teacherId: string; startOpen?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(startOpen)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [kind, setKind] = useState('theory')
  const [room, setRoom] = useState('')
  const [withSlot, setWithSlot] = useState(false)
  const [day, setDay] = useState('1')
  const [time, setTime] = useState('09:00')
  const [minutes, setMinutes] = useState('60')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const supabase = createClient()
    const { data, error: err } = await supabase
      .from('courses')
      .insert({ code: code.trim().toUpperCase(), name: name.trim(), kind, room: room.trim() || null, teacher_id: teacherId })
      .select('id')
      .single()
    if (err || !data) {
      setError(err?.code === '23505' ? 'That course code is already used. Choose another code.' : err?.message ?? 'Could not create the course.')
      setBusy(false)
      return
    }
    if (withSlot) {
      const { error: slotErr } = await supabase.from('course_slots').insert({ course_id: data.id, weekday: Number(day), start_time: time, minutes: Number(minutes) })
      if (slotErr) setError(`The course was created, but its class time was not saved: ${slotErr.message}`)
    }
    setCode('')
    setName('')
    setRoom('')
    setBusy(false)
    setOpen(false)
    router.refresh()
  }

  if (!open) {
    return (
      <button className="btn-secondary" onClick={() => setOpen(true)}>
        <Icon name="plus" size={15} />New course
      </button>
    )
  }
  return (
    <form onSubmit={create} className="card space-y-4 p-5">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-2xl leading-tight">New course</h2>
        <p className="mt-1 text-sm text-muted">Create a course, then add its students and register their faces on the classroom screen.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">Course code
          <input className="field mt-1.5 block w-full" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={20} placeholder="WEB-301" />
        </label>
        <label className="block text-sm font-medium">Course name
          <input className="field mt-1.5 block w-full" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="Web Design" />
        </label>
        <label className="block text-sm font-medium">Category
          <select className="field mt-1.5 block w-full" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="theory">Theory</option>
            <option value="lab">Lab</option>
          </select>
        </label>
        <label className="block text-sm font-medium">Room (optional)
          <input className="field mt-1.5 block w-full" value={room} onChange={(e) => setRoom(e.target.value)} maxLength={30} placeholder="CS-3" />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={withSlot} onChange={(e) => setWithSlot(e.target.checked)} />
        Add a weekly class time, so the class opens by itself
      </label>
      {withSlot && (
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-medium">Day
            <select className="field mt-1.5 block w-full" value={day} onChange={(e) => setDay(e.target.value)}>
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Start time
            <input type="time" className="field mt-1.5 block w-full" value={time} onChange={(e) => setTime(e.target.value)} required />
          </label>
          <label className="block text-sm font-medium">Length (minutes)
            <input type="number" min={10} max={300} className="field mt-1.5 block w-full" value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
          </label>
        </div>
      )}
      {error && <p role="alert" className="text-sm font-medium text-[#b42a2a]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy} className="btn-primary">{busy ? 'Creating…' : 'Create course'}</button>
        {!startOpen && <button type="button" className="btn-secondary" onClick={() => { setOpen(false); setError(null) }}>Cancel</button>}
      </div>
    </form>
  )
}
