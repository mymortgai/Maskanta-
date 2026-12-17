import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

/** A folding panel in the full form; a plain panel in the single-category editor. */
export function PanelFold({ bare, title, open, children }: { bare?: boolean; title: string; open?: boolean; children: ReactNode }) {
  if (bare) return <section className="panel">{children}</section>
  return <details className="panel overview-disclosure" open={open || undefined}>
    <summary><strong>{title}</strong><ChevronDown size={16} aria-hidden="true" /></summary>
    {children}
  </details>
}
