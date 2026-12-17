import { Fragment } from 'react'
import { Check, CircleAlert, Star } from 'lucide-react'
import { compareMixes, mixParts, type MixColumn, type MixCompareInput, type MixPart } from '../calculations/mixCompare'
import { rateRows } from '../calculations/offerComparison'
import { formatMoney } from '../calculations/display'
import { localDate, riskLabels, type Client } from '../storage/crm'
import type { Limits } from '../storage/preferences'

const money = (value: number) => formatMoney(Math.round(value), 0)
const percent = (value: number) => `${Math.round(value)}%`
const years = (months: number) => months % 12 ? `${months} ח׳` : `${months / 12} ש׳`
const metrics = [
  ['החזר ראשון', column => column.summary.first], ['החזר מרבי', column => column.summary.peak],
  ['החזר בתרחיש קיצון', column => column.stress], ['סך תשלומים', column => column.summary.total],
  ['סך ריבית והצמדה', column => column.summary.interest], ['החזר לכל ₪', column => column.summary.perShekel],
] as const satisfies readonly (readonly [string, (column: MixColumn) => number])[]

function Composition({ parts }: { parts: Record<MixPart, number> }) {
  const shown = (Object.keys(mixParts) as MixPart[]).filter(part => parts[part] >= 0.5)
  return <>
    <div className="mix-bar" role="img" aria-label={shown.map(part => `${mixParts[part]} ${percent(parts[part])}`).join(', ')}>
      {shown.map(part => <i key={part} className={`part-${part}`} style={{ width: `${parts[part]}%` }} />)}
    </div>
    <ul className="mix-legend" aria-hidden="true">{shown.map(part => <li key={part}><b className={`part-${part}`} />{mixParts[part]} {percent(parts[part])}</li>)}</ul>
  </>
}

/** One mix in detail: its composition, tracks, key numbers, and strengths and weaknesses. */
export function MixDetail({ column, open }: { column: MixColumn; open?: boolean }) {
  const tracks = <table className="mix-tracks">
    <thead><tr><th scope="col">מסלול</th><th scope="col">סכום</th><th scope="col">תקופה</th><th scope="col">ריבית</th><th scope="col">החזר</th></tr></thead>
    <tbody>{column.tracks.map((track, index) => <tr key={index}>
      <th scope="row">{track.label}<small> · {percent(track.share)}</small></th>
      <td><bdi>{Math.round(track.amount).toLocaleString('en-US')}</bdi></td><td>{years(track.months)}</td>
      <td><bdi>{track.rate}</bdi></td><td><bdi>{Math.round(track.first).toLocaleString('en-US')}</bdi></td>
    </tr>)}</tbody>
  </table>
  return <>
    <Composition parts={column.parts} />
    {open ? tracks : <details className="mix-tracks-fold"><summary>פירוט המסלולים ({column.tracks.length})</summary>{tracks}</details>}
    <dl className="mix-numbers">
      <div><dt>החזר ראשון</dt><dd><bdi>{money(column.summary.first)}</bdi></dd></div>
      <div><dt>בתרחיש קיצון</dt><dd><bdi>{money(column.stress)}</bdi></dd></div>
      <div><dt>סך תשלומים</dt><dd><bdi>{money(column.summary.total)}</bdi></dd></div>
    </dl>
    {(column.pros.length > 0 || column.cons.length > 0) && <ul className="mix-pros-cons">
      {column.pros.map(text => <li key={text} className="pro"><Check size={15} aria-label="יתרון" />{text}</li>)}
      {column.cons.map(text => <li key={text} className="con"><CircleAlert size={15} aria-label="חיסרון" />{text}</li>)}
    </ul>}
  </>
}

export const FitTag = () => <span className="mix-fit-tag"><Star size={13} aria-hidden="true" /> מתאים להעדפה</span>

function Card({ column, selected, fit }: { column: MixColumn; selected: boolean; fit: boolean }) {
  return <article className={`mix-card${selected ? ' selected' : ''}`} aria-label={column.name}>
    <div className="mix-card-head">
      <h4>{column.name}</h4>
      {selected && <span className="stage-chip status-chosen"><Check size={13} aria-hidden="true" /> נבחר להגשה</span>}
      {fit && !selected && <FitTag />}
    </div>
    <MixDetail column={column} open />
  </article>
}

export type MixComparison = ReturnType<typeof compareMixes>

export function useMixComparison(client: Client, mixes: MixCompareInput[], limits?: Limits, target?: number) {
  return compareMixes(mixes, client, limits, target, localDate())
}

/** Who leads on cost, stability and the first payment, and which mix fits the client's preference. */
export function MixLeaders({ client, result }: { client: Client; result: MixComparison }) {
  const { columns, leaders, fit } = result
  const risk = client.application?.mixPreferences?.risk
  return <>
    <p className="financing-hint">{columns.length} תמהילים{risk && ` · העדפת הלקוח: ${riskLabels[risk]}`}. תרחיש קיצון: פריים עולה ב־{result.stress.rateChange}% ומדד {result.stress.annualIndex}% בשנה, מהשנה השנייה.</p>
    <dl className="mix-leaders">
      {leaders.cheapest && <div><dt>הכי זול לאורך זמן</dt><dd>{leaders.cheapest.name}</dd></div>}
      {leaders.stablest && <div><dt>הכי יציב</dt><dd>{leaders.stablest.name}</dd></div>}
      {leaders.lowestFirst && <div><dt>החזר התחלתי נמוך</dt><dd>{leaders.lowestFirst.name}</dd></div>}
      {leaders.sensitive && <div><dt>הכי רגיש לשינויים</dt><dd>{leaders.sensitive.name}</dd></div>}
      {fit && <div className="fit"><dt><Star size={14} aria-hidden="true" /> מתאים להעדפת הלקוח ({riskLabels[fit.risk].split(':')[0]})</dt><dd>{fit.name}</dd></div>}
    </dl>
  </>
}

/** The key numbers, composition and rates of every mix in one table, with the labels kept in view. */
export function MixSummaryTable({ result, mixes, selectedId, print }: { result: MixComparison; mixes: MixCompareInput[]; selectedId?: string; print?: boolean }) {
  const { columns } = result
  const byId = new Map(mixes.map(item => [item.id, item.mix]))
  const rates = rateRows(columns.map(column => ({ mix: byId.get(column.id)!, requested: false })))
  const lowest = (value: (column: MixColumn) => number) => Math.min(...columns.map(value))
  return <>
    <h4 className="mix-table-title">טבלה מסכמת</h4>
    <div className="schedule-scroll compare-scroll" tabIndex={print ? undefined : 0} role="region" aria-label="טבלה מסכמת של התמהילים">
      <table className="schedule-table compare-table mix-summary-table">
        <thead><tr><th scope="col">מדד</th>{columns.map(column => <th scope="col" key={column.id}>{column.name}{column.id === selectedId && ' ✓'}</th>)}</tr></thead>
        <tbody>
          {metrics.map(([label, value]) => {
            const best = lowest(value)
            return <tr key={label}><th scope="row">{label}</th>{columns.map(column => <td key={column.id} className={value(column) === best ? 'best' : undefined}>
              <bdi>{label === 'החזר לכל ₪' ? value(column).toFixed(2) : money(value(column))}</bdi></td>)}</tr>
          })}
          {(Object.keys(mixParts) as MixPart[]).filter(part => columns.some(column => column.parts[part] >= 0.5)).map(part =>
            <tr key={part}><th scope="row">{mixParts[part]}</th>{columns.map(column => <td key={column.id}><bdi>{percent(column.parts[part])}</bdi></td>)}</tr>)}
          {rates.length > 0 && <tr className="mix-table-section"><th scope="row" colSpan={columns.length + 1}>ריבית לפי מסלול</th></tr>}
          {rates.map(row => <Fragment key={row.key}><tr><th scope="row">{row.label}</th>{row.cells.map((cell, index) => <td key={columns[index].id}>
            <bdi>{!cell || !Number.isFinite(cell.rate) ? '—' : cell.margin !== undefined
              ? `P${cell.margin >= 0 ? '+' : '−'}${Math.abs(cell.margin).toFixed(2)}` : `${cell.rate.toFixed(2)}%`}</bdi></td>)}</tr></Fragment>)}
        </tbody>
      </table>
    </div>
  </>
}

/** The whole comparison as printed in the client report: leaders, every mix in detail, and the summary table. */
export function MixCompareView({ client, mixes, selectedId, limits, target }: {
  client: Client; mixes: MixCompareInput[]; selectedId?: string; limits?: Limits; target?: number
}) {
  const result = useMixComparison(client, mixes, limits, target)
  if (result.columns.length < 2) return null
  return <div className="mix-compare-view">
    <MixLeaders client={client} result={result} />
    <div className="mix-cards">{result.columns.map(column => <Card key={column.id} column={column} selected={column.id === selectedId}
      fit={column.id === result.fit?.id} />)}</div>
    <MixSummaryTable result={result} mixes={mixes} selectedId={selectedId} print />
  </div>
}
