import { useId, type ReactNode } from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'

export function CalculatorCard({ title, icon: Icon, color, children, id, className }: {
  id?: string
  className?: string
  title: string
  icon: LucideIcon
  color: 'mint' | 'blue'
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <section className={`panel calculator-field-card${className ? ` ${className}` : ''}`} aria-labelledby={titleId} id={id}>
      <div className="calculator-field-card-heading">
        <span className={`icon-tile ${color}`}><Icon size={20} aria-hidden="true" /></span>
        <h2 id={titleId}>{title}</h2>
      </div>
      {children}
    </section>
  )
}

export function CalculatorDisclosure({ title, icon: Icon, color, summary, children }: {
  title: string
  icon: LucideIcon
  color: 'mint' | 'blue'
  summary: string
  children: ReactNode
}) {
  return (
    <details className="panel calculator-disclosure">
      <summary>
        <span className={`icon-tile ${color}`}><Icon size={19} aria-hidden="true" /></span>
        <strong>{title}</strong>
        <bdi className="calculator-disclosure-summary">{summary}</bdi>
        <ChevronDown className="calculator-chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="calculator-disclosure-content">{children}</div>
    </details>
  )
}
