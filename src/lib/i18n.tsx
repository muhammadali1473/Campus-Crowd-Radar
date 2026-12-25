'use client'

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react'

export type Lang = 'en' | 'ur'

const dict = {
  en: {
    title: 'Campus Crowd Radar',
    tagline: 'UET Mardan. Check how busy the cafeteria, library, labs and offices are before you walk over.',
    summaryNone: 'Nobody has checked in yet. Be the first.',
    summary: '{a} is the busiest right now. {b} is the quietest.',
    live: 'Live. {n} people checked in on campus.',
    connecting: 'Connecting to live updates',
    quieter: 'Quieter',
    busier: 'Busier',
    quiet: 'Quiet',
    moderate: 'Moderate',
    busy: 'Busy',
    packed: 'Packed',
    peopleOf: '{n} of {c} people',
    minWait: 'min wait',
    noWait: 'No wait',
    rightNow: 'right now',
    bestTime: 'Best time today: {t}',
    imHere: "I'm here",
    iLeft: 'I left',
    signInToCheck: 'Sign in to check in',
    signIn: 'Sign in',
    signOut: 'Sign out',
    admin: 'Admin dashboard',
    createAccount: 'Create account',
    fullName: 'Full name',
    email: 'Email',
    password: 'Password',
    signUp: 'Sign up',
    wait: 'Please wait…',
    newHere: 'New here? Create an account',
    haveAccount: 'Have an account? Sign in',
    backToMap: 'Back to the map',
    loading: 'Loading campus…',
    favourite: 'Add {n} to favourites',
    unfavourite: 'Remove {n} from favourites',
    alertDropped: '{n} just dropped to Quiet.',
    dismiss: 'Dismiss',
    reportBusier: 'Busier than shown',
    reportQuieter: 'Quieter than shown',
    reportThanks: 'Thanks. Your report adjusts this spot for 15 minutes.',
    reportSoon: 'You already reported this spot. Try again in 10 minutes.',
    reportSignIn: 'Sign in to send a report.',
    adjusted: 'Adjusted by student reports',
    more: 'More',
    moreTools: 'More tools: trip planner',
    planTitle: 'Plan my trip',
    planHelp: 'Pick two or three places. We suggest the order and time that avoids the longest queues.',
    planBest: 'Best order',
    planYours: 'In your order',
    planSaves: 'Saves about {n} min.',
    planSame: 'Your order is already the fastest.',
    planTotal: 'About {n} min in total, including walking.',
    planAt: 'around {t}',
    planWaitMin: '{n} min wait',
    planPick: 'Choose at least two places.',
    language: 'اردو',
  },
  ur: {
    title: 'کیمپس کراؤڈ ریڈار',
    tagline: 'یو ای ٹی مردان۔ جانے سے پہلے دیکھیں کہ کیفے ٹیریا، لائبریری، لیبز اور دفاتر میں کتنا رش ہے۔',
    summaryNone: 'ابھی کسی نے چیک اِن نہیں کیا۔ پہلے آپ کیجیے۔',
    summary: '{a} میں اس وقت سب سے زیادہ رش ہے۔ {b} سب سے پُرسکون ہے۔',
    live: 'لائیو۔ کیمپس میں {n} افراد چیک اِن ہیں۔',
    connecting: 'لائیو اپ ڈیٹس سے جڑ رہا ہے',
    quieter: 'کم رش',
    busier: 'زیادہ رش',
    quiet: 'پُرسکون',
    moderate: 'درمیانہ',
    busy: 'مصروف',
    packed: 'کھچا کھچ',
    peopleOf: '{c} میں سے {n} افراد',
    minWait: 'منٹ انتظار',
    noWait: 'انتظار نہیں',
    rightNow: 'ابھی',
    bestTime: 'آج بہترین وقت: {t}',
    imHere: 'میں یہاں ہوں',
    iLeft: 'میں چلا گیا',
    signInToCheck: 'چیک اِن کے لیے سائن اِن کریں',
    signIn: 'سائن اِن',
    signOut: 'سائن آؤٹ',
    admin: 'ایڈمن ڈیش بورڈ',
    createAccount: 'اکاؤنٹ بنائیں',
    fullName: 'پورا نام',
    email: 'ای میل',
    password: 'پاس ورڈ',
    signUp: 'سائن اپ',
    wait: 'براہِ کرم انتظار کریں…',
    newHere: 'نئے ہیں؟ اکاؤنٹ بنائیں',
    haveAccount: 'اکاؤنٹ ہے؟ سائن اِن کریں',
    backToMap: 'نقشے پر واپس',
    loading: 'کیمپس لوڈ ہو رہا ہے…',
    favourite: '{n} کو پسندیدہ میں شامل کریں',
    unfavourite: '{n} کو پسندیدہ سے ہٹائیں',
    alertDropped: '{n} میں ابھی رش کم ہو کر پُرسکون ہو گیا ہے۔',
    dismiss: 'بند کریں',
    reportBusier: 'دکھائے گئے سے زیادہ رش',
    reportQuieter: 'دکھائے گئے سے کم رش',
    reportThanks: 'شکریہ۔ آپ کی رپورٹ 15 منٹ کے لیے اس جگہ کا اندازہ بدل دے گی۔',
    reportSoon: 'آپ اس جگہ کی رپورٹ دے چکے ہیں۔ 10 منٹ بعد دوبارہ کوشش کریں۔',
    reportSignIn: 'رپورٹ بھیجنے کے لیے سائن اِن کریں۔',
    adjusted: 'طلبہ کی رپورٹس کے مطابق ایڈجسٹ کیا گیا',
    more: 'مزید',
    moreTools: 'مزید سہولیات: سفر کا منصوبہ',
    planTitle: 'میرا سفر ترتیب دیں',
    planHelp: 'دو یا تین جگہیں چنیں۔ ہم ایسی ترتیب اور وقت بتائیں گے جس میں قطاریں کم ملیں۔',
    planBest: 'بہترین ترتیب',
    planYours: 'آپ کی ترتیب',
    planSaves: 'تقریباً {n} منٹ کی بچت۔',
    planSame: 'آپ کی ترتیب پہلے ہی سب سے تیز ہے۔',
    planTotal: 'پیدل چلنے سمیت کل تقریباً {n} منٹ۔',
    planAt: 'تقریباً {t} پر',
    planWaitMin: '{n} منٹ انتظار',
    planPick: 'کم از کم دو جگہیں چنیں۔',
    language: 'English',
  },
} as const

export type Key = keyof (typeof dict)['en']

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: Key, vars?: Record<string, string | number>) => string }
const I18nContext = createContext<Ctx | null>(null)

const listeners = new Set<() => void>()
function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
function readLang(): Lang {
  try {
    const saved = localStorage.getItem('lang')
    if (saved === 'ur' || saved === 'en') return saved
  } catch {}
  return 'en'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, readLang, () => 'en' as Lang)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr'
  }, [lang])

  const setLang = useCallback((l: Lang) => {
    try { localStorage.setItem('lang', l) } catch {}
    listeners.forEach((cb) => cb())
  }, [])

  const t = useCallback<Ctx['t']>(
    (k, vars) => {
      let s: string = dict[lang][k]
      if (vars) for (const [name, v] of Object.entries(vars)) s = s.replaceAll(`{${name}}`, String(v))
      return s
    },
    [lang],
  )

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}

export function LangToggle() {
  const { lang, setLang, t } = useI18n()
  return (
    <button
      onClick={() => setLang(lang === 'en' ? 'ur' : 'en')}
      className="rounded-md border border-rule bg-white px-3 py-1.5 text-sm font-semibold hover:border-ink"
      lang={lang === 'en' ? 'ur' : 'en'}
    >
      {t('language')}
    </button>
  )
}

export function LoadingText() {
  const { t } = useI18n()
  return <p className="mx-auto max-w-6xl px-4 py-10 text-muted">{t('loading')}</p>
}

export function Header() {
  const { t } = useI18n()
  return (
    <header className="mx-auto max-w-6xl px-4 pt-2">
      <h1 className="font-[family-name:var(--font-display)] text-5xl font-bold leading-none tracking-tight sm:text-6xl">{t('title')}</h1>
      <p className="mt-2 max-w-prose text-muted">{t('tagline')}</p>
    </header>
  )
}
