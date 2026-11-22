import type { ReactNode } from 'react'
import { Banknote, House, ReceiptText, SlidersHorizontal } from 'lucide-react'
import { CalculatorCard, CalculatorDisclosure } from './CalculatorSections'

export const expenseKeys = ['legal', 'broker', 'purchaseTax', 'renovation', 'expenses']

export function FinancingFields({ renderFields, deal, expenseSummary, limitSummary, limitNote }: {
  renderFields: (keys: string[]) => ReactNode
  deal: ReactNode
  expenseSummary: string
  limitSummary: string
  limitNote: string
}) {
  return (
    <>
      <CalculatorCard title="פרטי הנכס" icon={House} color="mint">
        {deal}
        {renderFields(['price', 'recognized'])}
      </CalculatorCard>
      <CalculatorCard title="נתוני המימון" icon={Banknote} color="blue">
        {renderFields(['loan', 'available'])}
      </CalculatorCard>
      <CalculatorDisclosure title="הוצאות נלוות" icon={ReceiptText} color="mint" summary={expenseSummary}>
        {renderFields(expenseKeys)}
      </CalculatorDisclosure>
      <CalculatorDisclosure title="מגבלת מימון" icon={SlidersHorizontal} color="blue" summary={limitSummary}>
        {renderFields(['limit'])}
        <p className="financing-hint">{limitNote}</p>
      </CalculatorDisclosure>
    </>
  )
}
