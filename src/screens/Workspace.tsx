import { Settings as SettingsIcon, Smartphone } from 'lucide-react'
import { CalculatorCard } from './CalculatorSections'
import { CalculationSettings } from './CalculationSettings'
import type { Vault } from '../storage/useVault'
import { PasscodeSettings, VaultSettings } from './VaultSettings'

export function Settings({ vault }: { vault: Vault }) {
  return (
    <>
      <header className="calculator-banner">
        <span className="calculator-banner-icon"><SettingsIcon size={27} aria-hidden="true" /></span>
        <h1>הגדרות</h1>
      </header>
      <div className="settings-list redesigned-calculator">
        <CalculationSettings vault={vault} />
        <VaultSettings vault={vault} />
        <PasscodeSettings vault={vault} />
        <CalculatorCard title="גרסת האפליקציה" icon={Smartphone} color="blue">
          <p className="financing-hint"><bdi>0.24.0</bdi></p>
        </CalculatorCard>
      </div>
    </>
  )
}
