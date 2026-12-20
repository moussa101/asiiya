import { useEffect, useRef, useState, type FormEvent } from 'react'
import { INSTALLED, copy, isLang, type Lang } from './i18n'
import { DEFAULT_CARDS, PALETTE, SPACE, type Card } from './scene'

type View = 'signin' | 'onboard' | 'dashboard' | 'budget' | 'survey' | 'board' | 'reading' | 'theory' | 'chat' | 'users' | 'corpus'
type User = { id: string; role: 'admin' | 'traveler'; onboarded: boolean }
type Budget = { transport: number; stay: number; food: number; buffer: number; band: number }
type Survey = {
  homeCountry?: string
  language?: string
  month?: string
  partySize?: number
  consent?: boolean
  lat?: number | null
  lon?: number | null
}
type Structure = { type: string; members: string[]; confidence: number }
type Me = {
  user: User
  budget: Budget
  budgetTotal: number
  unassigned: number
  survey: Survey | null
  board: Card[] | null
  canOpenBoard: boolean
}

const VIEWS = ['dashboard', 'budget', 'board', 'survey', 'reading', 'theory', 'chat', 'users', 'corpus'] as const

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 36 36" aria-hidden="true">
      <path d="M6 28 L18 8 L30 28" fill="none" stroke="#520002" strokeWidth="2.2" />
      <path d="M18 16 L18 30" fill="none" stroke="#520002" strokeWidth="2.2" />
      <path d="M8 30 C14 22, 22 22, 30 14" fill="none" stroke="#520002" strokeWidth="1.4" />
    </svg>
  )
}

function inkOn(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#121212' : '#F4EFEC'
}

function authHeaders(token: string) {
  return { 'content-type': 'application/json', authorization: `Bearer ${token}` }
}

export function App() {
  const storedLang = (typeof localStorage !== 'undefined' && localStorage.getItem('asiiya-lang')) || 'en'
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
  const cardsRef = useRef<Card[]>(DEFAULT_CARDS)
  const [budget, setBudget] = useState<Budget>({ transport: 0, stay: 0, food: 0, buffer: 0, band: 0 })
  const [homeCountry, setHomeCountry] = useState('')
  const [tripLang, setTripLang] = useState<'ar' | 'en' | 'de' | 'kk' | 'ru'>('en')
  const [step, setStep] = useState(0)
  const [sharePlace, setSharePlace] = useState(false)
  const [consent, setConsent] = useState(false)
  const [band, setBand] = useState(2000)
  const [month, setMonth] = useState('')
  const [party, setParty] = useState(1)
  const [reading, setReading] = useState<{ say: string; structures: Structure[] } | null>(null)
  const [users, setUsers] = useState<Array<User & { budgetTotal: number }>>([])
  const [corpusCount, setCorpusCount] = useState(0)
  const [playlist, setPlaylist] = useState('')
  const [theory, setTheory] = useState<{ holds: boolean; title: string; mae: number; eigenMse: number; randomMse: number; energy: number } | null>(null)
  const [note, setNote] = useState('')
  const [reply, setReply] = useState('')
  const [travelerEmail, setTravelerEmail] = useState('')
  const [travelerPassword, setTravelerPassword] = useState('')
  const boardRef = useRef<HTMLDivElement | null>(null)
  const dragId = useRef<string | null>(null)

  useEffect(() => {
    localStorage.setItem('asiiya-lang', lang)
    document.documentElement.lang = lang
  }, [lang])

  function applyMe(body: Me, nextToken = token) {
    setMe(body)
    setToken(nextToken)
    const nextCards = body.board ?? DEFAULT_CARDS
    cardsRef.current = nextCards
    setCards(nextCards)
    setBudget(body.budget)
    setHomeCountry(body.survey?.homeCountry ?? '')
    setMonth(body.survey?.month ?? '')
    setParty(body.survey?.partySize ?? 1)
    setConsent(Boolean(body.survey?.consent))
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

  function go(next: View) {
    if ((next === 'board' || next === 'reading') && me && !me.canOpenBoard) {
      setError(text.gate)
      setView('onboard')
      return
    }
    if ((next === 'users' || next === 'corpus') && me?.user.role !== 'admin') return
    setError('')
    setView(next)
  }

  async function finishOnboarding(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    let lat: number | null = null
    let lon: number | null = null
    if (sharePlace && navigator.geolocation) {
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000 })
        })
        lat = position.coords.latitude
        lon = position.coords.longitude
      } catch {
        lat = null
        lon = null
      }
    }
    try {
      const response = await fetch('/api/onboarding', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          homeCountry,
          language: tripLang,
          budgetBand: band,
          consentTrain: consent,
          sharePlace: sharePlace && lat != null,
          lat,
          lon,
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
        setError(body.error || text.unreachable)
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

  async function saveSurvey(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/survey', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ month, partySize: party, consentTrain: consent }),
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
    await fetch('/api/board', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ cards: next }),
    })
  }

  function moveCard(id: string, clientX: number, clientY: number) {
    const board = boardRef.current
    if (!board) return
    const rect = board.getBoundingClientRect()
    const x = Math.min(SPACE.width - 20, Math.max(20, ((clientX - rect.left) / rect.width) * SPACE.width))
    const y = Math.min(SPACE.height - 16, Math.max(16, ((clientY - rect.top) / rect.height) * SPACE.height))
    setCards((current) => {
      const next = current.map((card) => card.id === id ? { ...card, x, y } : card)
      cardsRef.current = next
      return next
    })
  }

  async function readBoard() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/parse', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          width: SPACE.width,
          height: SPACE.height,
          objects: cards.map(({ id, x, y, width, height, color, label }) => ({ id, x, y, width, height, color, label })),
        }),
      })
      const body = await response.json() as { ok?: boolean; say?: string; structures?: Structure[]; error?: string }
      if (!response.ok || !body.ok) {
        setError(body.error || text.unreachable)
        return
      }
      setReading({ say: body.say || '', structures: body.structures ?? [] })
      setView('reading')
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
      const body = await response.json() as { users?: Array<User & { budgetTotal: number }> }
      setUsers(body.users ?? [])
    }
    if (next === 'corpus') {
      const response = await fetch('/api/admin/corpus', { headers: authHeaders(token) })
      const body = await response.json() as { count?: number }
      setCorpusCount(body.count ?? 0)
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

  const total = budget.transport + budget.stay + budget.food + budget.buffer
  const openAmount = Math.max(0, (budget.band || 0) - total)

  return (
    <main className="app">
      <header className="top">
        <div className="brand">
          <Mark />
          <div className="word">{text.brand}</div>
          <span className="version">v{__APP_VERSION__}</span>
        </div>
        <div className="tools">
          <div className="langs" role="group" aria-label={text.language}>
            {INSTALLED.map((item) => (
              <button key={item.id} type="button" className={lang === item.id ? 'nav-on' : 'ghost'} onClick={() => setLang(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <p className="kicker">{text.kicker}</p>
        </div>
      </header>

      {me && view !== 'signin' && view !== 'onboard' ? (
        <nav className="nav">
          {VIEWS.filter((item) => me.user.role === 'admin' || (item !== 'users' && item !== 'corpus')).map((item) => (
            <button key={item} type="button" className={view === item ? 'nav-on' : 'ghost'} onClick={() => loadAdmin(item)}>
              {text[item]}
            </button>
          ))}
          <button type="button" className="ghost" onClick={() => { void signOut() }}>{text.signOut}</button>
        </nav>
      ) : null}

      {view === 'signin' || !me ? (
        <section className="layout">
          <section className="notes">
            <p className="kicker">01 · {text.kicker}</p>
            <h1>{text.visual}</h1>
            <p>{text.visualBody}</p>
            <ul className="principles">
              <li><strong>{text.direction}</strong><span>{text.directionBody}</span></li>
              <li><strong>{text.flight}</strong><span>{text.flightBody}</span></li>
              <li><strong>{text.open}</strong><span>{text.openBody}</span></li>
            </ul>
          </section>
          <form className="card" onSubmit={signIn}>
            <p className="kicker">{text.signIn}</p>
            <h2>{text.desk}</h2>
            <label>{text.email}<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <label>{text.password}<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error ? <p className="error">{error}</p> : null}
            <button type="submit" disabled={busy}>{busy ? text.checking : text.enter}</button>
          </form>
        </section>
      ) : null}

      {view === 'onboard' && me ? (
        <form className="card narrow" onSubmit={step < 2 ? (event) => { event.preventDefault(); setStep(step + 1) } : finishOnboarding}>
          <p className="kicker">{text.onboarding}</p>
          <h2>{text.welcome}</h2>
          {step === 0 ? (
            <>
              <label>{text.homeCountry}<input value={homeCountry} onChange={(event) => setHomeCountry(event.target.value)} required /></label>
              <label>{text.language}
                <select value={tripLang} onChange={(event) => setTripLang(event.target.value as 'ar' | 'en' | 'de' | 'kk' | 'ru')}>
                  <option value="en">{text.english}</option>
                  <option value="de">{text.german}</option>
                  <option value="kk">{text.kazakh}</option>
                  <option value="ru">{text.russian}</option>
                  <option value="ar">{text.arabic}</option>
                </select>
              </label>
            </>
          ) : null}
          {step === 1 ? (
            <>
              <label>{text.budgetBand}
                <select value={band} onChange={(event) => setBand(Number(event.target.value))}>
                  {[500, 1000, 2000, 4000, 8000].map((amount) => <option key={amount} value={amount}>{amount} EUR</option>)}
                </select>
              </label>
              <label className="check"><input type="checkbox" checked={sharePlace} onChange={(event) => setSharePlace(event.target.checked)} /> {text.sharePlace}</label>
            </>
          ) : null}
          {step === 2 ? (
            <label className="check"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> {text.consentTrain}</label>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
          <button type="submit" disabled={busy}>{step < 2 ? text.next : text.finish}</button>
        </form>
      ) : null}

      {view === 'dashboard' && me ? (
        <section className="metrics">
          <article className="card"><p className="kicker">{text.trip}</p><h2>{text.brand}</h2><p>{homeCountry || me.survey?.homeCountry || text.board}</p></article>
          <article className="card"><p className="kicker">{text.total}</p><h2>{me.budgetTotal} EUR</h2></article>
          <article className="card"><p className="kicker">{text.unassigned}</p><h2>{me.unassigned} EUR</h2></article>
          <article className="card"><p className="kicker">{text.lastReading}</p><p>{reading?.say || text.noneYet}</p></article>
        </section>
      ) : null}

      {view === 'budget' && me ? (
        <form className="card narrow" onSubmit={saveBudget}>
          <p className="kicker">{text.budget}</p>
          <h2>{total} EUR</h2>
          <p>{text.unassigned}: {openAmount} EUR</p>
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
          <label>{text.month}<input value={month} onChange={(event) => setMonth(event.target.value)} /></label>
          <label>{text.party}<input type="number" min="1" value={party} onChange={(event) => setParty(Math.max(1, Math.floor(Number(event.target.value) || 1)))} /></label>
          <label className="check"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> {text.consentTrain}</label>
          {error ? <p className="error">{error}</p> : null}
          <button type="submit" disabled={busy}>{text.save}</button>
        </form>
      ) : null}

      {view === 'board' && me ? (
        <section className="panel">
          <div className="board-head">
            <div>
              <p className="kicker">02 · {text.board}</p>
              <h2>{text.fiveStops}</h2>
              <p className="account">{text.brand}</p>
            </div>
            <button type="button" onClick={readBoard} disabled={busy}>{busy ? text.readingNow : text.readBoard}</button>
          </div>
          <div className="board" ref={boardRef}>
            <svg className="flight" viewBox="0 0 640 80" aria-hidden="true">
              <path d="M40 58 C 180 8, 360 8, 600 50" fill="none" stroke="#520002" strokeWidth="1.5" strokeDasharray="5 7" />
            </svg>
            {cards.map((card) => (
              <div
                key={card.id}
                className="stop"
                style={{ left: `${(card.x / SPACE.width) * 100}%`, top: `${(card.y / SPACE.height) * 100}%`, background: card.color, color: inkOn(card.color) }}
                onPointerDown={(event) => {
                  dragId.current = card.id
                  event.currentTarget.setPointerCapture(event.pointerId)
                }}
                onPointerMove={(event) => {
                  if (dragId.current === card.id) moveCard(card.id, event.clientX, event.clientY)
                }}
                onPointerUp={() => {
                  if (dragId.current === card.id) {
                    dragId.current = null
                    void saveBoard(cardsRef.current)
                  }
                }}
              >
                <small>{card.step}</small>
                <input
                  value={card.label}
                  aria-label={card.id}
                  onChange={(event) => setCards((current) => current.map((item) => item.id === card.id ? { ...item, label: event.target.value.slice(0, 24) } : item))}
                  onBlur={() => { void saveBoard() }}
                />
              </div>
            ))}
          </div>
          {error ? <p className="error">{error}</p> : null}
        </section>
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
          <label>{text.say}
            <textarea value={note} maxLength={280} onChange={(event) => setNote(event.target.value)} />
          </label>
          {error ? <p className="error">{error}</p> : null}
          {reply ? <p className="reply">{reply}</p> : null}
          <button type="submit" disabled={busy || !note.trim()}>{text.send}</button>
        </form>
      ) : null}

      {view === 'reading' && me ? (
        <section className="card">
          <p className="kicker">03 · {text.reading}</p>
          <h2>{text.whatBoard}</h2>
          <p>{reading?.say || text.noneYet}</p>
          <ul>
            {(reading?.structures ?? []).map((structure) => (
              <li key={structure.type}>{structure.type} · {structure.members.join(', ')} · {structure.confidence}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {view === 'users' && me?.user.role === 'admin' ? (
        <section className="card">
          <p className="kicker">{text.admin}</p>
          <h2>{text.users}</h2>
          <ul>
            {users.map((person) => (
              <li key={person.id}>{person.role} · {person.budgetTotal} EUR</li>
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

      {view === 'corpus' && me?.user.role === 'admin' ? (
        <section className="card">
          <p className="kicker">{text.corpus}</p>
          <h2>{text.corpusCount}</h2>
          <p>{corpusCount}</p>
        </section>
      ) : null}

      <section className="swatches">
        <p className="kicker">{text.colour}</p>
        <div className="usage" aria-hidden="true">
          <i style={{ width: '18%', background: '#520002' }} />
          <i style={{ width: '14%', background: '#72080C' }} />
          <i style={{ width: '14%', background: '#635852' }} />
          <i style={{ width: '14%', background: '#121212' }} />
          <i style={{ width: '16%', background: '#F4EFEC' }} />
          <i style={{ width: '14%', background: '#BBAB9C' }} />
          <i style={{ width: '10%', background: '#3A050F' }} />
        </div>
        <ul>
          {PALETTE.map((swatch) => (
            <li key={swatch.hex}><span className="chip" style={{ background: swatch.hex }} />{swatch.name} {swatch.hex}</li>
          ))}
        </ul>
      </section>
    </main>
  )
}
