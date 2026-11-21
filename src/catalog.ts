import { Banknote, ChartNoAxesCombined, House, Percent } from 'lucide-react'

export const calculators = [
  { id: 'financing', name: 'מימון והון עצמי', category: 'עסקה ומימון', icon: House, color: 'mint',
    description: 'יחס מימון, הון עצמי ופער המימון לעסקה.',
    fields: ['מחיר הנכס', 'שווי מוכר לבנק', 'סכום הלוואה', 'הוצאות נלוות'] },
  { id: 'income', name: 'יכולת החזר', category: 'הכנסה והחזר', icon: Banknote, color: 'blue',
    description: 'יחס ההחזר מתוך ההכנסה הפנויה המוכרת.',
    fields: ['הכנסה חודשית מוכרת', 'התחייבויות חודשיות', 'החזר חודשי'] },
  { id: 'annuity', name: 'החזר בשפיצר', category: 'ריביות והחזרים', icon: ChartNoAxesCombined, color: 'violet',
    description: 'תשלום חודשי לפי קרן, ריבית ותקופה.',
    fields: ['סכום הלוואה', 'ריבית שנתית נומינלית', 'תקופה בחודשים'] },
  { id: 'prime', name: 'ריבית פריים', category: 'ריביות והחזרים', icon: Percent, color: 'gold',
    description: 'ריבית בנק ישראל והשפעת המרווח על ריבית המסלול.',
    fields: ['ריבית בנק ישראל', 'מרווח מסלול'] },
] as const

export type Calculator = (typeof calculators)[number]
