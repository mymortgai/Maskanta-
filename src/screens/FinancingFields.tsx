import type { ReactNode } from 'react'
import { Banknote, ChevronDown, House, ReceiptText, SlidersHorizontal } from 'lucide-react'

export const expenseKeys = ['legal', 'broker', 'purchaseTax', 'renovation', 'expenses']

export function FinancingFields({ renderFields, deal, expenseSummary, limitSummary }: {
  renderFields: (keys: string[]) => ReactNode
  deal: ReactNode
  expenseSummary: string
  limitSummary: string
}) {
  return (
    <>
      <section className="panel financing-card" aria-labelledby="property-heading">
        <div className="financing-card-heading">
          <span className="icon-tile mint"><House size={20} aria-hidden="true" /></span>
          <h2 id="property-heading">פרטי הנכס</h2>
        </div>
        {deal}
        {renderFields(['price', 'recognized'])}
      </section>
      <section className="panel financing-card" aria-labelledby="funding-heading">
        <div className="financing-card-heading">
          <span className="icon-tile blue"><Banknote size={20} aria-hidden="true" /></span>
          <h2 id="funding-heading">נתוני המימון</h2>
        </div>
        {renderFields(['loan', 'available'])}
      </section>
      <details className="panel financing-disclosure">
        <summary>
          <span className="icon-tile mint"><ReceiptText size={19} aria-hidden="true" /></span>
          <strong>הוצאות נלוות</strong>
          <bdi className="financing-summary">{expenseSummary}</bdi>
          <ChevronDown className="financing-chevron" size={18} aria-hidden="true" />
        </summary>
        <div className="financing-disclosure-content">{renderFields(expenseKeys)}</div>
      </details>
      <details className="panel financing-disclosure">
        <summary>
          <span className="icon-tile blue"><SlidersHorizontal size={19} aria-hidden="true" /></span>
          <strong>מגבלת מימון</strong>
          <bdi className="financing-summary">{limitSummary}</bdi>
          <ChevronDown className="financing-chevron" size={18} aria-hidden="true" />
        </summary>
        <div className="financing-disclosure-content">{renderFields(['limit'])}</div>
      </details>
    </>
  )
}
