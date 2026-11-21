import { SlidersHorizontal } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { VaultSettings } from './VaultSettings'

export function Settings({ vault }: { vault: Vault }) {
  return (
    <>
      <h1>הגדרות</h1>
      <div className="settings-list">
        <section className="panel settings-row">
          <span className="icon-tile mint"><SlidersHorizontal size={22} /></span>
          <div><h2>נתוני שוק וכללי חישוב</h2><p>אפשר להזין ריביות ויעדי החזר במחשבונים. הגדרות קבועות יתווספו בהמשך.</p></div>
        </section>
        <VaultSettings vault={vault} />
        <section className="panel settings-row">
          <div><h2>גרסת האפליקציה</h2><p><bdi>0.7.0</bdi> · גרסת Android</p></div>
        </section>
      </div>
    </>
  )
}
