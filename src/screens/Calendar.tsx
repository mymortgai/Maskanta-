import { AgendaSwitch } from './Agenda'
import { useState, type FormEvent } from 'react'
import { CalendarPlus, ChevronLeft, ChevronRight, MapPin, Navigation, Plus, Trash2 } from 'lucide-react'
import { meetingIcs, monthGrid } from '../storage/ics'
import { writeFile } from '../storage/exportFile'
import type { Vault } from '../storage/useVault'
import {
  addDays, localDate, logged, meetingTypes, moveStage, newId, stageLabels, stages,
  type Client, type Crm, type Meeting, type MeetingType,
} from '../storage/crm'
import { crmOf, dayLabel, Locked } from './crmShared'
import { stageTemplates } from '../storage/workspace'

function weekStart(date: string) {
  return addDays(date, -new Date(date + 'T12:00:00').getDay())
}

export function Calendar({ vault, adding, clientId }: { vault: Vault; adding: boolean; clientId?: string }) {
  const today = localDate()
  const [selected, setSelected] = useState(today)
  const [view, setView] = useState<'week' | 'month'>('week')
  const crm = crmOf(vault)
  if (!crm) return <><h1>יומן</h1><Locked vault={vault} /></>
  const month = selected.slice(0, 7)
  const days = view === 'week' ? Array.from({ length: 7 }, (_, index) => addDays(weekStart(selected), index)) : monthGrid(month)
  const shiftMonth = (step: number) => {
    const date = new Date(`${month}-01T12:00:00`)
    date.setMonth(date.getMonth() + step)
    setSelected(localDate(date))
  }
  const meetings = crm.meetings.filter(item => item.date === selected).sort((a, b) => a.time.localeCompare(b.time))

  return (
    <>
      <div className="title-row">
        <h1>יומן</h1>
        {!adding && <a className="calculate-button quick-action" href="#calendar/new"><Plus size={18} aria-hidden="true" />פגישה חדשה</a>}
      </div>
      <AgendaSwitch active="calendar" />
      {adding && <MeetingForm vault={vault} clients={crm.clients} clientId={clientId} date={selected < today ? today : selected} />}
      <div className="calendar-layout wide-layout">
      <section className="panel week">
        <div className="rate-mode" role="group" aria-label="תצוגת היומן">
          <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>שבוע</button>
          <button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>חודש</button>
        </div>
        <div className="week-nav">
          <button className="icon-button" aria-label={view === 'week' ? 'השבוע הקודם' : 'החודש הקודם'}
            onClick={() => view === 'week' ? setSelected(addDays(selected, -7)) : shiftMonth(-1)}><ChevronRight size={20} /></button>
          <strong>{dayLabel(selected, { month: 'long', year: 'numeric' })}</strong>
          <button className="icon-button" aria-label={view === 'week' ? 'השבוע הבא' : 'החודש הבא'}
            onClick={() => view === 'week' ? setSelected(addDays(selected, 7)) : shiftMonth(1)}><ChevronLeft size={20} /></button>
        </div>
        {view === 'month' && <div className="week-days month-head" aria-hidden="true">
          {days.slice(0, 7).map(day => <span key={day}>{dayLabel(day, { weekday: 'narrow' })}</span>)}
        </div>}
        <div className={view === 'week' ? 'week-days' : 'week-days month-days'}>{days.map(day => {
          const count = crm.meetings.filter(item => item.date === day).length
          return (
            <button key={day} aria-pressed={day === selected}
              className={[day === today && 'today', view === 'month' && !day.startsWith(month) && 'outside'].filter(Boolean).join(' ') || undefined}
              onClick={() => setSelected(day)}>
              {view === 'week' && <span aria-hidden="true">{dayLabel(day, { weekday: 'narrow' })}</span>}
              <strong aria-hidden="true">{dayLabel(day, { day: 'numeric' })}</strong>
              <span className="visually-hidden">{dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })}, {count} פגישות</span>
              <i className={count ? 'has-meetings' : undefined} aria-hidden="true" />
            </button>
          )
        })}</div>
        {selected !== today && <button className="pill secondary-action" onClick={() => setSelected(today)}>חזרה להיום</button>}
      </section>
      <section className="section calendar-day">
        <h2>{dayLabel(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {meetings.length === 0 ? <p className="panel quiet">אין פגישות ביום הזה.</p> :
          <div className="meeting-list">{meetings.map(meeting => <MeetingCard key={meeting.id} vault={vault} crm={crm} meeting={meeting} />)}</div>}
      </section>
      </div>
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </>
  )
}

function MeetingForm({ vault, clients, clientId, date: initialDate }: { vault: Vault; clients: Client[]; clientId?: string; date: string }) {
  const [form, setForm] = useState({ clientId: clientId ?? '', type: 'intro' as MeetingType, date: initialDate, time: '10:00', minutes: '60', location: '', notes: '' })
  const set = (change: Partial<typeof form>) => setForm({ ...form, ...change })
  const minutes = Number(form.minutes)
  const valid = form.date && /^\d{2}:\d{2}$/.test(form.time) && Number.isInteger(minutes) && minutes >= 5 && minutes <= 600

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid) return
    const meeting: Meeting = { id: newId(), type: form.type, date: form.date, time: form.time, minutes,
      location: form.location.trim(), notes: form.notes.trim(), ...form.clientId && { clientId: form.clientId } }
    const done = await vault.crm(crm => ({
      ...crm, meetings: [...crm.meetings, meeting],
      clients: crm.clients.map(item => item.id === meeting.clientId
        ? logged(item, `נקבעה פגישה: ${meetingTypes[meeting.type]}, ${dayLabel(meeting.date)} ${meeting.time}`) : item),
    }))
    if (done) window.location.hash = meeting.clientId && clientId ? `client/${meeting.clientId}` : 'calendar'
  }

  return (
    <form className="panel calc-form" onSubmit={save}>
      <h2>פגישה חדשה</h2>
      <div className="mix-fields">
        <label className="calc-field">לקוח
          <select value={form.clientId} onChange={event => set({ clientId: event.target.value })}>
            <option value="">ללא לקוח</option>
            {clients.filter(item => item.stage !== 'closed' || item.id === clientId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="calc-field">סוג
          <select value={form.type} onChange={event => set({ type: event.target.value as MeetingType })}>
            {(Object.keys(meetingTypes) as MeetingType[]).map(item => <option key={item} value={item}>{meetingTypes[item]}</option>)}
          </select>
        </label>
        <label className="calc-field">תאריך<input type="date" required value={form.date} onChange={event => set({ date: event.target.value })} /></label>
        <label className="calc-field">שעה<input type="time" required value={form.time} onChange={event => set({ time: event.target.value })} /></label>
        <label className="calc-field">משך בדקות<input inputMode="numeric" value={form.minutes} onChange={event => set({ minutes: event.target.value.replace(/\D/g, '').slice(0, 3) })} /></label>
        <label className="calc-field">מיקום<input value={form.location} maxLength={160} onChange={event => set({ location: event.target.value })} /></label>
      </div>
      <label className="calc-field">הערות<textarea rows={2} maxLength={2000} value={form.notes} onChange={event => set({ notes: event.target.value })} /></label>
      <div className="entry-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy || !valid}>שמירת פגישה</button>
        <a className="pill secondary-action cancel-link" href={clientId ? `#client/${clientId}` : '#calendar'}>ביטול</a>
      </div>
    </form>
  )
}

function MeetingCard({ vault, crm, meeting }: { vault: Vault; crm: Crm; meeting: Meeting }) {
  const [summarizing, setSummarizing] = useState(false)
  const [summary, setSummary] = useState(meeting.summary ?? '')
  const [task, setTask] = useState('')
  const [advance, setAdvance] = useState(false)
  const client = crm.clients.find(item => item.id === meeting.clientId)
  const next = client && stages.at(stages.indexOf(client.stage) + 1)
  const end = new Date(`${meeting.date}T${meeting.time}:00`)
  end.setMinutes(end.getMinutes() + meeting.minutes)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const done = await vault.crm(current => {
      let result: Crm = { ...current, meetings: current.meetings.map(item => item.id === meeting.id ? { ...item, summary: summary.trim() || undefined } : item) }
      if (client && summary.trim()) result = { ...result, clients: result.clients.map(item => item.id === client.id
        ? logged(item, `סיכום ${meetingTypes[meeting.type]}: ${summary.trim()}`.slice(0, 500)) : item) }
      if (task.trim()) result = { ...result, tasks: [{ id: newId(), title: task.trim(), done: false, created: Date.now(),
        due: addDays(localDate(), 2), ...client && { clientId: client.id } }, ...result.tasks] }
      if (client && advance && next) result = moveStage(result, client.id, next, undefined, undefined, stageTemplates(vault.data?.workspace))
      return result
    })
    if (done) {
      setSummarizing(false)
      setTask('')
      setAdvance(false)
    }
  }

  return (
    <article className="panel meeting">
      <div className="meeting-head">
        <bdi className="row-time">{meeting.time}–{end.toTimeString().slice(0, 5)}</bdi>
        <div className="row-main">
          <strong>{client ? <a href={`#client/${client.id}`}>{client.name}</a> : meetingTypes[meeting.type]}</strong>
          <small>{meetingTypes[meeting.type]}{meeting.location && <> · <MapPin size={12} aria-hidden="true" /> {meeting.location}</>}</small>
        </div>
        {meeting.location && <a className="icon-button" href={`https://waze.com/ul?q=${encodeURIComponent(meeting.location)}&navigate=yes`}
          target="_blank" rel="noreferrer" aria-label={`ניווט ב־Waze אל ${meeting.location}`}><Navigation size={19} /></a>}
        <button className="icon-button" aria-label="הוספה ליומן בטלפון" onClick={() => {
          const title = `${meetingTypes[meeting.type]}${client ? ` · ${client.name}` : ''}`
          void writeFile(`meeting-${meeting.date}.ics`, meetingIcs(meeting, title), 'text/calendar')
        }}><CalendarPlus size={19} aria-hidden="true" /></button>
        <button className="icon-button quiet-button" disabled={vault.busy} aria-label="מחיקת הפגישה"
          onClick={() => void vault.crm(current => ({ ...current, meetings: current.meetings.filter(item => item.id !== meeting.id) }))}>
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
      {meeting.notes && <p className="meeting-notes">{meeting.notes}</p>}
      {meeting.summary && !summarizing && <p className="meeting-summary"><strong>סיכום:</strong> {meeting.summary}</p>}
      {summarizing ? <form className="calc-form" onSubmit={save}>
        <label className="calc-field">סיכום הפגישה<textarea rows={3} maxLength={2000} value={summary} onChange={event => setSummary(event.target.value)} /></label>
        <label className="calc-field">משימת המשך (לא חובה)<input value={task} maxLength={160} onChange={event => setTask(event.target.value)} /></label>
        {next && <label className="mix-check"><input type="checkbox" checked={advance} onChange={event => setAdvance(event.target.checked)} />
          מעבר לשלב {stageLabels[next]}</label>}
        <div className="entry-actions">
          <button className="pill secondary-action" type="submit" disabled={vault.busy}>שמירת סיכום</button>
          <button className="pill secondary-action" type="button" onClick={() => setSummarizing(false)}>ביטול</button>
        </div>
      </form> : <button className="pill secondary-action" onClick={() => setSummarizing(true)}>{meeting.summary ? 'עריכת סיכום' : 'סיכום פגישה'}</button>}
    </article>
  )
}
