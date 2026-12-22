import React from 'react'

// A paper race bib that fills in as a parent types. First name only, on screen and in the saved image.
export const firstName = s => (s || '').trim().split(/\s+/)[0].slice(0, 14)

export default function Bib({ name, number, waitlist, small }) {
  const n = firstName(name)
  return (
    <div className={`bib ${small ? 'bib-small' : ''}`} role="img" aria-label={`Race bib${number ? ` number ${number}` : ''}${n ? ` for ${n}` : ''}`}>
      <i /><i /><i /><i />
      <div className="bib-band">Speed Work Sundays</div>
      <strong>{number ?? 'SWS'}</strong>
      <span style={{ fontSize: n.length > 9 ? '1.15em' : undefined }}>{n || 'Your athlete'}</span>
      {waitlist && <em>Waitlist</em>}
    </div>
  )
}

export async function saveBib(name, number) {
  await document.fonts.ready
  const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 1000
  const c = cv.getContext('2d')
  c.fillStyle = '#f7f5ef'; c.fillRect(0, 0, 1200, 1000)
  c.fillStyle = '#d62b22'; c.fillRect(0, 0, 1200, 190)
  c.textAlign = 'center'
  c.fillStyle = '#fff'; c.font = '92px Anton, sans-serif'; c.fillText('SPEED WORK SUNDAYS', 600, 130)
  c.fillStyle = '#07142b'; c.font = '520px Anton, sans-serif'; c.fillText(String(number), 600, 690, 1050)
  c.font = '160px Anton, sans-serif'; c.fillText(firstName(name).toUpperCase(), 600, 905, 1050)
  c.fillStyle = '#050d1c'
  ;[[50, 50], [1150, 50], [50, 950], [1150, 950]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 18, 0, 7); c.fill() })
  const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = 'SWS-race-bib.png'; a.click()
}
