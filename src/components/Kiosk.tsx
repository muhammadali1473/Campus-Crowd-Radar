'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { detectFaces, loadFaceApi, openCamera } from '@/lib/face'
import { bestMatch, eyeAspectRatio, Verifier, type GalleryEntry } from '@/lib/match'
import { clock, STATUS_COLOR, type Status } from '@/lib/stats'
import { Icon, STATUS_ICON } from '@/components/Icon'

export type KioskStudent = { id: string; name: string; roll: string | null }
type Rec = { status: Status; marked_at: string; method: string }

type Props = {
  sessionId: string
  courseId: string
  courseName: string
  startsAt: string
  closed: boolean
  students: KioskStudent[]
  initial: Record<string, Rec>
}

export default function Kiosk({ sessionId, courseId, courseName, startsAt, closed: initiallyClosed, students, initial }: Props) {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const running = useRef(false)
  const gallery = useRef<GalleryEntry[]>([])
  const verifier = useRef(new Verifier(false))
  const pending = useRef(new Set<string>())
  const recordsRef = useRef<Record<string, Rec>>(initial)
  const [records, setRecords] = useState<Record<string, Rec>>(initial)
  const [closed, setClosed] = useState(initiallyClosed)
  const [camera, setCamera] = useState<'off' | 'loading' | 'on'>('off')
  const [ratio, setRatio] = useState(4 / 3)
  const [enrolled, setEnrolled] = useState<number | null>(null)
  const [requireBlink, setRequireBlink] = useState(false)
  const [banner, setBanner] = useState<{ text: string; color: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [live, setLive] = useState(false)
  const [focusId, setFocusId] = useState<string | null>(null)
  const focusRef = useRef<string | null>(null)
  const [unknown, setUnknown] = useState(false)
  const unknownRef = useRef(false)
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setRec = useCallback((id: string, rec: Rec) => {
    recordsRef.current = { ...recordsRef.current, [id]: rec }
    setRecords(recordsRef.current)
  }, [])

  const flash = useCallback((text: string, color: string) => {
    setBanner({ text, color })
    if (bannerTimer.current) clearTimeout(bannerTimer.current)
    bannerTimer.current = setTimeout(() => setBanner(null), 3500)
  }, [])

  // live roster: any device marking this class shows up here
  useEffect(() => {
    const channel = supabase
      .channel(`attendance-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `session_id=eq.${sessionId}` }, (p) => {
        const row = p.new as { student_id?: string; status?: Status; marked_at?: string; method?: string }
        if (row.student_id && row.status) setRec(row.student_id, { status: row.status, marked_at: row.marked_at ?? new Date().toISOString(), method: row.method ?? 'face' })
      })
      .subscribe((s) => setLive(s === 'SUBSCRIBED'))
    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase, sessionId, setRec])

  const stopCamera = useCallback(() => {
    running.current = false
    focusRef.current = null
    setFocusId(null)
    unknownRef.current = false
    setUnknown(false)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    setCamera('off')
  }, [])
  useEffect(() => stopCamera, [stopCamera])

  async function mark(id: string, name: string, distance: number) {
    if (pending.current.has(id)) return
    pending.current.add(id)
    const { data, error: err } = await supabase.rpc('mark_attendance', { p_session: sessionId, p_student: id, p_method: 'face', p_confidence: Number(distance.toFixed(3)) })
    if (err) setError(err.message)
    else if (data === 'present' || data === 'late') {
      setRec(id, { status: data, marked_at: new Date().toISOString(), method: 'face' })
      flash(`${name}: ${data === 'late' ? 'Late' : 'Present'}`, STATUS_COLOR[data as Status])
    }
    verifier.current.forget(id)
    pending.current.delete(id)
  }

  async function startCamera() {
    setError(null)
    setCamera('loading')
    try {
      const [f, g] = await Promise.all([loadFaceApi(), supabase.rpc('course_face_gallery', { p_course: courseId })])
      if (g.error) throw g.error
      gallery.current = (g.data ?? []).map((r: { student_id: string; full_name: string; descriptors: number[][] }) => ({ id: r.student_id, name: r.full_name, descriptors: r.descriptors }))
      setEnrolled(gallery.current.length)
      const v = video.current!
      stream.current = await openCamera(v)
      setRatio(v.videoWidth / v.videoHeight)
      verifier.current = new Verifier(requireBlink)
      running.current = true
      setCamera('on')

      const loop = async () => {
        if (!running.current) return
        const faces = await detectFaces(f, v)
        const c = overlay.current
        const ctx = c?.getContext('2d')
        if (c && ctx) {
          c.width = v.videoWidth
          c.height = v.videoHeight
          ctx.clearRect(0, 0, c.width, c.height)
          ctx.lineWidth = 4
          ctx.font = '600 22px sans-serif'
        }
        const now = Date.now()
        let seen: string | null = null
        let sawUnknown = false
        for (const face of faces) {
          const m = bestMatch(face.descriptor, gallery.current)
          if (!m) sawUnknown = true
          let color = '#b42a2a'
          let label = 'Need to register first'
          if (m) {
            const done = recordsRef.current[m.id]
            const roll = students.find((x) => x.id === m.id)?.roll
            const who = roll ? `${m.name} · ${roll}` : m.name
            if (done && done.status !== 'absent') {
              color = '#0f8a63'
              label = `${who} ✓ ${done.status}`
            } else {
              const ear = (eyeAspectRatio(face.landmarks.getLeftEye()) + eyeAspectRatio(face.landmarks.getRightEye())) / 2
              const r = verifier.current.update(m.id, ear, now)
              color = '#c98a0b'
              seen = m.id
              label = r.hits < 3 ? who : r.ok ? who : `${who}: blink`
              if (r.ok) void mark(m.id, m.name, m.distance)
            }
          }
          if (ctx) {
            const b = face.detection.box
            ctx.strokeStyle = color
            ctx.strokeRect(b.x, b.y, b.width, b.height)
            const w = ctx.measureText(label).width + 12
            ctx.fillStyle = color
            const lx = Math.max(0, Math.min(b.x, ctx.canvas.width - w))
            ctx.fillRect(lx, Math.max(0, b.y - 30), w, 30)
            ctx.fillStyle = '#fff'
            ctx.fillText(label, lx + 6, Math.max(22, b.y - 8))
          }
        }
        if (sawUnknown !== unknownRef.current) {
          unknownRef.current = sawUnknown
          setUnknown(sawUnknown)
        }
        if (seen !== focusRef.current) {
          focusRef.current = seen
          setFocusId(seen)
        }
        if (running.current) setTimeout(loop, 150)
      }
      loop()
    } catch (e) {
      stopCamera()
      setError(e instanceof Error && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow the camera in your browser.' : e instanceof Error ? e.message : 'Could not start the camera.')
    }
  }

  async function manual(id: string, status: Status) {
    const { error: err } = await supabase.rpc('mark_attendance', { p_session: sessionId, p_student: id, p_method: 'manual', p_status: status, p_note: 'Marked by teacher' })
    if (err) setError(err.message)
    else setRec(id, { status, marked_at: new Date().toISOString(), method: 'manual' })
  }

  async function closeClass() {
    if (!window.confirm('Close this class? Everyone who was not scanned will be marked absent.')) return
    stopCamera()
    const { error: err } = await supabase.rpc('close_session', { p_session: sessionId })
    if (err) {
      setError(err.message)
      return
    }
    const { data } = await supabase.from('attendance').select('student_id,status,marked_at,method').eq('session_id', sessionId)
    recordsRef.current = Object.fromEntries((data ?? []).map((r) => [r.student_id, { status: r.status as Status, marked_at: r.marked_at, method: r.method }]))
    setRecords(recordsRef.current)
    setClosed(true)
    router.refresh()
  }

  const counts = useMemo(() => {
    const v = Object.values(records)
    return { present: v.filter((r) => r.status === 'present').length, late: v.filter((r) => r.status === 'late').length, absent: v.filter((r) => r.status === 'absent').length }
  }, [records])
  const waiting = students.length - counts.present - counts.late - counts.absent

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section aria-label="Camera">
        <div className="relative overflow-hidden rounded-lg border border-rule bg-ink" style={{ aspectRatio: String(ratio) }}>
          <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-fill" />
          <canvas ref={overlay} className="absolute inset-0 h-full w-full" />
          {camera === 'off' && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-white/80">{closed ? 'This class is closed.' : 'Start the camera and ask students to step forward one at a time.'}</p>}
          {camera === 'loading' && <p className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">Loading face recognition…</p>}
          {banner && (
            <p role="status" className="absolute inset-x-0 top-0 px-4 py-3 text-center text-xl font-bold text-white" style={{ background: banner.color }}>{banner.text}</p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {!closed && camera !== 'on' && <button disabled={camera === 'loading'} onClick={startCamera} className="btn-primary"><Icon name="camera" size={16} />Start camera</button>}
          {camera === 'on' && <button onClick={stopCamera} className="btn-secondary"><Icon name="x" size={16} />Stop camera</button>}
          {!closed && <button onClick={closeClass} className="btn-danger"><Icon name="lock" size={16} />Close class</button>}
          {!closed && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={requireBlink} disabled={camera === 'on'} onChange={(e) => { setRequireBlink(e.target.checked); verifier.current.setRequireBlink(e.target.checked) }} />
              Require a blink (guards against photos)
            </label>
          )}
        </div>
        {enrolled !== null && enrolled < students.length && (
          <p className="mt-2 text-sm text-muted">{enrolled} of {students.length} students have enrolled their face. The others can be marked by hand.</p>
        )}
        {error && <p role="alert" className="mt-2 text-sm font-medium text-[#b42a2a]">{error}</p>}
      </section>

      <section aria-label="Roster">
        <h2 className="font-[family-name:var(--font-display)] text-2xl leading-tight">{courseName}</h2>
        <p className="text-sm text-muted">Started {clock(startsAt)} · {closed ? 'closed' : live ? 'live' : 'connecting'}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 text-sm font-semibold">
          <span style={{ color: STATUS_COLOR.present }}>Present {counts.present}</span>
          <span style={{ color: STATUS_COLOR.late }}>Late {counts.late}</span>
          <span style={{ color: STATUS_COLOR.absent }}>Absent {counts.absent}</span>
          {!closed && <span className="text-muted">Waiting {waiting}</span>}
        </p>
        {!closed && (unknown || students.length === 0) && (
          <div role="status" className="mt-3 rounded-xl border border-[#c98a0b] bg-white p-4 text-sm">
            <p className="font-semibold">{students.length === 0 ? 'No students on this course yet.' : 'This face is not registered yet.'}</p>
            <p className="mt-1 text-muted">Add the student and register their face on the classroom screen. It takes about 15 seconds, then they are marked automatically.</p>
            <Link href="/teacher/kiosk" className="btn-primary btn-sm mt-3">Register a student</Link>
          </div>
        )}
        <ul className="mt-3 divide-y divide-rule border-y border-rule">
          {students.map((s) => {
            const r = records[s.id]
            return (
              <li key={s.id} className={`flex items-center justify-between gap-3 px-2 py-2.5 transition-colors ${focusId === s.id && !r ? 'bg-[#fdf3dc]' : ''}`}>
                <div>
                  <p className="font-semibold leading-tight">{s.name}</p>
                  <p className="text-xs text-muted">{s.roll ?? ''}</p>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  {r ? (
                    <span className="flex items-center gap-1.5 font-medium capitalize" style={{ color: STATUS_COLOR[r.status] }}><Icon name={STATUS_ICON[r.status]} size={15} />{r.status}{r.status !== 'absent' && ` ${clock(r.marked_at)}`}{r.method === 'manual' && ' (by hand)'}</span>
                  ) : (
                    focusId === s.id ? (
                      <span className="flex items-center gap-1.5 font-semibold text-[#8a5a00]"><Icon name="scan" size={15} />{requireBlink ? 'Blink to mark' : 'Marking…'}</span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-muted"><Icon name="scan" size={15} />Not yet</span>
                    )
                  )}
                  <select aria-label={`Mark ${s.name} by hand`} value="" onChange={(e) => e.target.value && manual(s.id, e.target.value as Status)} className="card px-1 py-1 text-xs">
                    <option value="">Edit</option>
                    <option value="present">Present</option>
                    <option value="late">Late</option>
                    <option value="absent">Absent</option>
                  </select>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
