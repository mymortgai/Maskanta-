import { useSyncExternalStore } from 'react'
import { ArrowLeft, History, House, WifiOff } from 'lucide-react'
import type { RecentCalculation } from '../App'
import { calculators } from '../catalog'
import { CalculatorLink } from './Calculators'

function subscribeToConnection(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

const isOffline = () => !navigator.onLine

export function Home({ recents, onOpen }: { recents: RecentCalculation[]; onOpen: (entry: RecentCalculation) => void }) {
  const offline = useSyncExternalStore(subscribeToConnection, isOffline)
  return (
    <>
      <section className="hero">
        <div className="hero-icon"><House size={29} aria-hidden="true" /></div>
        {offline && <span className="offline" role="status"><WifiOff size={15} aria-hidden="true" /> פועל ללא אינטרנט</span>}
        <h1>מתכננים משכנתא</h1>
        <p>בודקים מימון, מעריכים החזר ובוחנים תמהילים לפני קבלת החלטה.</p>
        <div className="hero-actions">
          <a className="hero-action" href="#calculators">פתיחת מחשבון <ArrowLeft size={17} /></a>
          <a className="exercise-link" href="#exercise">פתיחת תרגול לדוגמה</a>
        </div>
      </section>
      <section className="section">
        <div className="section-heading">
          <h2>מחשבונים נפוצים</h2>
          <a href="#calculators">לכל המחשבונים <ArrowLeft size={15} /></a>
        </div>
        <div className="quick-grid">{calculators.slice(0, 4).map(item => <CalculatorLink item={item} key={item.id} />)}</div>
      </section>
      <section className="section">
        <h2>חישובים אחרונים</h2>
        {recents.length === 0 ? <div className="panel empty-inline"><History size={23} aria-hidden="true" /><span>אין חישובים אחרונים</span></div> :
          <ul className="recent-list">{recents.map(entry => {
            const calculator = calculators.find(item => item.id === entry.draft.calculator)
            return calculator && <li key={entry.id}>
              <button className="calculator-card recent-button" onClick={() => onOpen(entry)}>
                <span className={`icon-tile ${calculator.color}`}><calculator.icon size={20} aria-hidden="true" /></span>
                <strong>{calculator.name}</strong><ArrowLeft className="card-arrow" size={17} aria-hidden="true" />
              </button>
            </li>
          })}</ul>}
      </section>
    </>
  )
}

const exercise = [
  { label: 'מחיר הנכס', amount: '1,015,000 ₪' },
  { label: 'שווי מוכר לבנק', amount: '1,015,000 ₪' },
  { label: 'סכום הלוואה', amount: '761,250 ₪' },
]

export function Exercise({ onOpen }: { onOpen: () => void }) {
  return (
    <>
      <h1>תרגול לדוגמה</h1>
      <p className="intro">נתוני דמה לעסקת רכישה.</p>
      <dl className="panel exercise-data">
        {exercise.map(({ label, amount }) => (
          <div key={label}><dt>{label}</dt><dd><bdi>{amount}</bdi></dd></div>
        ))}
      </dl>
      <a className="back" href="#calculator/financing" onClick={onOpen}>למסך מימון והון עצמי <ArrowLeft size={17} /></a>
    </>
  )
}
