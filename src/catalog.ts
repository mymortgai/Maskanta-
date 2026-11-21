import { ArrowLeftRight, Banknote, ChartNoAxesCombined, House, Landmark, Percent, TrendingDown } from 'lucide-react'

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
  { id: 'refinance', name: 'מחזור משכנתא', category: 'כלים מתקדמים', icon: ArrowLeftRight, color: 'mint',
    description: 'השוואת ההלוואה הקיימת להלוואה חדשה כולל עלויות מחזור.' },
  { id: 'early-repayment', name: 'פירעון מוקדם', category: 'כלים מתקדמים', icon: TrendingDown, color: 'violet',
    description: 'השוואת קיצור התקופה להקטנת ההחזר לאחר פירעון.' },
  { id: 'bridge', name: 'גישור לדירה חליפית', category: 'כלים מתקדמים', icon: House, color: 'gold',
    description: 'פער מימון לפני מכירה ועלות הלוואת גישור.' },
  { id: 'bank-offers', name: 'השוואת הצעות בנקים', category: 'כלים מתקדמים', icon: Landmark, color: 'blue',
    description: 'השוואת שתי הצעות על אותו סכום הלוואה.' },
] as const

export type Calculator = (typeof calculators)[number]
