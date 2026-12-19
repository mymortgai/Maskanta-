import { CircleAlert, CircleCheck } from 'lucide-react'
import { feasibility } from '../calculations/clientInput'
import { formatMoney } from '../calculations/display'
import { creditHistoryLabels, localDate, type Client } from '../storage/crm'
import { useBankData } from '../storage/BankData'

const cash = (value?: number) => value === undefined ? '—' : formatMoney(Math.round(value), 0)

// What the feasibility check adds to the case summary: support details, the checks and their warnings.
export function FeasibilityNotes({ client, target }: { client: Client; target?: number }) {
  const { limits } = useBankData()
  const result = feasibility(client, limits, target, localDate())
  return (
    <div className="feasibility-check">
      {(result.support || result.targetPayment !== undefined) && <dl className="case-facts application-totals">
        {result.support && <>
          <div><dt>הכנסה פנויה של הלווים</dt><dd><bdi>{cash(result.support.ownDisposable)}</bdi></dd></div>
          <div><dt>תוספת מ{result.support.count > 1 ? 'הערבים התומכים' : 'הערב התומך'}</dt><dd><bdi>{cash(result.support.amount)}</bdi></dd></div>
          <div><dt>החזר מרבי בלי הערב</dt><dd><bdi>{cash(result.support.ownMaxPayment)}</bdi></dd></div>
        </>}
        {result.targetPayment !== undefined && <div><dt>החזר לפי היעד שלך · <bdi>{target}%</bdi></dt>
          <dd><bdi>{cash(result.targetPayment)}</bdi></dd>
        </div>}
      </dl>}
      <ul className="feasibility-notes">
        {result.ltv !== undefined && result.ltvLimit !== undefined && (result.ltvOver
          ? <li className="feasibility-warn"><CircleAlert size={17} aria-hidden="true" />
            <span>שיעור המימון גבוה מהמותר. יש להקטין את ההלוואה ל־<bdi>{cash(result.maxLoan)}</bdi> או להגדיל את ההון העצמי.</span></li>
          : <li className="feasibility-ok"><CircleCheck size={17} aria-hidden="true" /><span>שיעור המימון בתוך המגבלה{result.propertyType && ` · ${result.propertyType}`}.</span></li>)}
        {result.disposable !== undefined && result.disposable <= 0 && <li className="feasibility-warn">
          <CircleAlert size={17} aria-hidden="true" /><span>ההתחייבויות גבוהות מההכנסות, ואין הכנסה פנויה להחזר.</span></li>}
        {result.ages.filter(item => item.age !== undefined).map((item, index) => <li key={index}>
          <span>{item.name}: גיל <bdi>{item.age}</bdi>, ובסיום הלוואה ל־{result.termYears} שנה גיל <bdi>{item.ageAtEnd}</bdi></span>
        </li>)}
        {result.credit && <li className={result.credit === 'issues' ? 'feasibility-warn' : undefined}>
          {result.credit === 'issues' && <CircleAlert size={17} aria-hidden="true" />}
          <span>היסטוריית אשראי: {creditHistoryLabels[result.credit]}
            {result.credit === 'issues' && client.application?.creditNotes && ` · ${client.application.creditNotes}`}</span>
        </li>}
      </ul>
      {result.support && <p className="financing-hint">
        ההכנסה של ערב תומך נספרת אחרי ניכוי ההתחייבויות שלו. בנקים שונים מחשבים ערב תומך אחרת, ולכן כדאי לוודא מול הבנק.
      </p>}
      {!limits && <p className="calc-warning">מגבלות הוראה 329 ממתינות לאימות, ולכן הבדיקה מול המגבלות לא מוצגת.</p>}
      {result.missing.length > 0 && <p className="financing-hint">חסר לבדיקה מלאה: {result.missing.join(', ')}.</p>}
    </div>
  )
}
