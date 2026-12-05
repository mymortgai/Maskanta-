import { useState } from 'react'
import { ArrowLeft, Banknote, Bookmark, ChevronDown, CirclePercent, House, Layers, Search, SlidersHorizontal, Star } from 'lucide-react'
import { calculators, type Calculator } from '../catalog'

const libraryCategories = [
  { name: 'עסקה ומימון', icon: House },
  { name: 'הכנסה והחזר', icon: Banknote },
  { name: 'ריביות והחזרים', icon: CirclePercent },
  { name: 'כלים מתקדמים', icon: SlidersHorizontal },
] as const satisfies readonly { name: Calculator['category']; icon: typeof House }[]

export type RecentCalculation = { id: number; calculator: string; input: Record<string, string> }

export function CalculatorLibrary({ favorites, toggleFavorite, recents, onOpenRecent }: {
  favorites: ReadonlySet<Calculator['id']>
  toggleFavorite: (id: Calculator['id']) => void
  recents: RecentCalculation[]
  onOpenRecent: (recent: RecentCalculation) => void
}) {
  const [query, setQuery] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [category, setCategory] = useState<Calculator['category']>()
  const [showAll, setShowAll] = useState(false)
  const searchTerm = query.trim()
  const browsing = !searchTerm && !favoritesOnly && !category
  const results = searchTerm || favoritesOnly || category
    ? calculators.filter(item =>
      (!favoritesOnly || favorites.has(item.id)) &&
      (searchTerm
        ? [item.name, item.category, item.description].some(value => value.includes(searchTerm))
        : favoritesOnly || item.category === category),
    )
    : [...calculators].sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id)))
  const heading = searchTerm ? 'תוצאות חיפוש' : favoritesOnly ? 'מחשבונים מועדפים' : category ?? (showAll ? 'כל המחשבונים' : 'גישה מהירה')
  const displayed = browsing && !showAll ? results.slice(0, 4) : results

  return (
    <>
      <header className="page-header"><h1>כלים</h1></header>
      <div className="tool-shortcuts">
        <a className="panel tool-feature tool-feature-primary" href="#mixes">
          <span className="icon-tile mint"><Layers size={22} aria-hidden="true" /></span>
          <span className="calculator-copy"><strong>בניית תמהיל</strong><small>מסלולים, החזר חודשי, תרחישים ולוח סילוקין</small></span>
          <ArrowLeft className="card-arrow" size={17} aria-hidden="true" />
        </a>
        <a className="panel tool-feature" href="#saved">
          <span className="icon-tile blue"><Bookmark size={22} aria-hidden="true" /></span>
          <span className="calculator-copy"><strong>חישובים שמורים</strong><small>חישובים ותמהילים ששמרת</small></span>
          <ArrowLeft className="card-arrow" size={17} aria-hidden="true" />
        </a>
      </div>
      <div className="filters library-search">
        <label className="search"><Search size={19} aria-hidden="true" />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="חיפוש מחשבון" aria-label="חיפוש מחשבון" />
        </label>
        <button type="button" className="pill library-favorites" aria-pressed={favoritesOnly}
          onClick={() => setFavoritesOnly(!favoritesOnly)}><Star size={17} aria-hidden="true" />מועדפים</button>
      </div>
      <div className="library-categories" role="group" aria-label="קטגוריות מחשבונים">
        {libraryCategories.map(({ name, icon: Icon }) => (
          <button type="button" className="pill" key={name} aria-pressed={!searchTerm && !favoritesOnly && category === name}
            onClick={() => {
              setCategory(!searchTerm && !favoritesOnly && category === name ? undefined : name)
              setQuery('')
              setFavoritesOnly(false)
            }}><Icon size={17} aria-hidden="true" />{name}</button>
        ))}
      </div>
      <section className="category" aria-labelledby="library-heading">
        <div className="library-heading">
          <h2 id="library-heading">{heading}</h2>
          {browsing && <button type="button" className="pill library-expand" aria-expanded={showAll} aria-controls="library-results"
            onClick={() => setShowAll(!showAll)}>{showAll ? 'הצג פחות' : 'כל המחשבונים'}<ChevronDown size={16} aria-hidden="true" /></button>}
        </div>
        {results.length === 0 ? <p className="panel" role="status">{favoritesOnly && !searchTerm
          ? 'לחץ על כוכב בכרטיס מחשבון כדי להוסיף אותו למועדפים.'
          : 'לא נמצאו מחשבונים.'}</p> : (
          <ul className="library-grid" id="library-results">
            {displayed.map(item => (
              <li className="panel library-tile" key={item.id}>
                <a href={`#calculator/${item.id}`} className="library-tile-link">
                  <span className={`icon-tile ${item.color}`}><item.icon size={20} aria-hidden="true" /></span>
                  <strong>{item.name}</strong>
                </a>
                <button type="button" className="icon-button favorite" aria-pressed={favorites.has(item.id)}
                  aria-label={`${item.name} · מועדף`} onClick={() => toggleFavorite(item.id)}>
                  <Star size={17} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {recents.length > 0 && <section className="category">
        <h2>חישובים אחרונים</h2>
        <ul className="row-list panel">{recents.map(recent => {
          const calculator = calculators.find(item => item.id === recent.calculator)
          return calculator && <li key={recent.id}>
            <button className="row-link row-button" onClick={() => onOpenRecent(recent)}>
              <span className={`icon-tile ${calculator.color}`}><calculator.icon size={18} aria-hidden="true" /></span>
              <span className="row-main"><strong>{calculator.name}</strong></span>
              <ArrowLeft size={17} aria-hidden="true" />
            </button>
          </li>
        })}</ul>
      </section>}
    </>
  )
}
