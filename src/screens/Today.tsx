import { useState, type FormEvent } from 'react'
import { CalendarCheck, ChevronLeft, FileSearch, MapPin, Search, ShieldAlert } from 'lucide-react'
import { backupAge, backupDue, documentsDueForReview } from '../storage/workspace'
import type { Vault } from '../storage/useVault'
import { attention, localDate, meetingTypes, pipeline, stageLabels, taskActionDate, taskGroup } from '../storage/crm'
import { clientName, crmOf, Locked, StageChip } from './crmShared'
import { TaskRow } from './Tasks'
import { desktopQuery, useMedia } from '../useMedia'

function greeting(hour: number) {
  if (hour < 12) return 'בוקר טוב'
  if (hour < 17) return 'צהריים טובים'
  return 'ערב טוב'
}

/** "היום: משימה אחת לטיפול, אין פגישות" */
function summary(tasks: number, meetings: number) {
  const taskText = tasks === 0 ? 'אין משימות לטיפול' : tasks === 1 ? 'משימה אחת לטיפול' : `${tasks} משימות לטיפול`
  const meetingText = meetings === 0 ? 'אין פגישות' : meetings === 1 ? 'פגישה אחת' : `${meetings} פגישות`
  return `היום: ${taskText}, ${meetingText}`
}

export function Today({ vault }: { vault: Vault }) {
  const now = new Date()
  const today = localDate(now)
  const crm = crmOf(vault)
  const desktop = useMedia(desktopQuery)
  const [query, setQuery] = useState('')
  const date = now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })
  const name = vault.data?.workspace?.profile?.name.trim().split(/\s+/)[0]
  const meetings = crm ? todayMeetings(crm, today) : []
  const tasks = crm ? todayTasks(crm, today) : []

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    window.location.hash = query.trim() ? `clients/search/${encodeURIComponent(query.trim())}` : 'clients'
  }

  return (
    <>
      <header className="today-hero">
        <h1>{greeting(now.getHours())}{name && `, ${name}`}</h1>
        <p>{date}</p>
        {crm && <p className="today-summary">{summary(tasks.length, meetings.length)}</p>}
        {crm && <form role="search" onSubmit={search}>
          <label className="search"><Search size={19} aria-hidden="true" />
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="חיפוש לקוח" placeholder="חיפוש לקוח לפי שם או טלפון" />
          </label>
        </form>}
      </header>
      {!crm ? <Locked vault={vault} /> : <TodayLists vault={vault} crm={crm} today={today} meetings={meetings} tasks={tasks} desktop={desktop} />}
    </>
  )
}

type Crm = NonNullable<ReturnType<typeof crmOf>>

function todayMeetings(crm: Crm, today: string) {
  return crm.meetings.filter(item => item.date === today).sort((a, b) => a.time.localeCompare(b.time))
}

function todayTasks(crm: Crm, today: string) {
  return crm.tasks.filter(task => !task.done && ['overdue', 'today'].includes(taskGroup(task, today)))
    .sort((a, b) => (taskActionDate(a) ?? '').localeCompare(taskActionDate(b) ?? '') ||
      Number(b.priority === 'urgent') - Number(a.priority === 'urgent'))
}

function TodayLists({ vault, crm, today, meetings, tasks, desktop }: {
  vault: Vault; crm: Crm; today: string; meetings: Crm['meetings']; tasks: Crm['tasks']; desktop: boolean
}) {
  const flagged = crm.clients.flatMap(client => {
    const reason = attention(client, crm.tasks, today)
    return reason ? [{ client, reason }] : []
  })
  const counts = pipeline(crm.clients).filter(item => item.count > 0)
  const open = counts.reduce((sum, item) => sum + item.count, 0)
  const workspace = vault.data?.workspace
  const age = backupAge(workspace)
  const review = crm.clients.filter(client => documentsDueForReview(client, workspace))
  const backup = backupDue(workspace, crm.clients.length > 0)

  const agenda = <section className="section today-section" aria-labelledby="today-agenda">
    <div className="section-heading"><h2 id="today-agenda">סדר היום</h2><a href="#calendar">ליומן <ChevronLeft size={15} aria-hidden="true" /></a></div>
    {meetings.length + tasks.length === 0
      ? <p className="panel today-free"><CalendarCheck size={20} aria-hidden="true" />היום פנוי. אין פגישות ומשימות לטיפול.</p>
      : <ul className="row-list panel today-agenda">
        {meetings.map(meeting => <li key={meeting.id}>
          <a className="row-link" href={meeting.clientId ? `#client/${meeting.clientId}` : '#calendar'}>
            <bdi className="row-time">{meeting.time}</bdi>
            <span className="row-main">
              <strong>{clientName(crm.clients, meeting.clientId) ?? meetingTypes[meeting.type]}</strong>
              <small>{meetingTypes[meeting.type]}{meeting.location && <> · <MapPin size={12} aria-hidden="true" /> {meeting.location}</>}</small>
            </span>
          </a>
        </li>)}
        {tasks.map(task => <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} compact />)}
      </ul>}
  </section>

  const attentionList = flagged.length > 0 && <section className="section today-section" aria-labelledby="today-attention">
    <div className="section-heading"><h2 id="today-attention">תיקים שדורשים טיפול</h2></div>
    <ul className="row-list panel">{flagged.map(({ client, reason }) => (
      <li key={client.id}>
        <a className="row-link" href={`#client/${client.id}`}>
          <span className="row-main"><strong>{client.name}</strong><small><StageChip stage={client.stage} /></small></span>
          <span className="attention">{reason}</span>
        </a>
      </li>
    ))}</ul>
  </section>

  const myCases = <section className="section today-section" aria-labelledby="today-cases">
    <div className="section-heading"><h2 id="today-cases">התיקים שלי · <bdi>{open}</bdi></h2><a href="#clients">ללקוחות <ChevronLeft size={15} aria-hidden="true" /></a></div>
    {open === 0 ? <p className="panel quiet-text">אין תיקים פתוחים.</p> :
      <ul className="today-stages">{counts.map(({ stage, count }) => <li key={stage}>
        <a href={`#clients/stage/${stage}`}>{stageLabels[stage]}<bdi>{count}</bdi></a>
      </li>)}</ul>}
  </section>

  const reminders = (review.length > 0 || backup) && <section className="section today-section" aria-label="תזכורות">
    {review.map(client => <a key={client.id} className="today-reminder" href={`#client/${client.id}/documents`}>
      <FileSearch size={16} aria-hidden="true" />
      <span><strong>מסמכים לבדיקה · {client.name}</strong><small>תיק סגור</small></span>
      <ChevronLeft size={15} aria-hidden="true" />
    </a>)}
    {backup && <a className="today-reminder backup" href="#settings">
      <ShieldAlert size={16} aria-hidden="true" />
      <span><strong>{age === undefined ? 'עדיין לא נוצר גיבוי' : `הגיבוי האחרון לפני ${age} ימים`}</strong>
        <small>ליצירת גיבוי מוצפן</small></span>
      <ChevronLeft size={15} aria-hidden="true" />
    </a>}
  </section>

  if (desktop) return <div className="today-board wide-layout">
    <div className="today-column">{agenda}</div>
    <div className="today-column">{attentionList}{myCases}</div>
    <div className="today-column">{reminders}</div>
  </div>
  return <>{agenda}{attentionList}{myCases}{reminders}</>
}
