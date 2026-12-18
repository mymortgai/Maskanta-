import { useRef } from 'react'
import { CalendarPlus, ListPlus, Plus, UserPlus, X } from 'lucide-react'

const actions = [
  { href: '#clients/new', label: 'לקוח חדש', hint: 'פתיחת תיק ללקוח', icon: UserPlus, color: 'mint' },
  { href: '#calendar/new', label: 'פגישה חדשה', hint: 'קביעת פגישה ביומן', icon: CalendarPlus, color: 'blue' },
  { href: '#tasks/new', label: 'משימה חדשה', hint: 'תזכורת או משימה לביצוע', icon: ListPlus, color: 'blue' },
] as const

/** The "+" in the middle of the bottom bar: a sheet for adding a client, a meeting or a task. */
export function QuickAdd() {
  const sheet = useRef<HTMLDialogElement>(null)
  const close = () => sheet.current?.close()
  return <>
    <button type="button" className="quick-add" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
      <span className="quick-add-circle"><Plus size={26} aria-hidden="true" /></span>
      <span>חדש</span>
    </button>
    <dialog ref={sheet} className="quick-sheet" aria-labelledby="quick-sheet-title"
      onClick={event => { if (event.target === sheet.current) close() }}>
      <div className="quick-sheet-head">
        <h2 id="quick-sheet-title">מה להוסיף?</h2>
        <button type="button" className="icon-button" aria-label="סגירה" onClick={close}><X size={20} /></button>
      </div>
      <nav aria-label="הוספה מהירה">
        {actions.map(action => <a key={action.href} href={action.href} onClick={close}>
          <span className={`icon-tile ${action.color}`}><action.icon size={22} aria-hidden="true" /></span>
          <strong>{action.label}</strong>
          <small>{action.hint}</small>
        </a>)}
      </nav>
    </dialog>
  </>
}
