import { useState, type ReactNode } from 'react'
import { BriefcaseBusiness, Scale, ShieldCheck, SlidersHorizontal, Smartphone, TriangleAlert, type LucideIcon } from 'lucide-react'
import { CalculatorDisclosure } from './CalculatorSections'
import { BankRates, LimitSettings, PreferenceSettings } from './CalculationSettings'
import type { Vault } from '../storage/useVault'
import { DangerZone, PasscodeSettings, VaultSettings } from './VaultSettings'
import { BankSettings, LockSettings, ProfileSettings, StageTaskSettings } from './WorkspaceSettings'
import { Locked } from './crmShared'
import { useMedia } from '../useMedia'

/** Settings show topics beside their content from this width. */
const settingsWideQuery = '(min-width: 1100px)'

export const appVersion = '0.69.0'

type Topic = { id: string; title: string; icon: LucideIcon; summary: string; danger?: boolean; content: ReactNode }

export function Settings({ vault }: { vault: Vault }) {
  const wide = useMedia(settingsWideQuery)
  const [chosen, setChosen] = useState('limits')
  const topics: Topic[] = [
    { id: 'limits', title: 'מגבלות משכנתא', icon: Scale, summary: 'הוראה 329', content: <LimitSettings /> },
    { id: 'preferences', title: 'העדפות חישוב', icon: SlidersHorizontal, summary: 'יחס החזר ועיגול', content: <PreferenceSettings vault={vault} /> },
    ...vault.data ? [
      { id: 'cases', title: 'עבודה עם תיקים', icon: BriefcaseBusiness, summary: 'בנקים, משימות ופרופיל', content:
        <div className="settings-topic-content">
          <BankSettings vault={vault} />
          <StageTaskSettings vault={vault} />
          <ProfileSettings vault={vault} />
        </div> },
      { id: 'security', title: 'גיבוי ואבטחה', icon: ShieldCheck, summary: 'גיבוי ונעילה', content:
        <div className="settings-topic-content">
          <VaultSettings vault={vault} />
          <LockSettings vault={vault} />
          <PasscodeSettings vault={vault} />
        </div> },
    ] : [],
    { id: 'about', title: 'אודות בנימין', icon: Smartphone, summary: appVersion, content:
      <p className="financing-hint">כלי עבודה אישי ליועץ משכנתאות. החישובים הם סימולציה ואינם אישור בנקאי.</p> },
    ...vault.data ? [{ id: 'danger', title: 'ייצוא גלוי ומחיקה', icon: TriangleAlert, summary: '', danger: true, content: <DangerZone vault={vault} /> }] : [],
  ]
  const topic = topics.find(item => item.id === chosen) ?? topics[0]
  return (
    <>
      <header className="page-header"><h1>הגדרות</h1></header>
      <div className={`settings-list redesigned-calculator${wide ? ' settings-desk wide-layout' : ''}`}>
        {!vault.data && <section className="panel" aria-label="נתונים נעולים">
          <p className="financing-hint">גיבוי, בנקים, משימות לפי שלב ופרופיל היועץ נשמרים בנתונים המוצפנים. פתח אותם כדי לערוך.</p>
          <Locked vault={vault} />
        </section>}
        <BankRates />
        {wide ? <div className="settings-split">
          <nav className="panel settings-topics" aria-label="נושאי הגדרות">
            {topics.map(item => <button key={item.id} type="button" className={item.danger ? 'danger' : undefined}
              aria-current={item.id === topic.id ? 'true' : undefined} onClick={() => setChosen(item.id)}>
              <span className="icon-tile blue"><item.icon size={19} aria-hidden="true" /></span>
              <strong>{item.title}</strong>
              {item.summary && <bdi>{item.summary}</bdi>}
            </button>)}
          </nav>
          <section className="panel settings-topic" aria-labelledby="settings-topic-title">
            <h2 id="settings-topic-title">{topic.title}</h2>
            {topic.content}
          </section>
        </div> : topics.map(item =>
          <CalculatorDisclosure key={item.id} title={item.title} icon={item.icon} color="blue" summary={item.summary}>
            {item.content}
          </CalculatorDisclosure>)}
      </div>
    </>
  )
}
