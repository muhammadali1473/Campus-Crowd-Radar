'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { detectFaces, loadFaceApi, openCamera } from '@/lib/face'
import { bestMatch, eyeAspectRatio, Verifier, type GalleryEntry } from '@/lib/match'
import { beep, unlockSound } from '@/lib/sound'
import { clock, STATUS_COLOR, type Status } from '@/lib/stats'
import { Icon, STATUS_ICON } from '@/components/Icon'

type Rec = { status: Status; marked_at: string; method: string }
type Student = { id: string; name: string; roll: string | null; code: string | null }
type OpenSession = { id: string; course_id: string; starts_at: string; ends_at: string; name: string; kind: string; room: string | null }
type Course = { id: string; name: string }
type Banner = { title: string; sub: string; color: string }

// "Courses: IS · WD" for a person, or '' when we do not know any
function coursesText(map: Record<string, string[]>, id: string): string {
  const list = [...(map[id] ?? [])].sort()
  return list.length ? `Courses: ${list.join(' · ')}` : ''
}

const SAMPLES = 3
const PROMPTS = ['Look straight at the camera', 'Turn your head a little to the left', 'Turn your head a little to the right']

export default function AutoKiosk({ defaultBlink = true }: { defaultBlink?: boolean }) {
  const supabase = useMemo(() => createClient(), [])
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const wake = useRef<{ release: () => Promise<void> } | null>(null)
  const running = useRef(false)
  const wanted = useRef(false)
  const verifier = useRef(new Verifier(true))
  const gallery = useRef<GalleryEntry[]>([])
  const cooldown = useRef(new Map<string, number>())
  const unknownSince = useRef<number | null>(null)
  const lastUnknownSeen = useRef(0)
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [sessions, setSessions] = useState<OpenSession[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [roster, setRoster] = useState<Student[]>([])
  const [records, setRecords] = useState<Record<string, Rec>>({})
  const [camera, setCamera] = useState<'off' | 'loading' | 'on'>('off')
  const [requireBlink, setRequireBlink] = useState(defaultBlink)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [live, setLive] = useState(false)

  // registration
  const [courses, setCourses] = useState<Course[]>([])
  const [regCourse, setRegCourse] = useState('')
  const [regStudents, setRegStudents] = useState<(Student & { face: boolean })[]>([])
  const [regStudent, setRegStudent] = useState('')
  const [consent, setConsent] = useState(false)
  const [newName, setNewName] = useState('')
  const [newRoll, setNewRoll] = useState('')
  const [regStatus, setRegStatus] = useState<{ step: number; hint: string } | null>(null)
  const [regMessage, setRegMessage] = useState<string | null>(null)

  const activeRef = useRef(activeId)
  const rosterRef = useRef<Student[]>([])
  const [codeInput, setCodeInput] = useState('')
  const [walkOpen, setWalkOpen] = useState(false)
  const [walkName, setWalkName] = useState('')
  const [walkRoll, setWalkRoll] = useState('')
  const [walkConsent, setWalkConsent] = useState(false)
  const recordsRef = useRef(records)
  const regRef = useRef<{ student: string; samples: number[][]; last: number; walkin?: { name: string; roll: string } } | null>(null)
  const walkSnooze = useRef(0)
  const courseMap = useRef<Record<string, string[]>>({})
  const [courseState, setCourseState] = useState<Record<string, string[]>>({})
  const notInSince = useRef<{ id: string; at: number } | null>(null)
  const notInSeen = useRef(0)
  const [notIn, setNotIn] = useState<{ id: string; name: string } | null>(null)
  const [notInMsg, setNotInMsg] = useState<string | null>(null)
  const active = sessions.find((s) => s.id === activeId) ?? null

  useEffect(() => {
    activeRef.current = activeId
    rosterRef.current = active ? roster : []
    recordsRef.current = records
  })

  const flash = useCallback((b: Banner) => {
    setBanner(b)
    if (bannerTimer.current) clearTimeout(bannerTimer.current)
    bannerTimer.current = setTimeout(() => setBanner(null), 3200)
  }, [])

  const setRec = useCallback((id: string, rec: Rec) => {
    recordsRef.current = { ...recordsRef.current, [id]: rec }
    setRecords(recordsRef.current)
  }, [])

  // ---- timetable sync: opens the class that is due, closes the ones that ended
  const sync = useCallback(async () => {
    await supabase.rpc('sync_sessions')
    const { data } = await supabase.from('class_sessions').select('id,course_id,starts_at,ends_at,courses(name,kind,room)').eq('status', 'open').order('starts_at', { ascending: false })
    const list: OpenSession[] = (data ?? []).map((s) => ({ id: s.id, course_id: s.course_id, starts_at: s.starts_at, ends_at: s.ends_at, name: (s.courses as unknown as { name: string })?.name ?? 'Class', kind: (s.courses as unknown as { kind: string })?.kind ?? 'theory', room: (s.courses as unknown as { room: string | null })?.room ?? null }))
    setSessions(list)
    setActiveId((cur) => (cur && list.some((s) => s.id === cur) ? cur : list[0]?.id ?? null))
  }, [supabase])

  // every face this teacher's camera should know, whether or not a class is running right now
  const loadGallery = useCallback(async () => {
    const g = await supabase.rpc('my_face_gallery')
    if (g.error) return
    gallery.current = (g.data ?? []).map((x: { student_id: string; full_name: string; descriptors: number[][] }) => ({ id: x.student_id, name: x.full_name, descriptors: x.descriptors }))
    // which courses each person is registered in (row-level security limits this to this teacher's courses)
    const e = await supabase.from('enrollments').select('student_id, courses(code)').limit(2000)
    const map: Record<string, string[]> = {}
    for (const row of (e.data ?? []) as unknown as { student_id: string; courses: { code: string } | null }[]) {
      if (row.courses?.code) (map[row.student_id] ??= []).push(row.courses.code)
    }
    courseMap.current = map
    setCourseState(map)
  }, [supabase])



  useEffect(() => {
    const first = setTimeout(sync, 0)
    const t = setInterval(sync, 60000)
    return () => {
      clearTimeout(first)
      clearInterval(t)
    }
  }, [sync])

  // courses I can register students in
  useEffect(() => {
    const load = () =>
      supabase.from('courses').select('id,name').order('name').then(({ data }) => {
        if (!data?.length) return
        setCourses(data)
        setRegCourse((c) => c || data[0].id)
      })
    void load()
    const firstGallery = setTimeout(() => void loadGallery(), 0)
    // straight after signing in the first requests can run before the session is ready: ask again once it is
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) return
      void load()
      void sync()
      void loadGallery()
    })
    return () => {
      clearTimeout(firstGallery)
      sub.subscription.unsubscribe()
    }
  }, [supabase, sync, loadGallery])

  // load roster, records and face gallery for the running class
  useEffect(() => {
    if (!active) {
      recordsRef.current = {}
      return
    }
    let cancelled = false
    ;(async () => {
      const [r, a] = await Promise.all([
        supabase.from('enrollments').select('profiles(id,full_name,roll_no,student_code)').eq('course_id', active.course_id),
        supabase.from('attendance').select('student_id,status,marked_at,method').eq('session_id', active.id),
      ])
      if (cancelled) return
      setRoster(
        (r.data ?? [])
          .flatMap((x) => (x.profiles ? [x.profiles as unknown as { id: string; full_name: string; roll_no: string | null; student_code: string | null }] : []))
          .map((p) => ({ id: p.id, name: p.full_name, roll: p.roll_no, code: p.student_code }))
          .sort((x, y) => x.name.localeCompare(y.name)),
      )
      recordsRef.current = Object.fromEntries((a.data ?? []).map((x) => [x.student_id, { status: x.status as Status, marked_at: x.marked_at, method: x.method }]))
      setRecords(recordsRef.current)
    })()
    return () => {
      cancelled = true
    }
  }, [supabase, active])

  // live roster
  useEffect(() => {
    if (!activeId) return
    const channel = supabase
      .channel(`auto-${activeId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `session_id=eq.${activeId}` }, (p) => {
        const row = p.new as { student_id?: string; status?: Status; marked_at?: string; method?: string }
        if (row.student_id && row.status) setRec(row.student_id, { status: row.status, marked_at: row.marked_at ?? new Date().toISOString(), method: row.method ?? 'face' })
      })
      .subscribe((s) => setLive(s === 'SUBSCRIBED'))
    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase, activeId, setRec])

  // students of the course chosen for registration, and who already has a face
  const loadRegStudents = useCallback(
    async (courseId: string) => {
      if (!courseId) return setRegStudents([])
      const [r, g] = await Promise.all([
        supabase.from('enrollments').select('profiles(id,full_name,roll_no,student_code)').eq('course_id', courseId),
        supabase.rpc('course_face_gallery', { p_course: courseId }),
      ])
      const withFace = new Set((g.data ?? []).map((x: { student_id: string }) => x.student_id))
      setRegStudents(
        (r.data ?? [])
          .flatMap((x) => (x.profiles ? [x.profiles as unknown as { id: string; full_name: string; roll_no: string | null; student_code: string | null }] : []))
          .map((p) => ({ id: p.id, name: p.full_name, roll: p.roll_no, code: p.student_code, face: withFace.has(p.id) }))
          .sort((x, y) => Number(x.face) - Number(y.face) || x.name.localeCompare(y.name)),
      )
    },
    [supabase],
  )
  useEffect(() => {
    const t = setTimeout(() => void loadRegStudents(regCourse), 0)
    return () => clearTimeout(t)
  }, [regCourse, loadRegStudents])

  // ---- camera
  const stopCamera = useCallback(() => {
    wanted.current = false
    running.current = false
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    void wake.current?.release().catch(() => {})
    wake.current = null
    setCamera('off')
  }, [])
  useEffect(() => stopCamera, [stopCamera])

  async function mark(id: string, name: string, distance: number) {
    const sessionId = activeRef.current
    if (!sessionId) return
    const { data, error: err } = await supabase.rpc('mark_attendance', { p_session: sessionId, p_student: id, p_method: 'face', p_confidence: Number(distance.toFixed(3)) })
    if (err) {
      setError(err.message)
      return
    }
    if (data === 'present' || data === 'late') {
      setRec(id, { status: data, marked_at: new Date().toISOString(), method: 'face' })
      const st = rosterRef.current.find((x) => x.id === id)
      flash({ title: `Welcome, ${name}`, sub: [st?.roll, st?.code, data === 'late' ? 'Marked late' : 'Marked present', coursesText(courseMap.current, id)].filter(Boolean).join(' · '), color: STATUS_COLOR[data as Status] })
      if (data === 'late') beep.late()
      else beep.ok()
    }
  }

  async function submitRegistration(studentId: string, samples: number[][]) {
    const res = await fetch('/api/faces/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ studentId, descriptors: samples, consent: true }) })
    const body = await res.json().catch(() => ({}))
    regRef.current = null
    setRegStatus(null)
    if (res.ok) {
      const name = regStudents.find((s) => s.id === studentId)?.name ?? 'Student'
      setRegMessage(`${name} is registered. From now on the camera recognises them.`)
      flash({ title: 'Registered', sub: name, color: STATUS_COLOR.present })
      beep.ok()
      setConsent(false)
      await loadRegStudents(regCourse)
      await loadGallery()
    } else {
      setRegMessage(body.error ?? 'Could not register this student.')
      beep.fail()
    }
  }

  // A face the camera has never seen: save the person with the name they type, give them a code, enrol them
  // in this course, store their face and mark them present. Next time they are recognised by themselves.
  async function submitWalkin(w: { name: string; roll: string }, samples: number[][]) {
    const courseId = active?.course_id ?? regCourse
    const res = await fetch('/api/faces/walkin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fullName: w.name, rollNo: w.roll, courseId, descriptors: samples, consent: true }) })
    const body = await res.json().catch(() => ({}))
    regRef.current = null
    setRegStatus(null)
    walkSnooze.current = Date.now() + 10000
    if (!res.ok) {
      flash({ title: 'Not registered', sub: body.error ?? 'Please try again.', color: STATUS_COLOR.absent })
      setRegMessage(body.error ?? 'Could not register.')
      beep.fail()
      return
    }
    const st = body.student as { id: string; name: string; roll: string | null; code: string | null }
    setWalkOpen(false)
    setWalkName('')
    setWalkRoll('')
    setWalkConsent(false)
    unknownSince.current = null
    await loadGallery()
    if (active && courseId === active.course_id) {
      setRoster((x) => [...x, { id: st.id, name: st.name, roll: st.roll, code: st.code }])
      const m = await supabase.rpc('mark_attendance', { p_session: active.id, p_student: st.id, p_method: 'face', p_confidence: 0 })
      if (m.data === 'present' || m.data === 'late') setRec(st.id, { status: m.data as Status, marked_at: new Date().toISOString(), method: 'face' })
    }
    flash({ title: `Welcome, ${st.name}`, sub: [st.roll, st.code, active ? 'Registered and marked present' : 'Registered', coursesText(courseMap.current, st.id)].filter(Boolean).join(' · '), color: STATUS_COLOR.present })
    beep.ok()
    await loadRegStudents(regCourse)
  }

  function startWalkin() {
    if (walkName.trim().length < 2 || !/^[A-Za-z0-9-]{3,30}$/.test(walkRoll.trim()) || !walkConsent) return
    setRegMessage(null)
    regRef.current = { student: '', samples: [], last: 0, walkin: { name: walkName.trim(), roll: walkRoll.trim() } }
    setRegStatus({ step: 0, hint: '' })
  }

  async function startCamera() {
    unlockSound()
    setError(null)
    wanted.current = true
    setCamera('loading')
    try {
      const f = await loadFaceApi()
      const v = video.current!
      stream.current = await openCamera(v)
      stream.current.getVideoTracks()[0]?.addEventListener('ended', () => {
        running.current = false
        setCamera('off')
        if (wanted.current) setTimeout(() => wanted.current && startCamera(), 5000)
      })
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
        wake.current = (await nav.wakeLock?.request('screen')) ?? null
      } catch {
        /* wake lock is optional */
      }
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
        const reg = regRef.current

        if (reg) {
          // registration: take samples of the single face in front of the camera
          if (faces.length === 0) setRegStatus({ step: reg.samples.length, hint: 'No face found. Move closer and face the camera.' })
          else if (faces.length > 1) setRegStatus({ step: reg.samples.length, hint: 'Only one person should be in front of the camera.' })
          else if (faces[0].detection.box.width / v.videoWidth < 0.2) setRegStatus({ step: reg.samples.length, hint: 'Come a little closer.' })
          else {
            setRegStatus({ step: reg.samples.length, hint: '' })
            if (now - reg.last > 1500) {
              reg.last = now
              reg.samples.push(Array.from(faces[0].descriptor))
              setRegStatus({ step: reg.samples.length, hint: '' })
              if (reg.samples.length >= SAMPLES) {
                const done = { ...reg }
                regRef.current = null
                if (done.walkin) await submitWalkin(done.walkin, done.samples)
                else await submitRegistration(done.student, done.samples)
              }
            }
          }
          if (ctx) for (const face of faces) {
            const b = face.detection.box
            ctx.strokeStyle = '#c4a068'
            ctx.strokeRect(b.x, b.y, b.width, b.height)
          }
        } else {
          let sawUnknown = false
          let notInCandidate: { id: string; name: string } | null = null
          for (const face of faces) {
            const m = bestMatch(face.descriptor, gallery.current)
            let color = '#b42a2a'
            let label = 'Not recognised'
            if (!m) sawUnknown = true
            else {
              const st = rosterRef.current.find((x) => x.id === m.id)
              const who = st?.roll ? `${m.name} · ${st.roll}` : m.name
              const done = recordsRef.current[m.id]
              if (!activeRef.current) {
                color = '#c4a068'
                label = who
              } else if (!st) {
                color = '#c4a068'
                label = `${m.name}: not in this class`
                notInCandidate = { id: m.id, name: m.name }
              } else if (done && done.status !== 'absent') {
                color = '#0f8a63'
                label = `${who} ✓`
              } else {
                const ear = (eyeAspectRatio(face.landmarks.getLeftEye()) + eyeAspectRatio(face.landmarks.getRightEye())) / 2
                const r = verifier.current.update(m.id, ear, now)
                color = '#c98a0b'
                label = r.hits >= 3 && !r.ok ? `${who}: blink once` : who
                if (r.ok && (cooldown.current.get(m.id) ?? 0) < now) {
                  cooldown.current.set(m.id, now + 8000)
                  verifier.current.forget(m.id)
                  void mark(m.id, m.name, m.distance)
                }
              }
            }
            if (ctx) {
              const b = face.detection.box
              ctx.strokeStyle = color
              ctx.strokeRect(b.x, b.y, b.width, b.height)
              const w = ctx.measureText(label).width + 12
              ctx.fillStyle = color
              ctx.fillRect(b.x, Math.max(0, b.y - 30), w, 30)
              ctx.fillStyle = '#fff'
              ctx.fillText(label, b.x + 6, Math.max(22, b.y - 8))
            }
          }
          if (notInCandidate) {
            notInSeen.current = now
            if (notInSince.current?.id !== notInCandidate.id) notInSince.current = { id: notInCandidate.id, at: now }
            else if (now - notInSince.current.at > 1500) setNotIn((cur) => (cur?.id === notInCandidate!.id ? cur : notInCandidate))
          } else if (now - notInSeen.current > 3000) {
            notInSince.current = null
            setNotIn(null)
          }
          if (sawUnknown) {
            lastUnknownSeen.current = now
            unknownSince.current ??= now
            if (now - unknownSince.current > 2500) {
              if (now > walkSnooze.current) setWalkOpen(true)
            }
          } else if (now - lastUnknownSeen.current > 3000) {
            unknownSince.current = null
          }
        }
        if (running.current) setTimeout(loop, 150)
      }
      void loop()
    } catch (e) {
      stopCamera()
      setError(e instanceof Error && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow the camera in your browser.' : e instanceof Error ? e.message : 'Could not start the camera.')
    }
  }

  // keep the screen awake again after the tab was hidden
  useEffect(() => {
    const onVisible = async () => {
      if (document.visibilityState !== 'visible' || !running.current || wake.current) return
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
        wake.current = (await nav.wakeLock?.request('screen')) ?? null
      } catch {
        /* optional */
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // no timetable slot right now? start the chosen course by hand
  async function startNow() {
    if (!regCourse) return
    setError(null)
    const { error: err } = await supabase.from('class_sessions').insert({ course_id: regCourse })
    if (err) return setError(err.message)
    await sync()
  }

  // a person the camera knows, standing in a class they are not registered for: register them once for it
  async function enrolHere(personId: string) {
    if (!active) return
    setNotInMsg(null)
    const res = await fetch('/api/enrollments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ studentId: personId, courseId: active.course_id }) })
    const body = await res.json().catch(() => ({}))
    if (!res.ok && res.status !== 409) {
      setNotInMsg(body.error ?? 'Could not add them.')
      beep.fail()
      return
    }
    const { data: p } = await supabase.from('profiles').select('id,full_name,roll_no,student_code').eq('id', personId).maybeSingle()
    if (p) setRoster((x) => (x.some((y) => y.id === p.id) ? x : [...x, { id: p.id, name: p.full_name, roll: p.roll_no, code: p.student_code }]))
    await loadGallery()
    setNotIn(null)
    notInSince.current = null
    flash({ title: res.ok ? 'Added to this course' : 'Already registered', sub: `${p?.full_name ?? 'Student'} · ${active.name}`, color: STATUS_COLOR.present })
    beep.ok()
  }

  async function markByCode() {
    const v = codeInput.trim().toLowerCase()
    if (!v || !activeId) return
    const st = rosterRef.current.find((x) => x.code?.toLowerCase() === v || x.roll?.toLowerCase() === v)
    if (!st) {
      flash({ title: 'Code not found', sub: 'Check the student code or roll number', color: STATUS_COLOR.absent })
      beep.fail()
      return
    }
    const { error: err } = await supabase.rpc('mark_attendance', { p_session: activeId, p_student: st.id, p_method: 'manual', p_status: 'present', p_note: 'Marked by code' })
    if (err) return setError(err.message)
    setRec(st.id, { status: 'present', marked_at: new Date().toISOString(), method: 'manual' })
    flash({ title: `Welcome, ${st.name}`, sub: [st.roll, st.code, 'Marked present by code', coursesText(courseMap.current, st.id)].filter(Boolean).join(' · '), color: STATUS_COLOR.present })
    beep.ok()
    setCodeInput('')
  }

  function beginRegistration() {
    if (!regStudent || !consent) return
    setRegMessage(null)
    regRef.current = { student: regStudent, samples: [], last: 0 }
    setRegStatus({ step: 0, hint: '' })
  }

  async function addStudent() {
    setRegMessage(null)
    const res = await fetch('/api/students', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fullName: newName, rollNo: newRoll, courseId: regCourse }) })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) return setRegMessage(body.error ?? 'Could not add the student.')
    setNewName('')
    setNewRoll('')
    await loadRegStudents(regCourse)
    setRegStudent(body.student.id)
    setRegMessage(`${body.student.name} was added. Tick the consent box and scan their face.`)
    if (active && active.course_id === regCourse) setRoster((r) => [...r, { id: body.student.id, name: body.student.name, roll: body.student.roll, code: null }])
  }

  const shownRecords = useMemo<Record<string, Rec>>(() => (active ? records : {}), [active, records])
  const shownRoster = useMemo<Student[]>(() => (active ? roster : []), [active, roster])
  const counts = useMemo(() => {
    const v = Object.values(shownRecords)
    return { present: v.filter((r) => r.status === 'present').length, late: v.filter((r) => r.status === 'late').length, absent: v.filter((r) => r.status === 'absent').length }
  }, [shownRecords])
  const waiting = shownRoster.length - counts.present - counts.late - counts.absent
  const registering = regStatus !== null
  const input = 'w-full rounded-lg border border-rule bg-white px-2.5 py-2 text-sm focus:border-brass focus:outline-none'

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <section aria-label="Camera">
        <div className="relative overflow-hidden rounded-[14px] border border-rule bg-midnight" style={{ aspectRatio: '4 / 3' }}>
          <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-fill" />
          <canvas ref={overlay} className="absolute inset-0 h-full w-full" />
          {camera === 'off' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center text-white/85">
              <p className="max-w-sm">{error ?? 'Start the classroom screen once. After that it recognises students and runs the class by itself.'}</p>
              <button onClick={startCamera} className="inline-flex items-center gap-2 rounded-[10px] bg-[#c4a068] px-5 py-3 font-semibold text-midnight hover:bg-[#d2b27d]"><Icon name="camera" size={18} />Start classroom screen</button>
            </div>
          )}
          {camera === 'loading' && <p className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">Loading face recognition…</p>}
          {camera === 'on' && !active && !registering && <p className="absolute inset-x-0 bottom-0 bg-black/60 px-4 py-3 text-center text-white">No class is running. The next one opens automatically at its start time.</p>}
          {registering && (
            <p role="status" className="absolute inset-x-0 bottom-0 bg-black/70 px-4 py-3 text-center font-medium text-white">
              {regStatus.hint || `${PROMPTS[Math.min(regStatus.step, SAMPLES - 1)]} (${regStatus.step}/${SAMPLES})`}
            </p>
          )}
          {banner && (
            <div role="status" className="absolute inset-x-0 top-0 px-4 py-4 text-center text-white" style={{ background: banner.color }}>
              <p className="font-[family-name:var(--font-display)] text-4xl leading-none">{banner.title}</p>
              <p className="mt-1 text-sm font-medium opacity-90">{banner.sub}</p>
            </div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          {camera === 'on' && <button onClick={stopCamera} className="flex items-center gap-2 rounded-lg border border-rule bg-white px-4 py-2 font-semibold hover:border-ink"><Icon name="x" size={16} />Stop</button>}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={requireBlink} disabled={camera === 'on'} onChange={(e) => setRequireBlink(e.target.checked)} />
            Require a blink (guards against photos)
          </label>
        </div>
        {notIn && active && !registering && camera === 'on' && (
          <div className="card mt-3 space-y-2 border-brass p-4" role="dialog" aria-label="Not on this course">
            <p className="font-[family-name:var(--font-display)] text-3xl leading-tight">{notIn.name} is not in {active.name}</p>
            <p className="text-sm text-muted">{coursesText(courseState, notIn.id) || 'Registered in other courses'}. Register them for this course too? Each course can hold a person only once.</p>
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => void enrolHere(notIn.id)} className="btn-primary px-4 py-2 text-sm"><Icon name="plus" size={15} />Add to {active.name}</button>
              <button onClick={() => { notInSince.current = null; notInSeen.current = Date.now() + 20000; setNotIn(null) }} className="text-sm font-semibold underline decoration-brass underline-offset-4">Not now</button>
            </div>
            {notInMsg && <p role="status" className="text-sm font-medium text-[#b42a2a]">{notInMsg}</p>}
          </div>
        )}
        {walkOpen && !registering && camera === 'on' && (
          <div className="card mt-3 space-y-3 border-brass p-4" role="dialog" aria-label="New face">
            <p className="font-[family-name:var(--font-display)] text-3xl leading-tight">New face. Who are you?</p>
            <p className="text-sm text-muted">Type your name once. The camera will remember you, give you a unique code, add you to all of this teacher&apos;s classes, and mark you present. From the next class you are marked automatically.</p>
            {!active && (
              <div className="rounded-lg border border-[#c98a0b] bg-white p-3 text-sm">
                <p className="font-medium">No class is running, so you won&apos;t be marked present yet.</p>
                <p className="mt-1 text-muted">Start the class first, then register, and you are marked present straight away.</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <select aria-label="Course to start" className={`${input} w-auto`} value={regCourse} onChange={(e) => setRegCourse(e.target.value)}>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button type="button" onClick={startNow} className="btn-primary px-3 py-2 text-sm"><Icon name="play" size={14} />Start class now</button>
                </div>
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <input className={input} placeholder="Full name" aria-label="Full name" value={walkName} onChange={(e) => setWalkName(e.target.value)} />
              <input className={input} placeholder="Roll number, e.g. 24MDB-CS612" aria-label="Roll number" value={walkRoll} onChange={(e) => setWalkRoll(e.target.value)} />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={walkConsent} onChange={(e) => setWalkConsent(e.target.checked)} />
              <span>I agree to have my face turned into numbers for attendance. No photo is saved.</span>
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button disabled={walkName.trim().length < 2 || !/^[A-Za-z0-9-]{3,30}$/.test(walkRoll.trim()) || !walkConsent || (!active && !regCourse)} onClick={startWalkin} className="btn-primary px-4 py-2 text-sm"><Icon name="scan" size={16} />{active ? 'Register and mark me present' : 'Register only (not marked present)'}</button>
              <button onClick={() => { walkSnooze.current = Date.now() + 30000; setWalkOpen(false) }} className="text-sm font-semibold underline decoration-brass underline-offset-4">Not now</button>
            </div>
            {regMessage && <p role="status" className="text-sm font-medium text-[#b42a2a]">{regMessage}</p>}
          </div>
        )}
        {error && camera !== 'off' && <p role="alert" className="mt-2 text-sm font-medium text-[#b42a2a]">{error}</p>}
      </section>

      <section aria-label="Class and registration" className="space-y-5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-4xl leading-tight">{active ? active.name : 'Waiting for a class'}</h2>
          <p className="text-sm text-muted">
            {active ? `${active.kind === 'lab' ? 'Lab' : 'Theory'}${active.room ? ` · Room ${active.room}` : ''} · ${clock(active.starts_at)} to ${clock(active.ends_at)} · ${live ? 'live' : 'connecting'}` : 'Classes open and close by themselves from the timetable.'}
          </p>
          {!active && courses.length > 0 && (
            <button onClick={startNow} className="btn-primary mt-3 px-4 py-2 text-sm"><Icon name="play" size={14} />Start {courses.find((c) => c.id === regCourse)?.name ?? 'class'} now</button>
          )}
          {sessions.length > 1 && (
            <select aria-label="Choose the class" value={activeId ?? ''} onChange={(e) => setActiveId(e.target.value)} className={`${input} mt-2`}>
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          {active && (
            <p className="mt-2 flex flex-wrap gap-x-4 text-sm font-semibold">
              <span style={{ color: STATUS_COLOR.present }}>Present {counts.present}</span>
              <span style={{ color: STATUS_COLOR.late }}>Late {counts.late}</span>
              <span style={{ color: STATUS_COLOR.absent }}>Absent {counts.absent}</span>
              <span className="text-muted">Waiting {waiting}</span>
            </p>
          )}
          {active && (
            <ul className="mt-3 max-h-64 divide-y divide-rule overflow-y-auto border-y border-rule">
              {shownRoster.map((s) => {
                const r = shownRecords[s.id]
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span><span className="font-semibold">{s.name}</span><span className="block text-xs text-muted">{[s.roll, s.code].filter(Boolean).join(' · ')}</span></span>
                    {r ? (
                      <span className="flex items-center gap-1.5 font-medium capitalize" style={{ color: STATUS_COLOR[r.status] }}><Icon name={STATUS_ICON[r.status]} size={15} />{r.status}{r.status !== 'absent' && ` ${clock(r.marked_at)}`}</span>
                    ) : (
                      <span className="text-muted">Not yet</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {active && (
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void markByCode() }}>
              <input aria-label="Student code or roll number" className={input} placeholder="Face not working? Type the student code or roll no" value={codeInput} onChange={(e) => setCodeInput(e.target.value)} />
              <button className="btn-primary px-3 py-2 text-sm" disabled={!codeInput.trim()}>Mark</button>
            </form>
          )}
        </div>

        <div className="card space-y-3 p-4">
          <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-2xl"><Icon name="scan" size={18} className="text-brass" />Register a student</h3>
          <p className="text-sm text-muted">Done once. After this the camera recognises them automatically.</p>
          <label className="block text-sm font-medium">Course
            <select className={`${input} mt-1`} value={regCourse} onChange={(e) => { setRegCourse(e.target.value); setRegStudent('') }}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Student
            <select className={`${input} mt-1`} value={regStudent} onChange={(e) => setRegStudent(e.target.value)}>
              <option value="">Choose a student…</option>
              {regStudents.map((s) => <option key={s.id} value={s.id}>{s.name}{s.roll ? ` (${s.roll})` : ''}{s.face ? ' · registered' : ''}</option>)}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>The student agrees to have their face turned into numbers for attendance. No photo is saved.</span>
          </label>
          <button disabled={camera !== 'on' || !regStudent || !consent || registering} onClick={beginRegistration} className="btn-primary px-4 py-2 text-sm">
            <Icon name="scan" size={16} />{registering ? 'Scanning…' : 'Scan face'}
          </button>
          {camera !== 'on' && <p className="text-xs text-muted">Start the classroom screen first.</p>}
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">Student not on the list? Add them</summary>
            <div className="mt-2 grid gap-2">
              <input className={input} placeholder="Full name" value={newName} onChange={(e) => setNewName(e.target.value)} />
              <input className={input} placeholder="Roll number, e.g. 24MDB-CS612" value={newRoll} onChange={(e) => setNewRoll(e.target.value)} />
              <button disabled={!newName || !newRoll || !regCourse} onClick={addStudent} className="flex items-center justify-center gap-2 rounded-lg border border-ink px-3 py-2 font-semibold hover:bg-ink hover:text-white disabled:opacity-40"><Icon name="plus" size={15} />Add to this course</button>
            </div>
          </details>
          {regMessage && <p role="status" className="text-sm font-medium">{regMessage}</p>}
        </div>
      </section>
    </div>
  )
}
