import type { Client } from '../storage/crm.ts'

export type ImportLine = {
  page: number
  text: string
  x: number
  y: number
  width: number
}

type Field = 'name' | 'phone' | 'price' | 'loan' | 'purpose' | 'equity' | 'propertyLocation'
type BorrowerField = 'name' | 'identityNumber' | 'income' | 'commitments'
export type ImportProposal = {
  field: Field | BorrowerField
  label: string
  value: string
  borrower?: number
}

const clean = (value: string) => value.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim()
const center = (line: ImportLine) => line.x + line.width / 2
const contactName = (value: string) => /^[\p{L}\p{M}][\p{L}\p{M} .’״׳'-]{1,79}$/u.test(value) ? value : undefined
const freeText = (value: string) => /[\p{L}]/u.test(value) && value.length <= 100 ? value : undefined
const phone = (value: string) => {
  const normalized = value.replace(/[ -]/g, '')
  return /^0\d{8,9}$/.test(normalized) ? normalized : undefined
}
function money(value: string) {
  const normalized = value.replace(/₪|ש[״"]ח|ILS/g, '').trim()
  if (!/^(?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.00)?$/.test(normalized)) return
  return normalized.replace(/\.00$/, '').replaceAll(',', '').replace(/^0+(?=\d)/, '')
}
const dealMoney = (value: string) => {
  const amount = money(value)
  return Number(amount) >= 10000 ? amount : undefined
}
function identity(value: string) {
  if (!/^\d{9}$/.test(value) || value === '000000000') return
  const sum = [...value].reduce((total, digit, index) => {
    const product = Number(digit) * (index % 2 + 1)
    return total + (product > 9 ? product - 9 : product)
  }, 0)
  return sum % 10 === 0 ? value : undefined
}

type Rule = { field: Field | BorrowerField; label: string; aliases: string[]; parse: (value: string) => string | undefined }
const generalRules: Rule[] = [
  { field: 'name', label: 'שם הלקוח', aliases: ['שם הלקוח', 'שם הלקוחות'], parse: contactName },
  { field: 'phone', label: 'טלפון', aliases: ['טלפון הלקוח', 'טלפון ליצירת קשר'], parse: phone },
  { field: 'price', label: 'מחיר חוזה', aliases: ['מחיר חוזה', 'מחיר החוזה', 'מחיר הוזה', 'מחיר הרכישה'], parse: dealMoney },
  { field: 'loan', label: 'משכנתא מבוקשת', aliases: ['משכנתא מבוקשת', 'משכנתה מבוקשת', 'סכום הלוואה מבוקש', 'סכום ההלוואה'], parse: dealMoney },
  { field: 'equity', label: 'הון עצמי זמין', aliases: ['הון עצמי', 'הון עצמי זמין'], parse: money },
  { field: 'purpose', label: 'מטרת ההלוואה', aliases: ['מטרת ההלוואה', 'מטרת ההלואה'], parse: freeText },
  { field: 'propertyLocation', label: 'מיקום הנכס', aliases: ['מיקום הנכס', 'כתובת הנכס'], parse: freeText },
]
const borrowerRules: Rule[] = [
  { field: 'name', label: 'שם הלווה', aliases: ['שם הלווה', 'שם מלא'], parse: contactName },
  { field: 'identityNumber', label: 'תעודת זהות', aliases: ['תעודת זהות', 'מספר תעודת זהות', 'ת.ז.'], parse: identity },
  { field: 'income', label: 'הכנסה חודשית נטו', aliases: ['הכנסה נטו לחודש', 'הכנסה חודשית נטו', 'הכנסה ממשכורת'], parse: money },
  { field: 'commitments', label: 'התחייבויות חודשיות', aliases: ['התחייבויות לחודש', 'התחייבויות חודשיות'], parse: money },
]

function labelValue(text: string, alias: string): string | undefined {
  if (text === alias) return ''
  if (text.startsWith(alias + ':')) return text.slice(alias.length + 1).trim()
  return undefined
}

function extract(lines: ImportLine[], rule: Rule) {
  const values = new Set<string>()
  for (const label of lines) {
    for (const alias of rule.aliases) {
      const inline = labelValue(label.text, alias)
      if (inline === undefined) continue
      if (inline) {
        const value = rule.parse(inline)
        if (value !== undefined) values.add(value)
        continue
      }
      const nearby = lines.filter(line => line !== label && line.page === label.page &&
        ((line.y > label.y + .004 && line.y < label.y + .047 && Math.abs(center(line) - center(label)) < .075) ||
         (Math.abs(line.y - label.y) < .008 && line.x + line.width <= label.x && label.x - line.x - line.width < .18)))
        .flatMap(line => {
          if ([...generalRules, ...borrowerRules].some(other => other.aliases.some(key => labelValue(line.text, key) !== undefined))) return []
          const value = rule.parse(line.text)
          return value === undefined ? [] : [value]
        })
      if (nearby.length === 1) values.add(nearby[0])
    }
  }
  return values.size === 1 ? [...values][0] : undefined
}

export function suggestApplicationFields(input: ImportLine[]): ImportProposal[] {
  const lines = input.map(line => ({ ...line, text: clean(line.text) })).filter(line => line.text)
  const firstPage = lines.filter(line => line.page === 1)
  const proposals: ImportProposal[] = generalRules.flatMap(rule => {
    const value = extract(firstPage, rule)
    return value === undefined ? [] : [{ field: rule.field, label: rule.label, value }]
  })

  const headings = lines.flatMap(line => {
    const match = /^לווה ([1-4]|ראשי|שני)(?:\s*[·:-]\s*(.+))?$/.exec(line.text)
    if (!match) return []
    return [{ ...line, index: match[1] === 'ראשי' ? 0 : match[1] === 'שני' ? 1 : Number(match[1]) - 1, name: match[2] }]
  })
  for (const heading of headings) {
    if (headings.filter(other => other.index === heading.index).length !== 1) continue
    const nextY = Math.min(1, ...headings.filter(other => other.page === heading.page &&
      other.y > heading.y + .02 && Math.abs(center(other) - center(heading)) < .26).map(other => other.y))
    const columns = headings.some(other => other.page === heading.page && Math.abs(other.y - heading.y) < .02 &&
      Math.abs(center(other) - center(heading)) > .25)
    const region = lines.filter(line => line.page === heading.page && line.y > heading.y + .004 && line.y < nextY &&
      (!columns || (center(line) >= .5) === (center(heading) >= .5)))
    for (const rule of borrowerRules) {
      const above = columns ? lines.filter(line => line.page === heading.page && line.y < heading.y &&
        line.y >= heading.y - .026 && Math.abs(center(line) - center(heading)) < .12) : []
      const nameAbove = above.length === 1 ? above[0].text : undefined
      const value = rule.field === 'name'
        ? contactName(heading.name ?? nameAbove ?? '') ?? extract(region, rule) : extract(region, rule)
      if (value !== undefined) proposals.push({ field: rule.field, label: rule.label, value, borrower: heading.index })
    }
  }
  return proposals
}

export function mergeApplicationImport(draft: Client, proposals: ImportProposal[], canEditIdentity: boolean, recognized = proposals): Client {
  const next = { ...draft, borrowers: draft.borrowers.map(item => ({ ...item })) }
  for (const { field, value, borrower } of proposals) {
    if (borrower !== undefined) {
      const existingName = draft.borrowers[borrower]?.name || (borrower === 0 ? draft.name : '')
      const importedName = recognized.find(item => item.borrower === borrower && item.field === 'name')?.value
      if (existingName && importedName && clean(existingName) !== clean(importedName)) continue
      if (field === 'identityNumber' && (!canEditIdentity || !importedName ||
        !(existingName || proposals.some(item => item.borrower === borrower && item.field === 'name')))) continue
      while (next.borrowers.length <= borrower) next.borrowers.push({ name: '', income: '', commitments: '', employment: 'salaried' })
      const item = next.borrowers[borrower]
      if ((field === 'name' || field === 'income' || field === 'commitments' || field === 'identityNumber') && !item[field]) item[field] = value
    } else if (field === 'price' || field === 'loan' || field === 'name' || field === 'phone') {
      if (!next[field]) next[field] = value
    } else if (field === 'purpose' || field === 'equity' || field === 'propertyLocation') {
      if (!next.application?.[field]) next.application = { ...next.application, [field]: value }
    }
  }
  if (!next.name) next.name = next.borrowers[0].name
  if (!next.borrowers[0].name) next.borrowers[0].name = next.name
  return next
}
