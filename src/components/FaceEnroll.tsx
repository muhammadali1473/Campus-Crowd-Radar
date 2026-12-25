'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { detectFaces, loadFaceApi, openCamera } from '@/lib/face'

const PROMPTS = ['Look straight at the camera', 'Turn your head a little to the left', 'Turn your head a little to the right']

export default function FaceEnroll() {
  const router = useRouter()
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const samples = useRef<number[][]>([])
  const [consent, setConsent] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'loading' | 'scanning' | 'saving' | 'done'>('idle')
  const [step, setStep] = useState(0)
  const [hint, setHint] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      stream.current?.getTracks().forEach((t) => t.stop())
    },
    [],
  )

  async function start() {
    setError(null)
    setPhase('loading')
    try {
      const f = await loadFaceApi()
      const v = video.current!
      stream.current = await openCamera(v)
      samples.current = []
      setStep(0)
      setPhase('scanning')
      let lastTake = 0
      const loop = async () => {
        if (!stream.current) return
        const faces = await detectFaces(f, v)
        if (faces.length === 0) setHint('No face found. Move closer and face the camera.')
        else if (faces.length > 1) setHint('Only one person should be in front of the camera.')
        else if (faces[0].detection.box.width / v.videoWidth < 0.2) setHint('Come a little closer.')
        else {
          setHint('')
          if (Date.now() - lastTake > 1500) {
            lastTake = Date.now()
            samples.current.push(Array.from(faces[0].descriptor))
            setStep(samples.current.length)
            if (samples.current.length >= PROMPTS.length) {
              await save()
              return
            }
          }
        }
        timer.current = setTimeout(loop, 300)
      }
      loop()
    } catch (e) {
      setPhase('idle')
      setError(e instanceof Error && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow the camera in your browser and try again.' : 'Could not start the camera. Try another browser or device.')
    }
  }

  async function save() {
    setPhase('saving')
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    const supabase = createClient()
    const { data } = await supabase.auth.getUser()
    if (!data.user) {
      setError('Please sign in again.')
      setPhase('idle')
      return
    }
    const now = new Date().toISOString()
    const { error: err } = await supabase.from('face_templates').upsert({ student_id: data.user.id, descriptors: samples.current, consent_at: now, updated_at: now })
    if (err) {
      setError(err.message)
      setPhase('idle')
      return
    }
    setPhase('done')
    router.push('/student')
    router.refresh()
  }

  const active = phase === 'loading' || phase === 'scanning' || phase === 'saving'
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-md border border-rule bg-ink" style={{ aspectRatio: '4 / 3' }}>
        <video ref={video} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        {!active && phase !== 'done' && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-white/80">The camera will appear here</p>}
        {phase === 'scanning' && (
          <p className="absolute inset-x-0 bottom-0 bg-black/60 px-4 py-3 text-center font-medium text-white" role="status">
            {hint || `${PROMPTS[Math.min(step, PROMPTS.length - 1)]} (${step}/${PROMPTS.length})`}
          </p>
        )}
        {phase === 'loading' && <p className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">Loading face recognition…</p>}
        {phase === 'saving' && <p className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">Saving…</p>}
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 h-4 w-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={active} />
        <span>I agree to let this app turn my face into a list of numbers to mark my attendance. The photo is not saved. I can delete this data at any time.</span>
      </label>
      {error && <p role="alert" className="text-sm font-medium text-[#c8301f]">{error}</p>}
      <button disabled={!consent || active} onClick={start} className="rounded-md bg-ink px-5 py-2.5 font-semibold text-white hover:bg-[#24366a] disabled:opacity-40">
        {active ? 'Scanning…' : 'Start scan'}
      </button>
    </div>
  )
}
