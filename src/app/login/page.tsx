'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const [mode, setMode] = useState<'signin' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'signin')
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

  const input = 'mt-1 w-full rounded-md border border-rule bg-white px-3 py-2 text-ink'
  return (
    <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-md border border-rule bg-white p-6">
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold">{mode === 'signin' ? 'Sign in' : 'Create student account'}</h1>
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
      {error && <p role="alert" className="text-sm font-medium text-[#c8301f]">{error}</p>}
      <button disabled={loading} className="w-full rounded-md bg-ink py-2 font-semibold text-white hover:bg-[#24366a] disabled:opacity-50">
        {loading ? 'Please wait' : mode === 'signin' ? 'Sign in' : 'Create account'}
      </button>
      <button type="button" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')} className="w-full text-sm font-semibold underline">
        {mode === 'signin' ? 'New student? Create an account' : 'Already have an account? Sign in'}
      </button>
      <p className="text-center text-xs text-muted">Teachers get their account from the department admin.</p>
      <Link href="/" className="block text-center text-sm text-muted underline">Back to home</Link>
    </form>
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
