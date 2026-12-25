'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { LangToggle, useI18n } from '@/lib/i18n'

export default function LoginPage() {
  const router = useRouter()
  const { t } = useI18n()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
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
    const next = new URLSearchParams(window.location.search).get('next')
    router.push(next && next.startsWith('/') && !next.startsWith('//') ? next : '/')
    router.refresh()
  }

  const input = 'mt-1 w-full rounded-md border border-rule bg-white px-3 py-2 text-ink'
  return (
    <main className="flex flex-1 items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-md border border-rule bg-white p-6">
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold">{mode === 'signin' ? t('signIn') : t('createAccount')}</h1>
        {mode === 'signup' && (
          <label className="block text-sm font-medium">{t('fullName')}
            <input className={input} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </label>
        )}
        <label className="block text-sm font-medium">{t('email')}
          <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="block text-sm font-medium">{t('password')}
          <input className={input} type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p role="alert" className="text-sm font-medium text-[#c8301f]">{error}</p>}
        <button disabled={loading} className="w-full rounded-md bg-ink py-2 font-semibold text-white hover:bg-[#24366a] disabled:opacity-50">
          {loading ? t('wait') : mode === 'signin' ? t('signIn') : t('signUp')}
        </button>
        <button type="button" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')} className="w-full text-sm font-semibold underline">
          {mode === 'signin' ? t('newHere') : t('haveAccount')}
        </button>
        <div className="flex justify-center"><LangToggle /></div>
        <Link href="/" className="block text-center text-sm text-muted underline">{t('backToMap')}</Link>
      </form>
    </main>
  )
}
