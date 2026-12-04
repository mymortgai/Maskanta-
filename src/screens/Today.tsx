import { CalendarPlus, ChevronLeft, MapPin, ShieldAlert, UserPlus } from 'lucide-react'
import { backupAge, backupDue } from '../storage/workspace'
import { useBankData } from '../storage/BankData'
import type { Vault } from '../storage/useVault'
import { attention, localDate, meetingTypes, pipeline, stageLabels, taskGroup } from '../storage/crm'
import { clientName, crmOf, Locked } from './crmShared'
import { TaskRow } from './Tasks'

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

  return (
    <>
      <header className="today-header">
        <h1>{greeting(now.getHours())}</h1>
        <p>
          {now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}
          {' · '}פריים <bdi>{prime.toFixed(2)}%</bdi>
        </p>
      </header>
      <div className="quick-actions">
        <a className="pill quick-action" href="#clients/new"><UserPlus size={18} aria-hidden="true" />לקוח חדש</a>
        <a className="pill quick-action" href="#calendar/new"><CalendarPlus size={18} aria-hidden="true" />פגישה חדשה</a>
      </div>
      {!crm ? <Locked vault={vault} /> : <TodayLists vault={vault} crm={crm} today={today} />}
    </>
  )
}

function TodayLists({ vault, crm, today }: { vault: Vault; crm: NonNullable<ReturnType<typeof crmOf>>; today: string }) {
  const meetings = crm.meetings.filter(item => item.date === today).sort((a, b) => a.time.localeCompare(b.time))
  const tasks = crm.tasks.filter(task => !task.done && ['overdue', 'today'].includes(taskGroup(task, today)))
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
  const flagged = crm.clients.flatMap(client => {
    const reason = attention(client, crm.tasks, today)
    return reason ? [{ client, reason }] : []
  })
  const counts = pipeline(crm.clients)
  const open = counts.reduce((sum, item) => sum + item.count, 0)
  const most = Math.max(1, ...counts.map(item => item.count))

  const workspace = vault.data?.workspace
  const age = backupAge(workspace)
  return (
    <>
      {backupDue(workspace, crm.clients.length > 0) && <a className="panel backup-reminder" href="#settings">
        <ShieldAlert size={20} aria-hidden="true" />
        <span><strong>{age === undefined ? 'עדיין לא נוצר גיבוי' : `הגיבוי האחרון לפני ${age} ימים`}</strong>
          <small>גיבוי מוצפן שבועי שומר על הלקוחות אם הטלפון מתקלקל או הולך לאיבוד.</small></span>
        <ChevronLeft size={17} aria-hidden="true" />
      </a>}
      <section className="section">
        <div className="section-heading"><h2>פגישות היום</h2><a href="#calendar">ליומן <ChevronLeft size={15} aria-hidden="true" /></a></div>
        {meetings.length === 0 ? <p className="panel quiet">אין פגישות היום.</p> :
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
      </section>
      <section className="section">
        <div className="section-heading"><h2>משימות להיום</h2><a href="#tasks">לכל המשימות <ChevronLeft size={15} aria-hidden="true" /></a></div>
        {tasks.length === 0 ? <p className="panel quiet">אין משימות פתוחות להיום.</p> :
          <ul className="row-list panel">{tasks.map(task => <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} />)}</ul>}
      </section>
      <section className="section">
        <h2>תיקים שדורשים טיפול</h2>
        {flagged.length === 0 ? <p className="panel quiet">כל התיקים הפתוחים מעודכנים.</p> :
          <ul className="row-list panel">{flagged.map(({ client, reason }) => (
            <li key={client.id}>
              <a className="row-link" href={`#client/${client.id}`}>
                <span className="row-main"><strong>{client.name}</strong><small>{stageLabels[client.stage]}</small></span>
                <span className="attention">{reason}</span>
              </a>
            </li>
          ))}</ul>}
      </section>
      <section className="section">
        <div className="section-heading"><h2>תיקים פתוחים · <bdi>{open}</bdi></h2><a href="#clients">ללקוחות <ChevronLeft size={15} aria-hidden="true" /></a></div>
        <ul className="pipeline panel">{counts.map(({ stage, count }) => (
          <li key={stage}>
            <a href={`#clients/stage/${stage}`}>
              <span>{stageLabels[stage]}</span>
              <span className="pipeline-bar"><span style={{ width: `${count / most * 100}%` }} /></span>
              <bdi>{count}</bdi>
            </a>
          </li>
        ))}</ul>
      </section>
    </>
  )
}
