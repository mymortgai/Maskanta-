import { Bookmark, Layers, ShieldCheck, SlidersHorizontal } from 'lucide-react'

export function Mixes() {
  return (
    <>
      <h1>תמהילים</h1>
      <p className="intro">חלוקת סכום המימון בין מסלולים והשוואת חלופות.</p>
      <section className="panel empty">
        <span className="icon-tile mint"><Layers size={24} /></span>
        <h2>אין תמהיל פתוח</h2>
        <p>בונה התמהילים ולוח הסילוקין יתווספו בשלב החישובים המתקדמים.</p>
      </section>
    </>
  )
}

export function Saved() {
  return (
    <>
      <h1>שמורים</h1>
      <p className="intro">תרגולים ותיקי משכנתא במכשיר.</p>
      <section className="panel empty">
        <span className="icon-tile blue"><Bookmark size={24} /></span>
        <h2>אין תיקים שמורים</h2>
        <p>שמירה מקומית ופתיחה חוזרת יתווספו בשלב האחסון.</p>
      </section>
    </>
  )
}

export function Settings() {
  return (
    <>
      <h1>הגדרות</h1>
      <div className="settings-list">
        <section className="panel settings-row">
          <span className="icon-tile mint"><SlidersHorizontal size={22} /></span>
          <div><h2>נתוני שוק וכללי חישוב</h2><p>אפשר להזין ריביות ויעדי החזר במחשבונים. הגדרות קבועות יתווספו בהמשך.</p></div>
        </section>
        <section className="panel settings-row">
          <span className="icon-tile blue"><ShieldCheck size={22} /></span>
          <div><h2>פרטיות וגיבוי</h2><p>נעילה, הצפנה וגיבוי ידני יתווספו עם האחסון המקומי.</p></div>
        </section>
        <section className="panel settings-row">
          <div><h2>גרסת האפליקציה</h2><p><bdi>0.2.0</bdi> · מחשבוני בסיס</p></div>
        </section>
      </div>
    </>
  )
}
