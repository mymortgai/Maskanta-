import { useState } from 'react'
import { ArrowLeft, Search, Star } from 'lucide-react'
import { calculators, type Calculator } from '../catalog'

export function CalculatorLink({ item }: { item: Calculator }) {
  return (
    <a className="calculator-card" href={`#calculator/${item.id}`}>
      <span className={`icon-tile ${item.color}`}><item.icon size={22} /></span>
      <span className="calculator-copy"><strong>{item.name}</strong><small>{item.description}</small></span>
      <ArrowLeft className="card-arrow" size={17} aria-hidden="true" />
    </a>
  )
}

export function CalculatorLibrary({ favorites, toggleFavorite }: {
  favorites: ReadonlySet<Calculator['id']>
  toggleFavorite: (id: Calculator['id']) => void
}) {
  const [query, setQuery] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const results = calculators.filter(item =>
    (!favoritesOnly || favorites.has(item.id)) &&
    [item.name, item.category, item.description].some(value => value.includes(query.trim())),
  )
  const categories = [...new Set(results.map(item => item.category))]

  return (
    <>
      <h1>מחשבונים</h1>
      <p className="intro">בחרו כלי לפי סוג החישוב.</p>
      <div className="filters">
        <label className="search"><Search size={19} aria-hidden="true" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="חיפוש מחשבון" aria-label="חיפוש מחשבון" />
        </label>
        <button className="pill" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>מועדפים</button>
      </div>
      {categories.map(category => (
        <section key={category} className="category">
          <h2>{category}</h2>
          {results.filter(item => item.category === category).map(item => (
            <div className="library-row" key={item.id}>
              <CalculatorLink item={item} />
              <button className="icon-button favorite" aria-pressed={favorites.has(item.id)}
                aria-label={`${item.name} · מועדף`} onClick={() => toggleFavorite(item.id)}>
                <Star size={20} />
              </button>
            </div>
          ))}
        </section>
      ))}
      {results.length === 0 && <p className="panel" role="status">לא נמצאו מחשבונים.</p>}
    </>
  )
}

export function CalculatorDetails({ item }: { item: Calculator }) {
  return (
    <>
      <h1>{item.name}</h1>
      <p className="intro">{item.description}</p>
      <section className="panel">
        <h2>נתונים לחישוב</h2>
        <ul className="field-list">{item.fields.map(field => <li key={field}>{field}</li>)}</ul>
      </section>
      <p className="notice">תצוגת מבנה המחשבון. הזנת נתונים וחישוב יתווספו בשלב הבא.</p>
    </>
  )
}
