import { useState, type FormEvent } from 'react'
import { Building2, ListChecks, LockKeyhole, Plus, Trash2, UserRound, X } from 'lucide-react'
import { CalculatorCard, CalculatorDisclosure } from './CalculatorSections'
import { banks as defaultBanks, stageLabels, stages, type Stage } from '../storage/crm'
import { bankList, maxDocumentReviewDays, maxLogo, stageTemplates, validDocumentReviewDays, type Profile, type StageTask } from '../storage/workspace'
import type { Vault } from '../storage/useVault'

function Status({ vault, saved }: { vault: Vault; saved: string }) {
  return <>
    {saved && <p role="status" className="financing-hint">{saved}</p>}
    {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
  </>
}

export function BankSettings({ vault }: { vault: Vault }) {
  const current = bankList(vault.data?.workspace)
  const [name, setName] = useState('')
  const [saved, setSaved] = useState('')
  const custom = vault.data?.workspace?.banks !== undefined
  const save = async (banks: string[] | undefined, note: string) => {
    setSaved('')
    if (await vault.workspace(workspace => ({ ...workspace, banks }))) setSaved(note)
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const bank = name.trim()
    if (!bank || current.includes(bank)) return
    void save([...current, bank], `${bank} נוסף.`).then(() => setName(''))
  }

  return (
    <CalculatorCard title="בנקים" icon={Building2} color="blue">
      <p className="financing-hint">הבנקים שמופיעים בהגשה לבנקים בתיק הלקוח.</p>
      <ul className="chip-list">{current.map(bank => <li key={bank}>
        {bank}
        <button type="button" className="chip-remove" aria-label={`הסרת ${bank}`} disabled={vault.busy || current.length === 1}
          onClick={() => void save(current.filter(item => item !== bank), `${bank} הוסר.`)}><X size={15} aria-hidden="true" /></button>
      </li>)}</ul>
      <form className="inline-add" onSubmit={add}>
        <label className="calc-field">בנק נוסף<input value={name} maxLength={60} onChange={event => setName(event.target.value)} /></label>
        <button className="pill secondary-action" type="submit" disabled={vault.busy || !name.trim() || current.includes(name.trim())}>
          <Plus size={16} aria-hidden="true" />הוספה</button>
      </form>
      {custom && <button type="button" className="pill secondary-action quiet-link" disabled={vault.busy}
        onClick={() => void save(undefined, `הרשימה חזרה לברירת המחדל: ${defaultBanks.join(', ')}.`)}>חזרה לרשימת ברירת המחדל</button>}
      <Status vault={vault} saved={saved} />
    </CalculatorCard>
  )
}

type Draft = { title: string; days: string }

function StageEditor({ vault, stage, tasks }: { vault: Vault; stage: Stage; tasks: StageTask[] }) {
  const [draft, setDraft] = useState<Draft[]>(() => tasks.map(task => ({ title: task.title, days: String(task.days) })))
  const [saved, setSaved] = useState('')
  const valid = draft.every(item => item.title.trim() && /^\d{1,2}$/.test(item.days) && Number(item.days) <= 90)
  const set = (index: number, change: Partial<Draft>) => {
    setSaved('')
    setDraft(draft.map((item, position) => position === index ? { ...item, ...change } : item))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid) return
    const next = draft.map(item => ({ title: item.title.trim(), days: Number(item.days) }))
    if (await vault.workspace(workspace => ({ ...workspace, stageTasks: { ...stageTemplates(workspace), [stage]: next } }))) {
      setSaved('נשמר. המשימות ייפתחו בתיקים שיעברו לשלב הזה מעכשיו.')
    }
  }

  return (
    <form className="stage-editor" onSubmit={save}>
      {draft.length === 0 && <p className="financing-hint">אין משימות אוטומטיות בשלב הזה.</p>}
      {draft.map((item, index) => <div className="stage-task" key={index}>
        <label className="calc-field">משימה<input value={item.title} maxLength={160} onChange={event => set(index, { title: event.target.value })} /></label>
        <label className="calc-field">תוך (ימים)<input value={item.days} inputMode="numeric" maxLength={2} dir="ltr"
          aria-invalid={!/^\d{1,2}$/.test(item.days)} onChange={event => set(index, { days: event.target.value.replace(/\D/g, '') })} /></label>
        <button type="button" className="icon-button" aria-label={`מחיקת ${item.title || 'המשימה'}`}
          onClick={() => { setSaved(''); setDraft(draft.filter((_, position) => position !== index)) }}><Trash2 size={18} aria-hidden="true" /></button>
      </div>)}
      <div className="entry-actions">
        <button type="button" className="pill secondary-action" disabled={draft.length >= 12}
          onClick={() => { setSaved(''); setDraft([...draft, { title: '', days: '3' }]) }}><Plus size={16} aria-hidden="true" />משימה</button>
        <button type="submit" className="pill secondary-action" disabled={vault.busy || !valid}>שמירה</button>
      </div>
      <Status vault={vault} saved={saved} />
    </form>
  )
}

export function StageTaskSettings({ vault }: { vault: Vault }) {
  const templates = stageTemplates(vault.data?.workspace)
  const custom = vault.data?.workspace?.stageTasks !== undefined
  const [version, setVersion] = useState(0)
  return (
    <CalculatorCard title="משימות אוטומטיות לפי שלב" icon={ListChecks} color="mint">
      <p className="financing-hint">כשתיק עובר שלב, נפתחות המשימות של השלב עם תאריך יעד לפי מספר הימים. מעקב הצעה מכל בנק ותזכורת תוקף נפתחים בנפרד.</p>
      {stages.filter(stage => stage !== 'first-meeting').map(stage => {
        const tasks = templates[stage] ?? []
        return <CalculatorDisclosure key={`${stage}:${version}`} title={stageLabels[stage]} icon={ListChecks} color="blue"
          summary={tasks.length === 1 ? 'משימה אחת' : tasks.length ? `${tasks.length} משימות` : 'ללא'}>
          <StageEditor vault={vault} stage={stage} tasks={tasks} />
        </CalculatorDisclosure>
      })}
      {custom && <button type="button" className="pill secondary-action quiet-link" disabled={vault.busy}
        onClick={() => void vault.workspace(workspace => ({ ...workspace, stageTasks: undefined })).then(() => setVersion(version + 1))}>
        חזרה למשימות ברירת המחדל</button>}
    </CalculatorCard>
  )
}

// Shrinks the logo to at most 256 pixels so it fits in the encrypted vault.
async function readLogo(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('יש לבחור תמונה מסוג PNG, JPG או WEBP.')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  for (const [type, quality] of [['image/png', undefined], ['image/webp', 0.9], ['image/jpeg', 0.8]] as const) {
    const url = canvas.toDataURL(type, quality)
    if (url.startsWith(`data:${type}`) && url.length <= maxLogo) return url
  }
  throw new Error('התמונה גדולה מדי גם אחרי הקטנה.')
}

export function ProfileSettings({ vault }: { vault: Vault }) {
  const stored = vault.data?.workspace?.profile
  const [profile, setProfile] = useState<Profile>(() => stored ?? { name: '', phone: '', email: '' })
  const [saved, setSaved] = useState('')
  const [problem, setProblem] = useState('')
  const set = (change: Partial<Profile>) => { setSaved(''); setProblem(''); setProfile({ ...profile, ...change }) }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = { ...profile, name: profile.name.trim(), phone: profile.phone.trim(), email: profile.email.trim() }
    if (await vault.workspace(workspace => ({ ...workspace, profile: next }))) setSaved('הפרופיל נשמר.')
  }

  return (
    <CalculatorCard title="פרופיל יועץ" icon={UserRound} color="blue">
      <p className="financing-hint">הפרטים והלוגו ישמשו לדוחות ממותגים שתשלח ללקוחות.</p>
      <form className="calc-form" onSubmit={save}>
        <label className="calc-field">שם מלא או שם העסק<input value={profile.name} maxLength={80} autoComplete="name" onChange={event => set({ name: event.target.value })} /></label>
        <label className="calc-field">טלפון<input value={profile.phone} maxLength={30} type="tel" dir="ltr" autoComplete="tel" onChange={event => set({ phone: event.target.value })} /></label>
        <label className="calc-field">דוא״ל<input value={profile.email} maxLength={120} type="email" dir="ltr" autoComplete="email" onChange={event => set({ email: event.target.value })} /></label>
        <div className="logo-field">
          {profile.logo ? <img src={profile.logo} alt="הלוגו הנוכחי" /> : <span className="logo-empty" aria-hidden="true">לוגו</span>}
          <label className="pill secondary-action file-pick">{profile.logo ? 'החלפת לוגו' : 'בחירת לוגו'}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="visually-hidden" onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) readLogo(file).then(logo => set({ logo }), error => setProblem(error instanceof Error ? error.message : 'לא ניתן לקרוא את התמונה.'))
            }} />
          </label>
          {profile.logo && <button type="button" className="pill secondary-action quiet-link" onClick={() => set({ logo: undefined })}>הסרה</button>}
        </div>
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <button className="pill secondary-action" type="submit" disabled={vault.busy}>שמירת הפרופיל</button>
        <Status vault={vault} saved={saved} />
      </form>
    </CalculatorCard>
  )
}

export function LockSettings({ vault }: { vault: Vault }) {
  const [days, setDays] = useState(vault.data?.workspace?.documentReviewDays?.toString() ?? '')
  const [saved, setSaved] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = days === '' ? undefined : Number(days)
    if (value !== undefined && !validDocumentReviewDays(value)) return
    if (await vault.workspace(workspace => ({ ...workspace, documentReviewDays: value }))) setSaved('הגדרת התזכורת נשמרה.')
  }

  return (
    <CalculatorCard title="אבטחה ונעילה" icon={LockKeyhole} color="mint">
      <p className="financing-hint">כל הנתונים מוצפנים בדפדפן הזה בלבד, ושום דבר לא נשלח לשרת. מסמכי PDF המצורפים לתיק בגרסת האתר נשמרים בכספת המקומית.</p>
      <form className="calc-form" onSubmit={save}>
        <label className="calc-field">תזכורת לבדיקת מסמכים לאחר סגירת תיק (ימים)
          <input type="number" min={1} max={maxDocumentReviewDays} step={1} value={days}
            onChange={event => { setDays(event.target.value); setSaved('') }} />
        </label>
        <p className="financing-hint">השאר ריק כדי לכבות. התזכורת מופיעה במסך ״היום״. הסרת מסמכים מתבצעת ידנית.</p>
        <button className="pill secondary-action" type="submit" disabled={vault.busy}>שמירת תזכורת</button>
        <Status vault={vault} saved={saved} />
      </form>
      <button type="button" className="pill secondary-action" disabled={vault.busy || !vault.data} onClick={vault.lock}>נעילה עכשיו</button>
    </CalculatorCard>
  )
}
