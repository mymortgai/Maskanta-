export function AdvisorReportBrand({ phone, email }: { phone?: string; email?: string }) {
  return <header className="application-report-brand">
    <img src="./logo.png" alt="בנימין אמבאו, הבית למשכנתאות ופיננסים" width={640} height={545} />
    <div className="application-signature">
      <strong>בנימין אמבאו</strong>
      <span>יועץ משכנתאות ופיננסי</span>
      {phone && <bdi>{phone}</bdi>}
      {email && <bdi>{email}</bdi>}
    </div>
  </header>
}
