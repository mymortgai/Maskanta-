import { Banknote, ChartNoAxesCombined, House, Percent, TrendingDown } from 'lucide-react'

export const calculators = [
  { id: 'financing', name: 'מימון והון עצמי', category: 'עסקה ומימון', icon: House, color: 'mint',
    description: 'יחס מימון, הון עצמי ופער המימון לעסקה.' },
  { id: 'income', name: 'יכולת החזר', category: 'הכנסה והחזר', icon: Banknote, color: 'blue',
    description: 'יחס ההחזר מתוך ההכנסה הפנויה המוכרת.' },
  { id: 'annuity', name: 'החזר בשפיצר', category: 'ריביות והחזרים', icon: ChartNoAxesCombined, color: 'violet',
    description: 'תשלום חודשי לפי קרן, ריבית ותקופה.' },
  { id: 'prime', name: 'ריבית פריים', category: 'ריביות והחזרים', icon: Percent, color: 'gold',
    description: 'ריבית בנק ישראל והשפעת המרווח על ריבית המסלול.' },
  { id: 'equal-principal', name: 'קרן שווה', category: 'ריביות והחזרים', icon: TrendingDown, color: 'mint',
    description: 'קרן חודשית קבועה והחזר שיורד לאורך התקופה.' },
] as const

export type Calculator = (typeof calculators)[number]
