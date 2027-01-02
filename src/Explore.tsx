import { useState } from 'react'
import { copy, type Lang } from './i18n'
import { ALEXANDRIA_PHOTOS, CAIRO_PHOTOS, CARD_CREDITS, SHARM_PHOTOS, SIWA_PHOTOS, DESTINATIONS, findDestinations, type Filter, type Kind } from './trips'

const SCENES: Record<Kind, string> = {
  city: 'M0 120V84h30V60h26v24h14V40h30v44h12V66h28v18h20V50l14-14 14 14v34h22V70h30v50z',
  coast: 'M0 120V86c30-14 50 14 80 0s50 14 80 0 50 14 80 0v34z',
  shopping: 'M70 120V50h100v70zM100 50V36a20 20 0 0 1 40 0v14h-10V36a10 10 0 0 0-20 0v14z',
  nature: 'M0 120V96l50-56 34 36 46-56 50 60 24-22 36 34v28z',
}

const GALLERIES = ['cairo', 'alexandria', 'sharm', 'siwa']

export function Explore({ lang, onPick }: { lang: Lang; onPick: (name: string) => void }) {
  const text = copy(lang)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Filter>('all')
  const [gallery, setGallery] = useState('cairo')
  const places = findDestinations(query, kind)
  return (
    <>
    <section className="explore" aria-labelledby="explore-title">
      <div>
        <h2 id="explore-title">{text.explore}</h2>
        <p className="account">{text.exploreNote}</p>
      </div>
      <div className="filters">
        <div className="langs" role="group" aria-label={text.explore}>
          {(['all', 'city', 'coast', 'nature', 'shopping'] as const).map((item) => (
            <button key={item} type="button" aria-pressed={kind === item} className={kind === item ? 'nav-on' : 'ghost'} onClick={() => setKind(item)}>{text[item]}</button>
          ))}
        </div>
        <input type="search" aria-label={text.filter} placeholder={text.filter} value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {places.length ? (
        <ul className="places">
          {places.map((place) => (
            <li key={place.id}>
              <button type="button" className="place" onClick={() => onPick(place.name[lang])}>
                {place.photo ? <img src={place.photo} alt="" width={480} height={240} loading="lazy" decoding="async" /> : <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" style={{ background: place.tone }} aria-hidden="true">
                  <circle cx="186" cy="34" r="16" fill="#FF6F4D" />
                  <path d={SCENES[place.kind]} fill="#3DD6C6" fillOpacity="0.55" />
                </svg>}
                <span className="place-text">
                  <strong>{place.name[lang]}</strong>
                  <span>{place.country[lang]} · {text[place.kind]}</span>
                  {place.spots ? <span className="spots">{place.spots[lang]}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty" role="status">
          <p>{text.noMatch}</p>
          <button type="button" className="ghost" onClick={() => { setQuery(''); setKind('all') }}>{text.clear}</button>
        </div>
      )}
      <details className="credits">
        <summary>{text.credits}</summary>
        <ul>
          {CARD_CREDITS.map((credit) => (
            <li key={credit.id}>
              {DESTINATIONS.find((place) => place.id === credit.id)!.name[lang]}: <a href={credit.source} target="_blank" rel="noreferrer">{credit.artist}</a> · {credit.licenseUrl ? <a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a> : credit.license} · {text.photoNote}
            </li>
          ))}
        </ul>
      </details>
    </section>
    {[
      { id: 'cairo', title: text.cairoTitle, plan: text.cairoPlan, photos: CAIRO_PHOTOS },
      { id: 'alexandria', title: text.alexTitle, plan: text.alexPlan, photos: ALEXANDRIA_PHOTOS },
      { id: 'sharm', title: text.sharmTitle, plan: text.sharmPlan, photos: SHARM_PHOTOS },
      { id: 'siwa', title: text.siwaTitle, plan: text.siwaPlan, photos: SIWA_PHOTOS },
    ].filter(({ id }) => id === gallery).map(({ id, title, plan, photos }) => (
    <section className="explore" key="gallery" aria-labelledby={`${id}-title`}>
      <div className="filters">
        <h2 id={`${id}-title`}>{title}</h2>
        <button type="button" onClick={() => onPick(DESTINATIONS.find((place) => place.id === id)!.name[lang])}>{plan}</button>
      </div>
      <div className="langs" role="group" aria-label={text.galleries}>
        {GALLERIES.map((item) => (
          <button key={item} type="button" aria-pressed={gallery === item} className={gallery === item ? 'nav-on' : 'ghost'} onClick={() => setGallery(item)}>
            {DESTINATIONS.find((place) => place.id === item)!.name[lang]}
          </button>
        ))}
      </div>
      <ul className="gallery">
        {photos.map((photo) => (
          <li key={photo.src}>
            <figure>
              <img src={photo.src} alt={photo.caption[lang]} width={640} height={400} loading="lazy" decoding="async" />
              <figcaption>
                <strong>{photo.caption[lang]}</strong>
                <small><a href={photo.source} target="_blank" rel="noreferrer">{photo.artist}</a> · {photo.licenseUrl ? <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a> : photo.license} · {text.photoNote}</small>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
    ))}
    </>
  )
}
