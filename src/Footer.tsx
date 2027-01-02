import contact from './contact.json'
import { copy, type Lang } from './i18n'

export function Footer({ lang }: { lang: Lang }) {
  const text = copy(lang)
  return (
    <footer className="footer">
      <p className="copyright">© {new Date().getFullYear()} <bdi>{text.brand} · {contact.company}</bdi></p>
      <h2 id="contact-title">{text.contact}</h2>
      <address aria-labelledby="contact-title">
        <ul>
          <li><a href={`mailto:${contact.email}`} dir="ltr">{contact.email}</a></li>
          {contact.phone ? <li><a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} dir="ltr" aria-label={`${text.phone}: ${contact.phone}`}>{contact.phone}</a></li> : null}
          {new URL(contact.website).host === window.location.host ? null : <li><a href={contact.website} target="_blank" rel="noreferrer" dir="ltr" aria-label={`${text.website}: ${new URL(contact.website).host}`}>{new URL(contact.website).host}</a></li>}
          <li>{text.contactPlace}</li>
        </ul>
      </address>
    </footer>
  )
}
