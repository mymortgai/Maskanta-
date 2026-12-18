import { useState, type FormEvent } from 'react'
import { CalendarDays, CalendarPlus, ChevronDown, ChevronLeft, ListChecks, MapPin, Search, ShieldAlert, UserPlus, UsersRound } from 'lucide-react'
import { backupAge, backupDue, documentsDueForReview } from '../storage/workspace'
import { useBankData } from '../storage/BankData'
import type { Vault } from '../storage/useVault'
import { attention, localDate, meetingTypes, pipeline, stageLabels, taskActionDate, taskGroup } from '../storage/crm'
import { clientName, crmOf, Locked, StageChip } from './crmShared'
import { TaskRow } from './Tasks'
import { TodayIncome } from './Fees'
import { desktopQuery, useMedia } from '../useMedia'

function greeting(hour: number) {
  if (hour < 12) return 'בוקר טוב'
  if (hour < 17) return 'צהריים טובים'
  return 'ערב טוב'
}

export function Today({ vault }: { vault: Vault }) {
  const { rate } = useBankData()
  const now = new Date()
  const today = localDate(now)
  const crm = crmOf(vault)
  const prime = rate.value + 1.5
  const desktop = useMedia(desktopQuery)
  const [query, setQuery] = useState('')
  const date = now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    window.location.hash = query.trim() ? `clients/search/${encodeURIComponent(query.trim())}` : 'clients'
  }

  if (desktop) return (
    <>
      <header className="today-desk-head">
        <div><h1>{greeting(now.getHours())}</h1><p>{date}</p></div>
        {crm && <form role="search" onSubmit={search}>
          <label className="search"><Search size={19} aria-hidden="true" />
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="חיפוש לקוח" placeholder="חיפוש לקוח לפי שם או טלפון" />
          </label>
        </form>}
      </header>
      {!crm ? <Locked vault={vault} /> : <TodayLists vault={vault} crm={crm} today={today} desktop />}
    </>
  )

  return (
    <>
      <header className="today-header">
        <div className="today-intro">
          <div>
            <h1>{greeting(now.getHours())}</h1>
            <p>{date}</p>
          </div>
        </div>
        <a className="today-rate" href="#settings">פריים <bdi>{prime.toFixed(2)}%</bdi><ChevronLeft size={15} aria-hidden="true" /></a>
        {crm && <div className="quick-actions">
          <a className="quick-action today-primary" href="#clients/new"><UserPlus size={18} aria-hidden="true" />לקוח חדש</a>
          <a className="quick-action today-secondary" href="#calendar/new"><CalendarPlus size={18} aria-hidden="true" />פגישה חדשה</a>
        </div>}
      </header>
      {!crm ? <Locked vault={vault} /> : <TodayLists vault={vault} crm={crm} today={today} />}
    </>
  )
}

function TodayLists({ vault, crm, today, desktop = false }: { vault: Vault; crm: NonNullable<ReturnType<typeof crmOf>>; today: string; desktop?: boolean }) {
  const meetings = crm.meetings.filter(item => item.date === today).sort((a, b) => a.time.localeCompare(b.time))
  const tasks = crm.tasks.filter(task => !task.done && ['overdue', 'today'].includes(taskGroup(task, today)))
    .sort((a, b) => (taskActionDate(a) ?? '').localeCompare(taskActionDate(b) ?? '') ||
      Number(b.priority === 'urgent') - Number(a.priority === 'urgent'))
  const flagged = crm.clients.flatMap(client => {
    const reason = attention(client, crm.tasks, today)
    return reason ? [{ client, reason }] : []
  })
  const counts = pipeline(crm.clients).filter(item => item.count > 0)
  const open = counts.reduce((sum, item) => sum + item.count, 0)
  const most = Math.max(1, ...counts.map(item => item.count))

  const workspace = vault.data?.workspace
  const age = backupAge(workspace)
  const review = crm.clients.filter(client => documentsDueForReview(client, workspace))
  const pipelineList = <ul className="pipeline">{counts.map(({ stage, count }) => (
    <li key={stage}>
      <a href={`#clients/stage/${stage}`}>
        <span>{stageLabels[stage]}</span>
        <span className="pipeline-bar"><span style={{ width: `${count / most * 100}%` }} /></span>
        <bdi>{count}</bdi>
      </a>
    </li>
  ))}</ul>
  return (
    <>
      <div className="today-metrics" aria-label="תמונת מצב להיום">
        <a href="#tasks"><ListChecks size={18} aria-hidden="true" /><strong>{tasks.length}</strong><span>משימות לטיפול</span></a>
        <a href="#calendar"><CalendarDays size={18} aria-hidden="true" /><strong>{meetings.length}</strong><span>פגישות היום</span></a>
        <a href="#clients"><UsersRound size={18} aria-hidden="true" /><strong>{open}</strong><span>תיקים פתוחים</span></a>
      </div>
      <div className="today-board wide-layout">
      <div className="today-column">
      {flagged.length > 0 && <section className="section today-section">
        <div className="section-heading"><h2>תיקים שדורשים טיפול</h2><a href="#clients">ללקוחות <ChevronLeft size={15} aria-hidden="true" /></a></div>
        <ul className="row-list panel">{flagged.map(({ client, reason }) => (
            <li key={client.id}>
              <a className="row-link" href={`#client/${client.id}`}>
                <span className="row-main"><strong>{client.name}</strong><small><StageChip stage={client.stage} /></small></span>
                <span className="attention">{reason}</span>
              </a>
            </li>
          ))}</ul>
      </section>}
      {(tasks.length > 0 || desktop) && <section className="section today-section">
        <div className="section-heading"><h2>משימות להיום ובאיחור</h2><a href="#tasks">לכל המשימות <ChevronLeft size={15} aria-hidden="true" /></a></div>
        {tasks.length === 0 ? <p className="panel quiet-text today-empty">אין משימות להיום.</p> :
        <ul className="row-list panel">{tasks.map(task => <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} compact />)}</ul>}
      </section>}
      </div>
      <div className="today-column">
      {(meetings.length > 0 || desktop) && <section className="section today-section">
        <div className="section-heading"><h2>פגישות היום</h2><a href="#calendar">ליומן <ChevronLeft size={15} aria-hidden="true" /></a></div>
        {meetings.length === 0 ? <p className="panel quiet-text today-empty">אין פגישות היום.</p> :
        <ul className="row-list panel">{meetings.map(meeting => (
            <li key={meeting.id}>
              <a className="row-link" href={meeting.clientId ? `#client/${meeting.clientId}` : '#calendar'}>
                <bdi className="row-time">{meeting.time}</bdi>
                <span className="row-main">
                  <strong>{clientName(crm.clients, meeting.clientId) ?? meetingTypes[meeting.type]}</strong>
                  <small>{meetingTypes[meeting.type]}{meeting.location && <> · <MapPin size={12} aria-hidden="true" /> {meeting.location}</>}</small>
                </span>
              </a>
            </li>
          ))}</ul>}
      </section>}
      <TodayIncome crm={crm} />
      {review.length > 0 && <section className="section today-section">
        <h2>מסמכים לבדיקה בתיקים סגורים</h2>
        <ul className="row-list panel">{review.map(client => (
          <li key={client.id}>
            <a className="row-link" href={`#client/${client.id}/documents`}>
              <span className="row-main"><strong>{client.name}</strong><small>לעבור על המסמכים בתיק</small></span>
              <ChevronLeft size={17} aria-hidden="true" />
            </a>
          </li>
        ))}</ul>
      </section>}
      {backupDue(workspace, crm.clients.length > 0) && <a className="panel backup-reminder" href="#settings">
        <ShieldAlert size={20} aria-hidden="true" />
        <span><strong>{age === undefined ? 'עדיין לא נוצר גיבוי' : `הגיבוי האחרון לפני ${age} ימים`}</strong>
          <small>יצירת גיבוי מוצפן</small></span>
        <ChevronLeft size={17} aria-hidden="true" />
      </a>}
      </div>
      {desktop ? <div className="today-column">
        <section className="section panel today-pipeline" aria-labelledby="today-pipeline">
          <h2 id="today-pipeline">תיקים פתוחים לפי שלב · <bdi>{open}</bdi></h2>
          {open === 0 ? <p className="quiet-text">אין תיקים פתוחים.</p> : pipelineList}
        </section>
      </div> : open > 0 && <details className="section panel overview-disclosure">
        <summary><strong>תיקים פתוחים · <bdi>{open}</bdi></strong><ChevronDown size={18} aria-hidden="true" /></summary>
        {pipelineList}
      </details>}
      </div>
    </>
  )
}
