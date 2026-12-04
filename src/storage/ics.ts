// A one-way calendar invitation (.ics) for adding a meeting to the phone's own calendar app.
// Times are written as local ("floating") times, so the event lands at the same clock time on the phone.

const escape = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

function local(date: string, time: string, addMinutes = 0) {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  const value = new Date(Date.UTC(year, month - 1, day, hours, minutes + addMinutes))
  return stamp(value).slice(0, 15)
}

// Lines longer than 75 bytes are folded, as the format requires.
function fold(line: string) {
  const parts: string[] = []
  let current = ''
  for (const character of line) {
    if (new TextEncoder().encode(current + character).length > 74) {
      parts.push(current)
      current = ' ' + character
    } else current += character
  }
  return [...parts, current].join('\r\n')
}

export function meetingIcs(meeting: { id: string; date: string; time: string; minutes: number; location: string; notes: string },
  title: string, now = new Date()) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mashkanta PRO//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${meeting.id}@mashkanta-pro`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${local(meeting.date, meeting.time)}`,
    `DTEND:${local(meeting.date, meeting.time, meeting.minutes)}`,
    `SUMMARY:${escape(title)}`,
    ...meeting.location ? [`LOCATION:${escape(meeting.location)}`] : [],
    ...meeting.notes ? [`DESCRIPTION:${escape(meeting.notes)}`] : [],
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(title)}`, 'TRIGGER:-PT30M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

// The days shown in a month grid: whole weeks from Sunday, covering the month.
export function monthGrid(month: string) {
  const first = new Date(`${month}-01T12:00:00`)
  const start = new Date(first)
  start.setDate(1 - first.getDay())
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12)
  const weeks = Math.ceil((first.getDay() + last.getDate()) / 7)
  return Array.from({ length: weeks * 7 }, (_, index) => {
    const day = new Date(start)
    day.setDate(start.getDate() + index)
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
  })
}
