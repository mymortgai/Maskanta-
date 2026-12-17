import { useState, type ReactNode } from 'react'
import { ArrowRight, Eye, Printer } from 'lucide-react'
import { applicationSummary, borrowerIncome, guarantorSupport, primaryIncomeSource } from '../calculations/clientInput'
import { dealTypes } from '../storage/preferences'
import { formatMoney } from '../calculations/display'
import { employmentLabels, guarantorKindLabels, guarantorLabel, guarantorRelationLabels, maritalStatusLabels, purchaseTypeLabels, serviceTypeLabels, yearsSince, type Client } from '../storage/crm'
import type { Vault } from '../storage/useVault'
import { crmOf, dayLabel, Locked } from './crmShared'
import { AdvisorReportBrand } from './AdvisorReportBrand'

const reportSections = [
  ['overview', 'סיכום'],
  ['borrowers', 'לווים והכנסות'],
  ['eligibility', 'נתוני זכאות'],
] as const

type Fact = readonly [label: string, value?: string]

function Facts({ facts, className = "application-facts" }: { facts: Fact[]; className?: string }) {
  return <dl className={className}>{facts.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd><bdi>{value ?? '—'}</bdi></dd></div>
  ))}</dl>
}

const cash = (amount?: number) => amount === undefined ? undefined : formatMoney(amount, Number.isInteger(amount) ? 0 : 2)
const savedCash = (value?: string) => value?.trim() && Number.isFinite(Number(value)) ? cash(Number(value)) : undefined
const availableFacts = (facts: Fact[]) => facts.filter(([, value]) => Boolean(value))

export function ApplicationReport({ vault, clientId, preview }: { vault: Vault; clientId: string; preview: boolean }) {
  const [section, setSection] = useState<(typeof reportSections)[number][0]>('overview')
  const crm = crmOf(vault)
  const client = crm?.clients.find(item => item.id === clientId)
  const reportRoute = `#client/${clientId}/application-report`
  const back = <a className="back" href={preview ? reportRoute : `#client/${clientId}/data`}>
    <ArrowRight size={17} aria-hidden="true" /> {preview ? 'חזרה לסיכום הבקשה' : 'לנתוני התיק'}
  </a>
  if (!crm) return <>{back}<h1>סיכום בקשת משכנתא</h1><Locked vault={vault} /></>
  if (!client) return <>{back}<h1>סיכום בקשת משכנתא</h1><p className="panel quiet">התיק לא נמצא.</p></>
  const hasIdentity = [...client.borrowers, ...client.guarantors ?? []].some(person => person.identityNumber)
  if (hasIdentity && !vault.documentAccess) return <>
    {back}<h1>סיכום בקשת משכנתא</h1>
    <p className="panel">הדוח כולל מספרי זהות. יש לפתוח את הכספת עם קוד בן 12 תווים לפחות כדי להציג אותו.</p>
    <a className="back" href="#settings">להגדרות</a>
  </>

  const profile = vault.data?.workspace?.profile
  const issued = new Intl.DateTimeFormat('he-IL', { dateStyle: 'long' }).format(new Date())

  const brand = <AdvisorReportBrand phone={profile?.phone} email={profile?.email} />
  const masthead = <header className="application-masthead">
    <p className="application-masthead-kind">סיכום בקשת משכנתא</p>
    <h2>{client.name}</h2>
    {client.phone && <p><bdi>{client.phone}</bdi></p>}
    <p>{issued}</p>
    {(profile?.phone || profile?.email) && <div className="application-print-contact">
      {profile.phone && <bdi>{profile.phone}</bdi>}
      {profile.email && <bdi>{profile.email}</bdi>}
    </div>}
  </header>

  return (
    <>
      <div className="no-print">
        {back}
        <header className="page-header">
          <h1>{preview ? 'תצוגה מקדימה' : 'סיכום בקשת משכנתא'}</h1>
          <p>{client.name}</p>
        </header>
        {!preview && <div className="panel report-options application-preview-options">
          <button type="button" className="calculate-button" onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" /> הדפסה / שמירה כ־PDF
          </button>
          <a className="application-preview-link" href={`${reportRoute}-preview`}>
            <Eye size={18} aria-hidden="true" /> תצוגה מקדימה
          </a>
          {hasIdentity && <p>הדוח כולל מספרי זהות מלאים. בדוק את התוכן לפני שיתוף.</p>}
          {(!profile?.phone && !profile?.email) && <a className="inline-link" href="#settings">השלמת פרטי קשר בפרופיל היועץ</a>}
        </div>}
        {preview && <div className="application-preview-nav" role="group" aria-label="חלקי הדוח">
          {reportSections.map(([key, label]) => <button key={key} type="button" aria-pressed={section === key}
            onClick={() => setSection(key)}>{label}</button>)}
        </div>}
      </div>
      <article className={`report-sheet application-report${preview ? '' : ' application-report-print-only'}`} data-preview-section={section} aria-label="סיכום הבקשה להדפסה">
        <ApplicationReportContent client={client} showFullIdentity brand={brand} masthead={masthead} />
      </article>
      {preview && <div className="no-print application-preview-print">
        <button type="button" className="calculate-button" onClick={() => window.print()}>
          <Printer size={18} aria-hidden="true" /> שמירה כ־PDF
        </button>
      </div>}
    </>
  )
}


function ReportPage({ brand, children, continuation = false }: { brand?: ReactNode; children: ReactNode; continuation?: boolean }) {
  if (!brand) return <>{children}</>
  return <table className={`application-print-page${continuation ? ' application-print-continuation' : ''}`} role="presentation">
    <thead><tr><td>{brand}</td></tr></thead>
    <tbody><tr><td>{children}</td></tr></tbody>
  </table>
}

function ReportDetailGroup({ disclosure, title, children }: { disclosure: boolean; title: string; children: ReactNode }) {
  if (!disclosure) return <>{children}</>
  return <details className="application-read-group">
    <summary>{title}</summary>
    {children}
  </details>
}

export function ApplicationReportContent({ client, showFullIdentity = false, brand, masthead }: {
  client: Client; showFullIdentity?: boolean; brand?: ReactNode; masthead?: ReactNode
}) {
  const application = client.application
  const submission = application?.submission
  const summary = applicationSummary(client)
  const support = guarantorSupport(client)
  const deal = availableFacts([
    ['מטרת ההלוואה', application?.purpose],
    ['סוג הנכס', application?.propertyType && dealTypes[application.propertyType]],
    ['סוג עסקה', application?.dealType],
    ['מיקום הנכס', application?.propertyLocation],
    ['גוש / חלקה / תת־חלקה', [submission?.block, submission?.parcel, submission?.subParcel].some(Boolean)
      ? [submission?.block, submission?.parcel, submission?.subParcel].map(item => item || '—').join(' / ') : undefined],
    ['חדרים', submission?.rooms],
    ['שטח', submission?.area && `${submission.area} מ״ר`],
    ['סוג הרכישה', submission?.purchaseType && purchaseTypeLabels[submission.purchaseType]],
    ['תאריך חתימת החוזה', submission?.contractDate && dayLabel(submission.contractDate, { dateStyle: 'long' })],
    ['מחיר החוזה', savedCash(client.price)],
    ['שווי מוכר לבנק', savedCash(client.recognizedValue)],
    ['הבנק שבו מתנהל החשבון', submission?.homeBank?.trim() || undefined],
    ['עורך דין', submission?.lawyer?.name && [submission.lawyer.name, submission.lawyer.phone].filter(Boolean).join(' · ')],
  ])
  const payments = (submission?.payments ?? []).filter(item => item.amount || item.date)
  const financing = availableFacts([
    ['משכנתא מבוקשת', savedCash(client.loan)],
    ['הון עצמי זמין', savedCash(application?.equity)],
    [client.recognizedValue ? 'שיעור מימון לפי שווי מוכר' : 'שיעור מימון לפי מחיר חוזה',
      summary.financingRatio === undefined ? undefined : `${summary.financingRatio.toFixed(2)}%`],
  ])
  const marriageYears = yearsSince(application?.marriageDate)
  const eligibility = availableFacts([
    ['מצב משפחתי', application?.maritalStatus && maritalStatusLabels[application.maritalStatus]],
    ['תאריך נישואין', application?.marriageDate && dayLabel(application.marriageDate, { dateStyle: 'long' })],
    ['שנות נישואין מלאות', marriageYears === undefined ? undefined : String(marriageYears)],
    ['ילדים מתחת לגיל 21', application?.childrenUnder21],
    ['הערות זכאות', application?.eligibilityNotes],
  ])
  const borrowerEligibility = client.borrowers.flatMap((borrower, index) => {
    const facts = availableFacts([
      ['מספר אחים ואחיות', borrower.siblings],
      ['סוג שירות', borrower.serviceType && serviceTypeLabels[borrower.serviceType]],
      ['חודשי שירות', borrower.serviceType !== 'none' ? borrower.serviceMonths : undefined],
    ])
    return facts.length ? [{ name: borrower.name || `לווה ${index + 1}`, facts, index }] : []
  })
  const otherIncome = client.borrowers.flatMap((borrower, index) =>
    (borrower.additionalIncome ?? []).filter(item => item.source.trim() || item.amount.trim()).map(item => ({
      borrower: borrower.name || `לווה ${index + 1}`, ...item,
    })))

  const loans = client.borrowers.flatMap((borrower, index) =>
    (borrower.loans ?? []).filter(item => item.kind.trim() || item.monthly).map(item => ({
      borrower: borrower.name || `לווה ${index + 1}`, ...item,
    })))

  return (
    <>
      <ReportPage brand={brand}>
        {masthead}
        <div className="application-report-overview">
          {financing.length > 0 && <section className="application-financing" aria-label="נתוני מימון מרכזיים">
            <Facts facts={financing} className="application-metrics" />
          </section>}
          {deal.length > 0 && <section><h3>פרטי העסקה והנכס</h3><Facts facts={deal} /></section>}
          {payments.length > 0 && <section className="application-report-table">
            <h3>לוח תשלומים למוכר</h3>
            <table className="report-table">
              <thead><tr><th scope="col">תשלום</th><th scope="col">תאריך</th><th scope="col">סכום</th></tr></thead>
              <tbody>{payments.map((item, index) => <tr key={index}>
                <td>{index + 1}</td><td><bdi>{item.date ? dayLabel(item.date, { dateStyle: 'medium' }) : '—'}</bdi></td>
                <td><bdi>{savedCash(item.amount) ?? '—'}</bdi></td>
              </tr>)}</tbody>
            </table>
          </section>}
          <section>
            <h3>סיכום הכנסות והתחייבויות</h3>
            <Facts className="application-metrics application-income-metrics" facts={[
              ['סך הכנסות נטו', cash(summary.income)], ['סך התחייבויות', cash(summary.commitments)],
              ['סך הכנסה פנויה', cash(summary.available)],
            ]} />
          </section>
        </div>
      </ReportPage>
      <ReportPage brand={brand} continuation>
        <ReportDetailGroup disclosure={!brand} title="פרטי הלווים והכנסות">
          <div className="application-report-details">
            {brand && <header className="application-report-continuation">
              <div><p>סיכום בקשת משכנתא · {client.name}</p><h2>פרטי הלווים והכנסות</h2></div>
            </header>}
            <div className="application-report-borrowers">
              <h3>פרטי הלווים</h3>
              {client.borrowers.map((borrower, index) => <section className="application-report-borrower" key={index}>
                <h4>לווה {index + 1}{borrower.name && ` · ${borrower.name}`}</h4>
                <Facts facts={[
                  ['מספר תעודת זהות', borrower.identityNumber && (showFullIdentity ? borrower.identityNumber : `•••••${borrower.identityNumber.slice(-4)}`)],
                  ...availableFacts([
                    ['טלפון', borrower.phone], ['דוא״ל', borrower.email], ['כתובת מגורים', borrower.address],
                    ['תעסוקה', employmentLabels[borrower.employment]], ['מקום עבודה', borrower.employer], ['תפקיד', borrower.jobTitle],
                    ['תאריך לידה', borrower.birthDate && dayLabel(borrower.birthDate, { dateStyle: 'long' })],
                    ['תחילת עבודה', borrower.employmentStart && dayLabel(borrower.employmentStart, { dateStyle: 'long' })],
                    ...((borrower.payslips ?? []).map((amount, position): Fact => [`תלוש ${position + 1} נטו`, savedCash(amount)])),
                    ...(borrower.employment === 'self' ? (borrower.assessments ?? []).map((amount, position): Fact =>
                      [position === 0 ? 'הכנסה שנתית נטו, שומה אחרונה' : 'הכנסה שנתית נטו, שומה קודמת', savedCash(amount)]) : []),
                    ['מקור ההכנסה העיקרית', {
                      assessments: 'ממוצע שומות המס', payslips: 'ממוצע של שלושה תלושים',
                      manual: borrower.income ? 'הכנסה שהוזנה' : undefined,
                    }[primaryIncomeSource(borrower)]],
                    ['הכנסה ידנית לחודש', primaryIncomeSource(borrower) === 'manual' ? savedCash(borrower.income) : undefined],
                    ['סך הכנסה נטו לחודש כולל הכנסות נוספות', cash(borrowerIncome(borrower))],
                    ['התחייבויות לחודש', savedCash(borrower.commitments)],
                  ]),
                ]} />
              </section>)}
            </div>
            {client.guarantors?.length ? <div className="application-report-borrowers">
              <h3>ערבים</h3>
              {client.guarantors.map((guarantor, index) => <section className="application-report-borrower" key={index}>
                <h4>{guarantorLabel(guarantor, index)} · {guarantorKindLabels[guarantor.kind]}</h4>
                <Facts facts={[
                  ['מספר תעודת זהות', guarantor.identityNumber && (showFullIdentity ? guarantor.identityNumber : `•••••${guarantor.identityNumber.slice(-4)}`)],
                  ...availableFacts([
                    ['קרבה ללווים', guarantor.relation && guarantorRelationLabels[guarantor.relation]],
                    ['מצב משפחתי', guarantor.maritalStatus && maritalStatusLabels[guarantor.maritalStatus]],
                    ['דירה בבעלותו', guarantor.ownsProperty ? 'כן' : undefined],
                    ['טלפון', guarantor.phone], ['דוא״ל', guarantor.email], ['כתובת מגורים', guarantor.address],
                    ['תאריך לידה', guarantor.birthDate && dayLabel(guarantor.birthDate, { dateStyle: 'long' })],
                    ['תעסוקה', employmentLabels[guarantor.employment]], ['מקום עבודה', guarantor.employer], ['תפקיד', guarantor.jobTitle],
                    ['תחילת עבודה', guarantor.employmentStart && dayLabel(guarantor.employmentStart, { dateStyle: 'long' })],
                    ['הכנסה נטו לחודש', cash(borrowerIncome(guarantor))],
                    ['התחייבויות לחודש', savedCash(guarantor.commitments)],
                  ]),
                ]} />
              </section>)}
              {support.count > 0 && support.amount !== undefined && <p className="financing-hint">
                תוספת להכנסה הפנויה מערבות תומכת: <bdi>{cash(support.amount)}</bdi> לחודש.
              </p>}
            </div> : null}
            {loans.length > 0 && <section className="application-report-table">
              <h3>הלוואות קיימות</h3>
              <table className="report-table">
                <thead><tr><th scope="col">לווה</th><th scope="col">סוג</th><th scope="col">החזר חודשי</th><th scope="col">מועד סיום</th></tr></thead>
                <tbody>{loans.map((item, index) => <tr key={index}>
                  <td>{item.borrower}</td><td>{item.kind || '—'}</td><td><bdi>{savedCash(item.monthly) ?? '—'}</bdi></td>
                  <td><bdi>{item.ends ? dayLabel(item.ends, { dateStyle: 'medium' }) : '—'}</bdi></td>
                </tr>)}</tbody>
              </table>
            </section>}
            {otherIncome.length > 0 && <section className="application-report-table">
              <h3>הכנסות נוספות</h3>
              <table className="report-table">
                <thead><tr><th scope="col">לווה</th><th scope="col">מקור</th><th scope="col">נטו לחודש</th></tr></thead>
                <tbody>{otherIncome.map((item, index) => <tr key={index}>
                  <td>{item.borrower}</td><td>{item.source || '—'}</td><td><bdi>{savedCash(item.amount) ?? '—'}</bdi></td>
                </tr>)}</tbody>
              </table>
            </section>}
          </div>
        </ReportDetailGroup>
      </ReportPage>
      {(brand || eligibility.length > 0 || borrowerEligibility.length > 0) && <ReportPage brand={brand} continuation>
        <ReportDetailGroup disclosure={!brand} title="נתוני זכאות">
          <section className="application-report-table">
            {brand ? <header className="application-report-continuation">
              <div><p>סיכום בקשת משכנתא · {client.name}</p><h2>נתוני זכאות</h2></div>
            </header> : null}
            {eligibility.length > 0 && <section className="application-report-eligibility"><h3>נתוני משפחה</h3><Facts facts={eligibility} /></section>}
            {borrowerEligibility.map(item => <section className="application-report-borrower" key={item.index}>
              <h4>{item.name}</h4><Facts facts={item.facts} />
            </section>)}
            {eligibility.length === 0 && borrowerEligibility.length === 0 && <p className="application-report-eligibility">לא הוזנו נתוני זכאות בתיק.</p>}
            {brand && <footer className="report-foot">סיכום בהתאם לנתונים שנשמרו בתיק במועד ההפקה.</footer>}
          </section>
        </ReportDetailGroup>
      </ReportPage>}
    </>
  )
}
