import { Smartphone } from 'lucide-react'
import { CalculatorCard } from './CalculatorSections'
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
        <h2 className="settings-group">נתוני שוק והעדפות חישוב</h2>
        <CalculationSettings vault={vault} />
        {vault.data && <>
          <h2 className="settings-group">עבודה עם תיקים</h2>
          <BankSettings vault={vault} />
          <StageTaskSettings vault={vault} />
          <ProfileSettings vault={vault} />
          <h2 className="settings-group">גיבוי ואבטחה</h2>
          <VaultSettings vault={vault} />
          <LockSettings vault={vault} />
          <PasscodeSettings vault={vault} />
        </>}
        <h2 className="settings-group">אודות</h2>
        <CalculatorCard title="משכנתא PRO" icon={Smartphone} color="blue">
          <p className="financing-hint">גרסה <bdi>{appVersion}</bdi> · כלי עבודה אישי ליועץ משכנתאות. החישובים הם סימולציה ואינם אישור בנקאי.</p>
        </CalculatorCard>
        {vault.data && <DangerZone vault={vault} />}
      </div>
    </>
  )
}
