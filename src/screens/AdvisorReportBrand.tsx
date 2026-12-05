export function AdvisorReportBrand({ phone, email }: { phone?: string; email?: string }) {
  return <header className="application-report-brand">
    <img src="./binyamin-logo.png" alt="בנימין, יועץ משכנתאות ופיננסי" width={280} height={364} />
    <div className="application-signature">
      <strong>בנימין אמבאו</strong>
      <span>יועץ משכנתאות ופיננסי</span>
      {phone && <bdi>{phone}</bdi>}
      {email && <bdi>{email}</bdi>}
    </div>
  </header>
}
