import { BriefcaseBusiness, ShieldCheck, Smartphone, TriangleAlert } from 'lucide-react'
import { CalculatorDisclosure } from './CalculatorSections'
import { CalculationSettings } from './CalculationSettings'
import type { Vault } from '../storage/useVault'
import { DangerZone, PasscodeSettings, VaultSettings } from './VaultSettings'
import { BankSettings, LockSettings, ProfileSettings, StageTaskSettings } from './WorkspaceSettings'
import { Locked } from './crmShared'

export const appVersion = '0.30.0'

export function Settings({ vault }: { vault: Vault }) {
  return (
    <>
      <header className="page-header"><h1>הגדרות</h1></header>
      <div className="settings-list redesigned-calculator">
        {!vault.data && <section className="panel" aria-label="נתונים נעולים">
          <p className="financing-hint">גיבוי, בנקים, משימות לפי שלב ופרופיל היועץ נשמרים בנתונים המוצפנים. פתח אותם כדי לערוך.</p>
          <Locked vault={vault} />
        </section>}
        <CalculationSettings vault={vault} />
        {vault.data && <>
          <CalculatorDisclosure title="עבודה עם תיקים" icon={BriefcaseBusiness} color="blue" summary="בנקים, משימות ופרופיל">
            <div className="settings-topic-content">
              <BankSettings vault={vault} />
              <StageTaskSettings vault={vault} />
              <ProfileSettings vault={vault} />
            </div>
          </CalculatorDisclosure>
          <CalculatorDisclosure title="גיבוי ואבטחה" icon={ShieldCheck} color="mint" summary="גיבוי ונעילה">
            <div className="settings-topic-content">
              <VaultSettings vault={vault} />
              <LockSettings vault={vault} />
              <PasscodeSettings vault={vault} />
            </div>
          </CalculatorDisclosure>
        </>}
        <CalculatorDisclosure title="אודות משכנתא PRO" icon={Smartphone} color="blue" summary={appVersion}>
          <p className="financing-hint">כלי עבודה אישי ליועץ משכנתאות. החישובים הם סימולציה ואינם אישור בנקאי.</p>
        </CalculatorDisclosure>
        {vault.data && <CalculatorDisclosure title="ייצוא גלוי ומחיקה" icon={TriangleAlert} color="blue" summary="">
          <DangerZone vault={vault} />
        </CalculatorDisclosure>}
      </div>
    </>
  )
}
