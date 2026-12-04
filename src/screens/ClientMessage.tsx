import { useRef, useState } from 'react'
import { ChevronDown, Copy } from 'lucide-react'
import { clientMessage } from '../storage/clientMessages'
import { stageLabels, whatsappLink, type Client } from '../storage/crm'

export function ClientMessage({ client }: { client: Client }) {
  const [draft, setDraft] = useState(() => clientMessage(client.stage, client.name))
  const [status, setStatus] = useState('')
  const editor = useRef<HTMLTextAreaElement>(null)
  const whatsapp = whatsappLink(client.phone)

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.trim())
      setStatus('ההודעה הועתקה.')
    } catch {
      editor.current?.focus()
      editor.current?.select()
      setStatus('הטקסט סומן. אפשר להעתיק אותו ידנית.')
    }
  }

  return (
    <details className="panel overview-disclosure">
      <summary><strong>הודעה ללקוח</strong><ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="calc-form">
        <label className="calc-field">נוסח להעתקה · {stageLabels[client.stage]}
          <textarea ref={editor} rows={4} maxLength={1000} value={draft} onChange={event => {
            setDraft(event.target.value)
            setStatus('')
          }} />
        </label>
        <div className="entry-actions">
          <button type="button" className="pill secondary-action quick-action" onClick={() => void copy()} disabled={!draft.trim()}>
            <Copy size={16} aria-hidden="true" />העתקת הודעה
          </button>
          {whatsapp && <a className="pill quick-action" href={whatsapp} target="_blank" rel="noreferrer">פתיחת וואטסאפ</a>}
        </div>
        {status && <p role="status">{status}</p>}
      </div>
    </details>
  )
}
