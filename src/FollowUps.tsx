import { useEffect, useState, type FormEvent } from 'react'
import { copy, type Lang } from './i18n'

type Task = 'docs' | 'transport' | 'stay'
type Saved = { done: Task[]; feedback: { rating: number; comment: string } | null }
type Props = {
  lang: Lang
  token: string
  hasPlace: boolean
  hasMonth: boolean
  hasBudget: boolean
  onOpen: (view: 'dashboard' | 'survey' | 'budget') => void
}

export function FollowUps({ lang, token, hasPlace, hasMonth, hasBudget, onOpen }: Props) {
  const text = copy(lang)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [rating, setRating] = useState('')
  const [comment, setComment] = useState('')
  const [thanks, setThanks] = useState(false)

  async function call(body?: object): Promise<Saved> {
    const response = await fetch('/api/followups', {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    const result = await response.json() as { followUps?: Saved }
    if (!response.ok || !result.followUps) throw new Error('followups')
    return result.followUps
  }

  useEffect(() => {
    let live = true
    setError(false)
    call().then((next) => {
      if (!live) return
      setSaved(next)
      setRating(next.feedback ? String(next.feedback.rating) : '')
      setComment(next.feedback?.comment ?? '')
    }).catch(() => { if (live) setError(true) })
    return () => { live = false }
  }, [token, attempt])

  async function save(body: object) {
    setBusy(true)
    setError(false)
    try {
      setSaved(await call(body))
      return true
    } catch {
      setError(true)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault()
    setThanks(await save({ feedback: { rating: Number(rating), comment } }))
  }

  const steps = [
    { label: text.fuPlace, done: hasPlace, view: 'dashboard' },
    { label: text.fuMonth, done: hasMonth, view: 'survey' },
    { label: text.fuBudget, done: hasBudget, view: 'budget' },
  ] as const
  const tasks = [['docs', text.fuDocs], ['transport', text.fuTransport], ['stay', text.fuStay]] as const
  const total = steps.length + tasks.length
  const count = steps.filter((step) => step.done).length + (saved?.done.length ?? 0)

  return (
    <section className="followups">
      <div className="card">
        <p className="kicker">{text.followUps}</p>
        <h2>{text.fuLead}</h2>
        {error ? <p className="error" role="alert">{text.unreachable}</p> : null}
        {!saved ? (
          error ? <button type="button" className="ghost" onClick={() => setAttempt(attempt + 1)}>{text.fuRetry}</button> : <p role="status">{text.fuLoading}</p>
        ) : (
          <>
            <div className="fu-progress">
              <progress value={count} max={total} aria-label={text.followUps} />
              <span aria-live="polite">{count} / {total} {text.fuDone}</span>
            </div>
            <ul className="fu-list">
              {steps.map((step) => (
                <li key={step.view}>
                  <span className={step.done ? 'fu-done' : ''}><span aria-hidden="true">{step.done ? '✓' : '○'}</span> {step.label}{step.done ? <span className="sr"> ({text.fuDone})</span> : null}</span>
                  {step.done ? null : <button type="button" className="ghost" aria-label={`${text.fuOpen}: ${step.label}`} onClick={() => onOpen(step.view)}>{text.fuOpen}</button>}
                </li>
              ))}
              {tasks.map(([task, label]) => {
                const done = saved.done.includes(task)
                return (
                  <li key={task}>
                    <label className={`check${done ? ' fu-done' : ''}`}>
                      <input type="checkbox" checked={done} disabled={busy} onChange={(event) => { void save({ task, done: event.target.checked }) }} />
                      {label}
                    </label>
                  </li>
                )
              })}
            </ul>
            {count === total ? <p role="status">{text.fuAllDone}</p> : null}
          </>
        )}
      </div>
      {saved ? (
        <form className="card" onSubmit={send}>
          <h2>{text.fuAfter}</h2>
          <label>{text.fuRating}
            <select value={rating} required onChange={(event) => { setRating(event.target.value); setThanks(false) }}>
              <option value="" disabled>{text.fuChoose}</option>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
            </select>
          </label>
          <label>{text.fuComment}
            <textarea value={comment} maxLength={500} rows={3} onChange={(event) => { setComment(event.target.value); setThanks(false) }} />
          </label>
          {thanks ? <p role="status">{text.fuThanks}</p> : null}
          <button type="submit" disabled={busy || !rating}>{text.fuSend}</button>
        </form>
      ) : null}
    </section>
  )
}
