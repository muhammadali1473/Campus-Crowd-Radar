'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Icon, Logo } from '@/components/Icon'
import { STUDENT_PORTAL } from '@/lib/features'

function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const [mode, setMode] = useState<'signin' | 'signup'>(STUDENT_PORTAL && params.get('mode') === 'signup' ? 'signup' : 'signin')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    if (mode === 'signup') {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password, fullName }),
      })
      if (!res.ok) {
        setError((await res.json()).error ?? 'Sign up failed')
        setLoading(false)
        return
      }
    }
    const { error: err } = await createClient().auth.signInWithPassword({ email, password })
    if (err) {
      setError(err.message)
      setLoading(false)
      return
    }
    const next = params.get('next')
    router.push(next && next.startsWith('/') && !next.startsWith('//') ? next : '/')
    router.refresh()
  }

  const input = 'mt-1.5 w-full rounded-[10px] border border-rule bg-white px-3.5 py-2.5 text-ink focus:border-brass focus:outline-none'
  return (
    <div className="card grid w-full max-w-3xl overflow-hidden md:grid-cols-[1fr_1.1fr]">
      <div className="hidden flex-col justify-between bg-midnight p-8 text-[#f5f6f8] md:flex">
        <Logo size={44} />
        <div>
          <p className="font-[family-name:var(--font-display)] text-4xl leading-tight">Look at the camera. You are present.</p>
          <p className="mt-3 text-sm leading-relaxed text-[#b8c2d3]">Attendance for UET Mardan classes, taken by the teacher&apos;s camera. No roll calls or sign-in sheets.</p>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4 p-7 md:p-9">
        <h1 className="font-[family-name:var(--font-display)] text-4xl leading-none">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h1>
        {mode === 'signup' && (
          <label className="block text-sm font-medium">Full name
            <input className={input} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </label>
        )}
        <label className="block text-sm font-medium">Email
          <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="block text-sm font-medium">Password
          <input className={input} type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p role="alert" className="text-sm font-medium text-[#b42a2a]">{error}</p>}
        <button disabled={loading} className="btn-primary w-full justify-center py-2.5">
          {loading ? 'Please wait' : mode === 'signin' ? 'Sign in' : 'Create account'}
          {!loading && <Icon name="arrow" size={16} />}
        </button>
        {STUDENT_PORTAL && (
          <button type="button" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')} className="w-full text-sm font-semibold underline decoration-brass underline-offset-4">
            {mode === 'signin' ? 'New student? Create an account' : 'Already registered? Sign in'}
          </button>
        )}
        <p className="text-center text-xs text-muted">Accounts are issued by the department administrator.</p>
        <Link href="/" className="block text-center text-sm text-muted hover:text-ink">Back to home</Link>
      </form>
    </div>
  )
}

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-8">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  )
}
