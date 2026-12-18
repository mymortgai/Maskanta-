/** Switches between the calendar and the tasks, which share one place in the menus. */
export function AgendaSwitch({ active }: { active: 'calendar' | 'tasks' }) {
  return (
    <nav className="agenda-switch rate-mode" aria-label="יומן ומשימות">
      <a href="#calendar" aria-current={active === 'calendar' ? 'page' : undefined}>יומן</a>
      <a href="#tasks" aria-current={active === 'tasks' ? 'page' : undefined}>משימות</a>
    </nav>
  )
}
