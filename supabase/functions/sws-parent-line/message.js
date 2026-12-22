// Plain, short emails for parents. Used by the sender and by scripts/check-parent-line.mjs.
const SITE = 'https://www.speedworksundays.com'
export const day = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })

export function updateEmail(m) {
  const u = m.update_row, when = `${day(u.session_date)}${u.session_time ? `, ${u.session_time}` : ''}`
  const subject = { on: `We're on: ${when}`, moved: `Change for ${day(u.session_date)}`, off: `Called off: ${day(u.session_date)}`, recap: `What ${m.kids || 'your athlete'} worked on, ${day(u.session_date)}` }[u.kind]
  const lead = { on: `Speed Work Sundays is on for ${when}.`, moved: `Something changed for ${when}. Details below.`, off: `Speed Work Sundays is called off for ${day(u.session_date)}.`, recap: `Here is what we worked on ${day(u.session_date)}.` }[u.kind]
  const ask = u.kind === 'on' || u.kind === 'moved' ? `Is ${m.kids || 'your athlete'} coming? Tap your family page to let me know:` : 'Your family page:'
  const text = [`Hi ${m.parent || 'there'},`, lead, u.body, `${ask}\n${SITE}/#family/${m.token}`, 'That link is private to your family. Questions? Just reply to this email.', 'Coach Gabe\nSpeed Work Sundays'].filter(Boolean).join('\n\n')
  return { subject, text }
}
export function questionEmail(m) {
  return { subject: `[SWS] ${m.topic || 'Question'}: ${m.parent || m.email} (${m.kids || 'no athlete'})`, text: `${m.body}\n\nFrom ${m.parent || 'a parent'}, ${m.email}\nAthlete: ${m.kids || 'none on file'}\n\nReply to this email and it goes straight to them.` }
}
