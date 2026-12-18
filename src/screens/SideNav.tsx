import { CalendarDays, CalendarPlus, ChevronLeft, Coins, ListPlus, LockKeyholeOpen, Settings as SettingsIcon, Sun, UserPlus, Users, Wrench } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { useBankData } from '../storage/BankData'
import { localDate, taskGroup } from '../storage/crm'
import { crmOf } from './crmShared'

const links = [
  { id: 'home', href: '#home', label: 'היום', icon: Sun },
  { id: 'clients', href: '#clients', label: 'לקוחות', icon: Users },
  { id: 'calendar', href: '#calendar', label: 'יומן ומשימות', icon: CalendarDays },
  { id: 'income', href: '#clients/income', label: 'הכנסות', icon: Coins },
  { id: 'calculators', href: '#calculators', label: 'כלים', icon: Wrench },
] as const

/** The main menu on wide screens: always in view at the side, in place of the bottom bar. */
export function SideNav({ vault, active }: { vault: Vault; active: string }) {
  const { rate } = useBankData()
  const crm = crmOf(vault)
  const today = localDate()
  const counts: Partial<Record<string, number>> = crm ? {
    clients: crm.clients.filter(client => client.stage !== 'closed').length,
    calendar: crm.tasks.filter(task => !task.done && ['overdue', 'today'].includes(taskGroup(task, today))).length,
  } : {}
  return (
    <aside className="side-nav" aria-label="תפריט ראשי">
      <a className="side-brand" href="#home">
        <img src="./brand-mark.png" alt="" width={44} height={42} />
        <span>בנימין אמבאו<small>הבית למשכנתאות ופיננסים</small></span>
      </a>
      <nav className="side-links" aria-label="ניווט ראשי">
        {links.map(link => {
          const count = counts[link.id]
          return (
            <a key={link.id} href={link.href} aria-current={active === link.id ? 'page' : undefined}>
              <link.icon size={19} aria-hidden="true" />
              <span>{link.label}</span>
              {count ? <bdi className="side-count" aria-label={`${count} ${link.id === 'calendar' ? 'משימות לטיפול היום' : 'פתוחים'}`}>{count}</bdi> : null}
            </a>
          )
        })}
      </nav>
      {crm && <div className="side-actions">
        <a className="side-primary" href="#clients/new"><UserPlus size={18} aria-hidden="true" />לקוח חדש</a>
        <a className="side-secondary" href="#calendar/new"><CalendarPlus size={18} aria-hidden="true" />פגישה חדשה</a>
        <a className="side-secondary" href="#tasks/new"><ListPlus size={18} aria-hidden="true" />משימה חדשה</a>
      </div>}
      <div className="side-footer">
        <a className="side-rate" href="#settings">פריים <bdi>{(rate.value + 1.5).toFixed(2)}%</bdi><ChevronLeft size={14} aria-hidden="true" /></a>
        <div className="side-tools">
          <a href="#settings" aria-current={active === 'settings' ? 'page' : undefined}><SettingsIcon size={18} aria-hidden="true" />הגדרות</a>
          <button type="button" onClick={vault.lock}><LockKeyholeOpen size={18} aria-hidden="true" />נעילה</button>
        </div>
      </div>
    </aside>
  )
}
