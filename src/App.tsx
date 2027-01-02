import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { INSTALLED, copy, isLang, type Lang } from './i18n'
import { Footer } from './Footer'
import { applySeo, langFromUrl, langToUrl } from './seo'
import { Explore } from './Explore'
import { FollowUps } from './FollowUps'
import { OWNER_PHOTOS, countries, countryName, monthNames } from './trips'
import { BANDS, type Currency, DEFAULT_CARDS, loadCards, type Card } from './scene'

type View = 'signin' | 'onboard' | 'story' | 'dashboard' | 'budget' | 'survey' | 'followUps' | 'board' | 'theory' | 'chat' | 'users'
type User = { id: string; role: 'admin' | 'traveler'; onboarded: boolean; nationality?: string | null }
type Budget = { transport: number; stay: number; food: number; buffer: number; band: number; currency: Currency }
type Survey = {
  homeCountry?: string
  language?: string
  month?: string
  partySize?: number
}
type Me = {
  user: User
  budget: Budget
  budgetTotal: number
  unassigned: number
  survey: Survey | null
  board: Card[] | null
  canOpenBoard: boolean
}

const VIEWS = ['dashboard', 'board', 'budget', 'survey', 'followUps', 'chat', 'story', 'theory', 'users'] as const

function Mark() {
  return <img className="mark" src="/brand/mark.png" alt="" />
}

// The second half of a heading takes the brand colour.
function Accent({ text, count = text.length }: { text: string; count?: number }) {
  const words = text.split(' ')
  const cut = words.slice(0, Math.floor(words.length / 2) || 1).join(' ').length
  const caret = count < text.length ? <span className="caret" /> : null
  return <>{text.slice(0, Math.min(cut, count))}{count <= cut + 1 ? caret : null}<em>{text.slice(cut, Math.max(cut, count))}{count > cut + 1 ? caret : null}</em></>
}

function TypedHeading({ text }: { text: string }) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCount(text.length)
      return
    }
    let n = 0
    setCount(0)
    const id = window.setInterval(() => {
      n += 1
      setCount(n)
      if (n >= text.length) window.clearInterval(id)
    }, 46)
    return () => window.clearInterval(id)
  }, [text])
  return (
    <h1 className="typed">
      <span className="sr">{text}</span>
      {/* The hidden copy holds the finished heading's exact space while it types. */}
      <span className="typed-space" aria-hidden="true"><Accent text={text} /></span>
      <span aria-hidden="true">
        <Accent text={text} count={count} />
      </span>
    </h1>
  )
}

// Read once at load so React's double effect in development cannot spend the ticket twice.
const socialReturn = new URLSearchParams(window.location.search).get('signin')
if (socialReturn) window.history.replaceState(null, '', window.location.pathname)
let socialHandled = false

function authHeaders(token: string) {
  return { 'content-type': 'application/json', authorization: `Bearer ${token}` }
}

export function App() {
  const storedLang = langFromUrl() || (typeof localStorage !== 'undefined' && localStorage.getItem('asiiya-lang')) || 'en'
  const [lang, setLang] = useState<Lang>(isLang(storedLang) ? storedLang : 'en')
  const text = copy(lang)
  const [view, setView] = useState<View>('signin')
  const [email, setEmail] = useState('info@asya-holidays.com')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState('')
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [cards, setCards] = useState<Card[]>(DEFAULT_CARDS)
  const [stopsSaved, setStopsSaved] = useState(false)
  const [budget, setBudget] = useState<Budget>({ transport: 0, stay: 0, food: 0, buffer: 0, band: 0, currency: 'EUR' })
  const [homeCountry, setHomeCountry] = useState('')
  const [tripLang, setTripLang] = useState<Lang>(lang)
  const [step, setStep] = useState(0)
  const [nationality, setNationality] = useState('')
  const countryList = useMemo(() => countries(lang), [lang])
  const [band, setBand] = useState(100000)
  const [currency, setCurrency] = useState<Currency>('EGP')
  const [rate, setRate] = useState<number | null>(null)
  const [month, setMonth] = useState('')
  const [party, setParty] = useState(1)
  const [users, setUsers] = useState<Array<User & { budgetTotal: number; currency: Currency }>>([])
  const [playlist, setPlaylist] = useState('')
  const [theory, setTheory] = useState<{ holds: boolean; title: string; mae: number; eigenMse: number; randomMse: number; energy: number } | null>(null)
  const [note, setNote] = useState('')
  const [reply, setReply] = useState('')
  const [travelerEmail, setTravelerEmail] = useState('')
  const [travelerPassword, setTravelerPassword] = useState('')
  const [destination, setDestination] = useState(() => (socialReturn === 'done' && sessionStorage.getItem('asiiya-destination')) || '')
  const [providers, setProviders] = useState<{ google?: boolean; chatgpt?: boolean }>({})
  const whereRef = useRef<HTMLInputElement | null>(null)
  const passRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    localStorage.setItem('asiiya-lang', lang)
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    applySeo(lang)
  }, [lang])

  function applyMe(body: Me, nextToken = token) {
    setMe(body)
    setToken(nextToken)
    const nextCards = loadCards(body.board)
    setCards(nextCards)
    setBudget(body.budget)
    setHomeCountry(body.survey?.homeCountry ?? '')
    setNationality(body.user.nationality ?? '')
    setMonth(body.survey?.month ?? '')
    setParty(body.survey?.partySize ?? 1)
    const stay = nextCards.find((card) => card.id === 'stay')?.label ?? ''
    setDestination((current) => current || stay)
    if (!body.user.onboarded) setView('onboard')
    else if (view === 'signin' || view === 'onboard') setView('dashboard')
  }

  async function signOut() {
    try {
      if (token) await fetch('/api/logout', { method: 'POST', headers: authHeaders(token) })
    } catch {
      // The local session still ends if the desk does not answer.
    }
    sessionStorage.removeItem('asiiya-token')
    setToken('')
    setMe(null)
    setPassword('')
    setError('')
    setDestination('')
    setView('signin')
  }

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const body = await response.json() as { ok?: boolean; token?: string; user?: User; error?: string }
      if (!response.ok || !body.token || !body.user) {
        setError(body.error || text.signInFailed)
        return
      }
      sessionStorage.setItem('asiiya-token', body.token)
      const meResponse = await fetch('/api/me', { headers: authHeaders(body.token) })
      const next = await meResponse.json() as Me
      applyMe(next, body.token)
      setPassword('')
    } catch {
      setError(text.unreachable)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    fetch('/api/auth/providers').then((response) => response.json()).then((body) => setProviders(body.providers ?? {})).catch(() => {})
    if (!socialReturn || socialHandled) return
    socialHandled = true
    sessionStorage.removeItem('asiiya-destination')
    if (socialReturn !== 'done') {
      setError(text.socialFailed)
      return
    }
    setBusy(true)
    ;(async () => {
      try {
        const response = await fetch('/api/auth/finish', { method: 'POST' })
        const body = await response.json() as { token?: string }
        if (!response.ok || !body.token) {
          setError(text.socialFailed)
          return
        }
        const meResponse = await fetch('/api/me', { headers: authHeaders(body.token) })
        if (!meResponse.ok) throw new Error('me')
        sessionStorage.setItem('asiiya-token', body.token)
        applyMe(await meResponse.json() as Me, body.token)
      } catch {
        setError(text.unreachable)
      } finally {
        setBusy(false)
      }
    })()
  }, [])

  function socialSignIn(provider: 'google' | 'chatgpt') {
    sessionStorage.setItem('asiiya-destination', destination)
    window.location.assign(`/api/auth/${provider}/start`)
  }

  function go(next: View) {
    if (next === 'board' && me && !me.canOpenBoard) {
      setError(text.gate)
      setView('onboard')
      return
    }
    if (next === 'users' && me?.user.role !== 'admin') return
    setError('')
    setStopsSaved(false)
    setView(next)
  }

  async function finishOnboarding(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/onboarding', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          homeCountry,
          nationality,
          language: tripLang,
          budgetBand: band,
          currency,
        }),
      })
      const body = await response.json() as { ok?: boolean; error?: string }
      if (!response.ok || !body.ok) {
        setError(body.error || text.unreachable)
        return
      }
      const meResponse = await fetch('/api/me', { headers: authHeaders(token) })
      applyMe(await meResponse.json() as Me)
      setView('dashboard')
    } catch {
      setError(text.unreachable)
    } finally {
      setBusy(false)
    }
  }

  async function saveBudget(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/budget', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify(budget),
      })
      const body = await response.json() as { ok?: boolean; budget?: Budget; budgetTotal?: number; unassigned?: number; error?: string }
      if (!response.ok || !body.budget) {
        setError(response.status === 503 ? text.noRate : body.error || text.unreachable)
        return
      }
      setBudget(body.budget)
      setMe((current) => current ? { ...current, budget: body.budget!, budgetTotal: body.budgetTotal ?? 0, unassigned: body.unassigned ?? 0 } : current)
    } catch {
      setError(text.unreachable)
    } finally {
      setBusy(false)
    }
  }

  function chooseCurrency(next: Currency) {
    const index = Math.max(0, BANDS[currency].indexOf(band))
    setCurrency(next)
    setBand(BANDS[next][index])
  }

  async function loadRate() {
    try {
      const response = await fetch('/api/rate', { headers: authHeaders(token) })
      const body = await response.json() as { rate?: number }
      if (body.rate) setRate(body.rate)
      return body.rate ?? null
    } catch {
      return null
    }
  }

  useEffect(() => {
    if (view === 'budget' && !rate) void loadRate()
  }, [view])

  async function switchCurrency(next: Currency) {
    setError('')
    const keys = ['transport', 'stay', 'food', 'buffer', 'band'] as const
    let known = rate
    if (!known && keys.some((key) => budget[key] > 0)) {
      setBusy(true)
      known = await loadRate()
      setBusy(false)
      if (!known) {
        setError(text.noRate)
        return
      }
    }
    const factor = next === 'EGP' ? known ?? 1 : 1 / (known ?? 1)
    setBudget((current) => {
      const moved = { ...current, currency: next }
      for (const key of keys) moved[key] = Math.round(current[key] * factor)
      return moved
    })
  }

  async function saveSurvey(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (nationality && nationality !== me?.user.nationality) {
        const moved = await fetch('/api/nationality', { method: 'POST', headers: authHeaders(token), body: JSON.stringify({ nationality }) })
        const result = await moved.json() as { user?: User; error?: string }
        if (!moved.ok || !result.user) {
          setError(result.error || text.unreachable)
          return
        }
        setMe((current) => current ? { ...current, user: result.user! } : current)
      }
      const response = await fetch('/api/survey', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ month, partySize: party }),
      })
      const body = await response.json() as { ok?: boolean; survey?: Survey; error?: string }
      if (!response.ok || !body.survey) {
        setError(body.error || text.unreachable)
        return
      }
      setMe((current) => current ? { ...current, survey: body.survey! } : current)
    } catch {
      setError(text.unreachable)
    } finally {
      setBusy(false)
    }
  }

  async function saveBoard(next = cards) {
    return fetch('/api/board', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ cards: next }),
    })
  }

  async function planTrip(event: FormEvent) {
    event.preventDefault()
    const place = destination.trim().slice(0, 24)
    if (!place) return
    setBusy(true)
    setError('')
    try {
      const next = cards.map((card) => card.id === 'stay' ? { ...card, label: place } : card)
      const saved = await saveBoard(next)
      if (!saved.ok) throw new Error('board')
      setCards(next)
      setDestination(place)
      const response = await fetch('/api/survey', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ month, partySize: party }),
      })
      const body = await response.json() as { ok?: boolean; survey?: Survey; error?: string }
      if (!response.ok || !body.survey) {
        setError(body.error || text.unreachable)
        return
      }
      setMe((current) => current ? { ...current, survey: body.survey! } : current)
      go('board')
    } catch {
      setError(text.unreachable)
    } finally {
      setBusy(false)
    }
  }

  function pick(name: string) {
    setDestination(name)
    const target = me ? whereRef.current : passRef.current
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  async function saveStops(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setStopsSaved(false)
    try {
      const response = await saveBoard()
      const body = await response.json() as { board?: Card[]; error?: string }
      if (!response.ok || !body.board) {
        setError(body.error || text.unreachable)
        return
      }
      setCards(body.board)
      setDestination(body.board.find((card) => card.id === 'stay')?.label ?? '')
      setStopsSaved(true)
    } catch {
      setError(text.unreachable)
    } finally {
      setBusy(false)
    }
  }

  async function loadAdmin(next: View) {
    go(next)
    if (me?.user.role !== 'admin') return
    if (next === 'users') {
      const response = await fetch('/api/admin/users', { headers: authHeaders(token) })
      const body = await response.json() as { users?: Array<User & { budgetTotal: number; currency: Currency }> }
      setUsers(body.users ?? [])
    }
  }

  async function addTraveler(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ email: travelerEmail, password: travelerPassword }),
      })
      const body = await response.json() as { ok?: boolean; error?: string }
      if (!response.ok || !body.ok) {
        setError(body.error || text.unreachable)
        return
      }
      setTravelerPassword('')
      await loadAdmin('users')
    } catch {
      setError(text.unreachable)
    } finally {
      setBusy(false)
    }
  }

  const stayName = cards.find((card) => card.id === 'stay')?.label.trim() ?? ''
  const stopNames = { home: text.stopHome, outbound: text.stopOut, stay: text.stay, return: text.stopBack }
  const nationalityField = (required: boolean) => (
    <label>{text.nationality}
      <select value={nationality} onChange={(event) => setNationality(event.target.value)} required={required}>
        <option value="" disabled>{text.chooseCountry}</option>
        {countryList.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
      </select>
    </label>
  )

  const money = (amount: number, code: Currency = 'EUR') => `\u2066${amount.toLocaleString('en-US')} ${code}\u2069`
  const currencyField = (value: Currency, onChange: (next: Currency) => void) => (
    <label>{text.currency}
      <select value={value} disabled={busy} onChange={(event) => onChange(event.target.value as Currency)}>
        <option value="EGP">EGP · {text.pound}</option>
        <option value="EUR">EUR · {text.euro}</option>
      </select>
    </label>
  )

  const total = budget.transport + budget.stay + budget.food + budget.buffer
  const other: Currency = budget.currency === 'EGP' ? 'EUR' : 'EGP'
  const openAmount = Math.max(0, (budget.band || 0) - total)

  return (
    <div className="app">
      <div className="band">
      <header className="top">
        <div className="brand">
          <Mark />
          <div className="word" dir="ltr">{text.brand}</div>
          <span className="version">v{__APP_VERSION__}</span>
        </div>
        <div className="tools">
          <div className="langs" role="group" aria-label={text.language}>
            {INSTALLED.map((item) => (
              <button key={item.id} type="button" aria-pressed={lang === item.id} className={lang === item.id ? 'nav-on' : 'ghost'} onClick={() => { setLang(item.id); setTripLang(item.id); langToUrl(item.id) }}>
                {item.label}
              </button>
            ))}
          </div>
          {me && view !== 'signin' && view !== 'onboard' ? <button type="button" className="ghost" onClick={() => { void signOut() }}>{text.signOut}</button> : null}
        </div>
      </header>

      {me && view !== 'signin' && view !== 'onboard' ? (
        <nav className="nav" aria-label={text.mainNav}>
          {VIEWS.filter((item) => me.user.role === 'admin' || item !== 'users').map((item) => (
            <button key={item} type="button" aria-current={view === item ? 'page' : undefined} className={view === item ? 'nav-on' : 'ghost'} onClick={() => loadAdmin(item)}>
              {text[item]}
            </button>
          ))}
        </nav>
      ) : null}
      </div>

      <main>
      {view === 'signin' || !me ? (
        <>
          <section className="hero">
            <img className="hero-mark" src="/brand/mark.png" alt="" />
            <div className="notes">
              <p className="kicker">{text.kicker}</p>
              <TypedHeading text={text.visual} />
              <p>{text.planLead}</p>
            </div>
            <form className="card search" onSubmit={signIn}>
              <p className="kicker">{text.signIn}</p>
              <h2>{text.desk}</h2>
              {destination ? <p className="chosen" role="status">{text.chosen} <strong>{destination}</strong>. {text.signInToPlan}</p> : null}
              <div className="search-bar">
                <label>{text.email}<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
                <label>{text.password}<input ref={passRef} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
                <button type="submit" disabled={busy}>{busy ? text.checking : text.enter}</button>
              </div>
              {error ? <p className="error" role="alert">{error}</p> : null}
              <p className="divider">{text.or}</p>
              <div className="social">
                {([['google', text.withGoogle], ['chatgpt', text.withChatgpt]] as const).map(([provider, label]) => (
                  <button key={provider} type="button" className="ghost" disabled={busy || !providers[provider]} onClick={() => socialSignIn(provider)}>
                    {label}
                    {providers[provider] ? null : <small>{text.socialOff}</small>}
                  </button>
                ))}
              </div>
            </form>
          </section>
          <Explore lang={lang} onPick={pick} />
          <section className="why">
            <h2>{text.approach}</h2>
            <ol className="approach">
              {[text.discover, text.design, text.planStep, text.experience, text.remember].map((step) => <li key={step}>{step}</li>)}
            </ol>
          </section>
          <section className="why">
            <h2>{text.why}</h2>
            <ul className="principles">
              <li><strong>{text.direction}</strong><span>{text.directionBody}</span></li>
              <li><strong>{text.flight}</strong><span>{text.flightBody}</span></li>
              <li><strong>{text.open}</strong><span>{text.openBody}</span></li>
            </ul>
          </section>
        </>
      ) : null}

      {view === 'onboard' && me ? (
        <form className="card narrow" onSubmit={step < 1 ? (event) => { event.preventDefault(); setStep(step + 1) } : finishOnboarding}>
          <p className="kicker">{text.onboarding}</p>
          <h2>{text.welcome}</h2>
          {step === 0 ? (
            <>
              {nationalityField(true)}
              <label>{text.homeCountry}<input value={homeCountry} onChange={(event) => setHomeCountry(event.target.value)} required /></label>
              <label>{text.language}
                <select value={tripLang} onChange={(event) => setTripLang(event.target.value as Lang)}>
                  <option value="en">{text.english}</option>
                  <option value="kk">{text.kazakh}</option>
                  <option value="ru">{text.russian}</option>
                  <option value="ar">{text.arabic}</option>
                </select>
              </label>
            </>
          ) : null}
          {step === 1 ? (
            <>
              {currencyField(currency, chooseCurrency)}
              <label>{text.budgetBand}
                <select value={band} onChange={(event) => setBand(Number(event.target.value))}>
                  {BANDS[currency].map((amount) => <option key={amount} value={amount}>{money(amount, currency)}</option>)}
                </select>
              </label>
            </>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
          <button type="submit" disabled={busy}>{step < 1 ? text.next : text.finish}</button>
        </form>
      ) : null}

      {view === 'story' && me ? (
        <>
        <section className="card story owner">
          <p className="kicker">{text.ownerKicker}</p>
          <h2>{text.ownerName}</h2>
          {OWNER_PHOTOS.length ? (
            <div className="owner-photos">
              {OWNER_PHOTOS.map((src) => <img key={src} src={src} alt={text.ownerName} loading="lazy" />)}
            </div>
          ) : null}
          <p>{text.ownerStory}</p>
          <p>{text.ownerGuide}</p>
        </section>
        <section className="card story">
          <p className="kicker">{text.story}</p>
          <h2>{text.storyTitle}</h2>
          <p>{text.storyLead}</p>
          <p>{text.storyBoard}</p>
          <p>{text.storyVoice}</p>
          <p>{text.storyOrigin}</p>
          <p>{text.storyWorld}</p>
          <button type="button" onClick={() => go('board')}>{text.board}</button>
        </section>
        </>
      ) : null}

      {view === 'dashboard' && me ? (
        <>
        <section className="hero">
          <img className="hero-mark" src="/brand/mark.png" alt="" />
          <div className="notes">
            <p className="kicker">{text.kicker}</p>
            <h1><Accent text={text.planTitle} /></h1>
            <p>{text.planLead}</p>
          </div>
          <form className="planner" onSubmit={planTrip}>
            <div className="search-bar plan-bar">
              <label>{text.where}<input ref={whereRef} value={destination} maxLength={24} placeholder={text.whereHint} onChange={(event) => setDestination(event.target.value)} required /></label>
              <label>{text.month}<input list="months" value={month} maxLength={40} onChange={(event) => setMonth(event.target.value)} /></label>
              <datalist id="months">{monthNames(lang).map((name) => <option key={name} value={name} />)}</datalist>
              <label>{text.party}<input type="number" min="1" max="50" value={party} onChange={(event) => setParty(Math.max(1, Math.floor(Number(event.target.value) || 1)))} /></label>
              <button type="submit" disabled={busy || !destination.trim()}>{busy ? text.planning : text.plan}</button>
            </div>
            {error ? <p className="error" role="alert">{error}</p> : null}
          </form>
        </section>
        <h2 className="section-title">{text.yourTrip}</h2>
        <section className="dash">
          <article className="dash-row">
            <div>
              <p className="kicker">{text.trip}</p>
              <h2>{text.brand}</h2>
              <p>{[homeCountry || me.survey?.homeCountry, stayName].filter(Boolean).join(lang === 'ar' ? ' ← ' : ' → ') || text.board}</p>
              <p>{[me.survey?.month, `${text.party}: ${me.survey?.partySize ?? 1}`].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" onClick={() => go('board')}>{text.board}</button>
          </article>
          <article className="dash-row">
            <div>
              <p className="kicker">{text.total}</p>
              <h2>{money(me.budgetTotal, me.budget.currency)}</h2>
              <p>{text.unassigned}: {money(me.unassigned, me.budget.currency)}</p>
            </div>
            <button type="button" className="ghost" onClick={() => go('budget')}>{text.budget}</button>
          </article>
          <article className="dash-row">
            <div>
              <p className="kicker">{text.open}</p>
              <p>{text.fuLead}</p>
            </div>
            <button type="button" className="ghost" onClick={() => go('followUps')}>{text.followUps}</button>
          </article>
        </section>
        <Explore lang={lang} onPick={pick} />
        </>
      ) : null}

      {view === 'followUps' && me ? (
        <FollowUps
          lang={lang}
          token={token}
          hasPlace={Boolean(stayName)}
          hasMonth={Boolean(me.survey?.month?.trim())}
          hasBudget={me.budgetTotal > 0}
          onOpen={go}
        />
      ) : null}

      {view === 'budget' && me ? (
        <form className="card narrow" onSubmit={saveBudget}>
          <p className="kicker">{text.budget}</p>
          <h2>{money(total, budget.currency)}</h2>
          <p>{text.unassigned}: {money(openAmount, budget.currency)}</p>
          {currencyField(budget.currency, (next) => { void switchCurrency(next) })}
          {rate ? (
            <p className="account rate">
              {total > 0 ? <>≈ {money(Math.round(other === 'EGP' ? total * rate : total / rate), other)} · </> : null}
              <bdi dir="ltr">{money(1, 'EUR')} = {money(Math.round(rate * 100) / 100, 'EGP')}</bdi> · <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">{text.rateBy}</a>
            </p>
          ) : null}
          {(['transport', 'stay', 'food', 'buffer'] as const).map((key) => (
            <label key={key}>{text[key]}
              <input type="number" min="0" step="1" value={budget[key]} onChange={(event) => setBudget({ ...budget, [key]: Math.max(0, Math.floor(Number(event.target.value) || 0)) })} />
            </label>
          ))}
          {error ? <p className="error">{error}</p> : null}
          <button type="submit" disabled={busy}>{text.save}</button>
        </form>
      ) : null}

      {view === 'survey' && me ? (
        <form className="card narrow" onSubmit={saveSurvey}>
          <p className="kicker">{text.survey}</p>
          <h2>{text.brand}</h2>
          {nationalityField(false)}
          <label>{text.month}<input value={month} onChange={(event) => setMonth(event.target.value)} /></label>
          <label>{text.party}<input type="number" min="1" value={party} onChange={(event) => setParty(Math.max(1, Math.floor(Number(event.target.value) || 1)))} /></label>
          {error ? <p className="error">{error}</p> : null}
          <button type="submit" disabled={busy}>{text.save}</button>
        </form>
      ) : null}

      {view === 'board' && me ? (
        <form className="card itinerary" onSubmit={saveStops}>
          <p className="kicker">{text.board}</p>
          <h2>{text.fiveStops}</h2>
          <ol>
            {cards.map((card, index) => (
              <li key={card.id}>
                <span aria-hidden="true">0{index + 1}</span>
                <label>{stopNames[card.id]}
                  <input
                    value={card.label}
                    maxLength={24}
                    placeholder={(card.id === 'home' && homeCountry) || (card.id === 'stay' ? text.whereHint : stopNames[card.id])}
                    onChange={(event) => {
                      setStopsSaved(false)
                      setCards((current) => current.map((item) => item.id === card.id ? { ...item, label: event.target.value } : item))
                    }}
                  />
                </label>
              </li>
            ))}
          </ol>
          {error ? <p className="error" role="alert">{error}</p> : null}
          {stopsSaved ? <p className="saved" role="status">{text.saved}</p> : null}
          <button type="submit" disabled={busy}>{text.save}</button>
        </form>
      ) : null}

      {view === 'theory' && me ? (
        <form className="card narrow" onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          setError('')
          try {
            const response = await fetch('/api/theory', {
              method: 'POST',
              headers: authHeaders(token),
              body: JSON.stringify({ url: playlist }),
            })
            const body = await response.json() as { ok?: boolean; error?: string; holds?: boolean; title?: string; mae?: number; eigenMse?: number; randomMse?: number; energy?: number }
            if (!response.ok || !body.ok) {
              setError(body.error || text.unreachable)
              return
            }
            setTheory({
              holds: Boolean(body.holds),
              title: body.title || 'Spotify',
              mae: body.mae ?? 0,
              eigenMse: body.eigenMse ?? 0,
              randomMse: body.randomMse ?? 0,
              energy: body.energy ?? 0,
            })
          } catch {
            setError(text.unreachable)
          } finally {
            setBusy(false)
          }
        }}>
          <p className="kicker">{text.theory}</p>
          <h2>{text.brand}</h2>
          <label>{text.spotify}<input value={playlist} onChange={(event) => setPlaylist(event.target.value)} placeholder="https://open.spotify.com/playlist/" required /></label>
          {error ? <p className="error">{error}</p> : null}
          <button type="submit" disabled={busy}>{busy ? text.checking : text.checkTheory}</button>
          {theory ? (
            <p>{theory.holds ? text.theoryHolds : text.theoryMiss} {theory.title}. MAE {theory.mae}. Eigen {theory.eigenMse}. Random {theory.randomMse}. Energy {theory.energy}.</p>
          ) : null}
        </form>
      ) : null}

      {view === 'chat' && me ? (
        <form className="card narrow talk" onSubmit={async (event) => {
          event.preventDefault()
          const said = note.trim()
          if (!said) return
          setBusy(true)
          setError('')
          setReply('')
          try {
            const response = await fetch('/api/chat', {
              method: 'POST',
              headers: authHeaders(token),
              body: JSON.stringify({ text: said }),
            })
            const body = await response.json() as { ok?: boolean; reply?: string; error?: string }
            if (!response.ok || !body.reply) {
              setError(body.error || text.unreachable)
              return
            }
            setReply(body.reply)
            setNote('')
          } catch {
            setError(text.unreachable)
          } finally {
            setBusy(false)
          }
        }}>
          <p className="kicker">{text.chat}</p>
          <h2>{text.brand}</h2>
          <p className="account">{text.storyVoice}</p>
          <label>{text.say}
            <textarea value={note} maxLength={280} onChange={(event) => setNote(event.target.value)} />
          </label>
          {error ? <p className="error">{error}</p> : null}
          {reply ? <p className="reply">{reply}</p> : null}
          <button type="submit" disabled={busy || !note.trim()}>{text.send}</button>
        </form>
      ) : null}

      {view === 'users' && me?.user.role === 'admin' ? (
        <section className="card">
          <p className="kicker">{text.admin}</p>
          <h2>{text.users}</h2>
          <ul>
            {users.map((person) => (
              <li key={person.id}>{person.role} · {person.nationality ? countryName(person.nationality, lang) : text.noCountry} · {money(person.budgetTotal, person.currency)}</li>
            ))}
          </ul>
          <form onSubmit={addTraveler}>
            <label>{text.email}<input type="email" value={travelerEmail} onChange={(event) => setTravelerEmail(event.target.value)} required /></label>
            <label>{text.password}<input type="password" value={travelerPassword} onChange={(event) => setTravelerPassword(event.target.value)} required /></label>
            {error ? <p className="error">{error}</p> : null}
            <button type="submit" disabled={busy}>{text.addTraveler}</button>
          </form>
        </section>
      ) : null}
    </main>
      <Footer lang={lang} />
    </div>
  )
}
