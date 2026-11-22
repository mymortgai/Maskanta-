import { CalculationSettings } from './CalculationSettings'
import type { Vault } from '../storage/useVault'
import { VaultSettings } from './VaultSettings'

export function Settings({ vault }: { vault: Vault }) {
  return (
    <>
      <h1>הגדרות</h1>
      <div className="settings-list">
        <CalculationSettings vault={vault} />
        <VaultSettings vault={vault} />
        <section className="panel settings-row">
          <div><h2>גרסת האפליקציה</h2><p><bdi>0.11.0</bdi> · גרסת Android</p></div>
        </section>
      </div>
    </>
  )
}
