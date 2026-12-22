import React, { useEffect, useRef, useState } from 'react'
import { PROGRAM } from '../config.js'
import { WEEKS, DRILLS } from '../data/program.js'
import { overallImprovement, pct } from '../lib/stats.js'
import { getFamily, answer, ask, postUpdate, headcount, nextSunday, today } from '../lib/store.js'

const FKEY = 'sws_family_v1'
export const getFamilyToken = () => { try { return localStorage.getItem(FKEY) } catch { return null } }
export async function claimFamily(token) {
  const f = await getFamily(token)
  try { localStorage.setItem(FKEY, token); localStorage.setItem('sws_side', 'parent') } catch { /* storage blocked */ }
  return f
}

const day = (d, long) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: long ? 'long' : 'short', month: long ? 'long' : 'short', day: 'numeric' })
const HEAD = { on: "We're on", moved: 'Something changed', off: 'Called off', recap: 'Last Sunday' }

// The one update that matters now: a session still ahead, or a recap from the last week.
export function currentUpdate(list) {
  const u = list?.[0]
  if (!u) return null
  if (u.kind !== 'recap') return u.session_date >= today() ? u : null
  return (Date.now() - new Date(`${u.session_date}T12:00:00`)) / 86400000 <= 7 ? u : null
}

export function SundayStrip({ u }) {
  const [open, setOpen] = useState(false)
  if (!u) return null
  return (
    <div className={`sunday-strip ${u.kind}`} role="status">
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        <b>{HEAD[u.kind]}</b><span>{day(u.session_date)}{u.session_time && u.kind !== 'off' && u.kind !== 'recap' ? `, ${u.session_time}` : ''}</span><i aria-hidden="true">{open ? '−' : '+'}</i>
      </button>
      {open && <p>{u.body || 'No extra details from Coach Gabe.'}</p>}
    </div>
  )
}

/* ---------- the family page: one private link per household ---------- */
const TOPICS = ['Question', 'Injury or health', 'Pickup change', 'Schedule']

export function FamilyHome({ token, updates, athletes, openAthlete, onAthleteView }) {
  const [f, setF] = useState(null)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => { getFamily(token).then(setF).catch(() => setErr('Your family page did not load. Check your connection and reload.')) }, [token])
  const u = currentUpdate(updates)
  const asking = u && (u.kind === 'on' || u.kind === 'moved')
  const set = async (a, coming) => {
    const before = f
    setF({ ...f, athletes: f.athletes.map(x => x.id === a.id ? { ...x, answers: { ...x.answers, [u.session_date]: coming } } : x) })
    try { await answer(token, a.id, u.session_date, coming); setNote(coming ? `Coach Gabe knows ${a.name.split(' ')[0]} is coming.` : `Coach Gabe knows ${a.name.split(' ')[0]} is out this Sunday.`) }
    catch { setF(before); setNote('That did not save. Check your connection and tap again.') }
  }
  if (err) return <section className="section"><p role="alert">{err}</p></section>
  if (!f) return <section className="section"><p className="small">Loading your family page…</p></section>

  return (
    <>
      <section className="section family">
        <h1 className="me-hi">Hi {f.parent || 'there'}</h1>
        {u ? (
          <div className={`notice ${u.kind}`}>
            <h2>{HEAD[u.kind]}</h2>
            <p className="notice-when">{day(u.session_date, true)}{u.session_time && !['off', 'recap'].includes(u.kind) ? `, ${u.session_time}` : ''}</p>
            {u.body && <p>{u.body}</p>}
            {u.kind !== 'off' && u.kind !== 'recap' && <a href={PROGRAM.locationMapUrl} target="_blank" rel="noreferrer">Directions to {PROGRAM.location}</a>}
          </div>
        ) : <p className="me-status">Nothing scheduled right now. The next update from Coach Gabe shows up here and in your email.</p>}

        <div className="kids">
          {f.athletes.map(a => {
            const full = athletes.find(x => x.id === a.id)
            const ans = u ? a.answers[u.session_date] : undefined
            return (
              <div key={a.id} className="kid">
                <div className="kid-top"><b>{a.name}</b>{full && <button className="linkish" onClick={() => openAthlete({ ...full, name: a.name })}>{full.empty ? 'Speed Card' : `Speed Card, ${pct(overallImprovement(full))}`}</button>}</div>
                {asking && <div className="switch" role="group" aria-label={`Is ${a.name} coming?`}>
                  <button aria-pressed={ans === true} onClick={() => set(a, true)}>Coming</button>
                  <button aria-pressed={ans === false} onClick={() => set(a, false)}>Can't make it</button>
                </div>}
              </div>
            )
          })}
        </div>
        <p className="small" role="status">{note || (asking ? 'You can change your answer any time before we start.' : '')}</p>
      </section>
      <AskCoach token={token} phone={f.phone} />
      {updates.length > 1 && (
        <section className="section">
          <h2>Earlier updates</h2>
          <div className="past">{updates.slice(1).map(x => <details key={x.id}><summary><span><b>{HEAD[x.kind]}</b> {day(x.session_date)}</span></summary><p>{x.body || 'No extra details.'}</p></details>)}</div>
        </section>
      )}
      {onAthleteView && <section className="section"><button className="btn btn-ghost btn-block" onClick={onAthleteView}>Switch to the athlete page</button></section>}
    </>
  )
}

function AskCoach({ token, phone }) {
  const [topic, setTopic] = useState(TOPICS[0])
  const [body, setBody] = useState('')
  const [state, setState] = useState('idle')
  const send = async e => {
    e.preventDefault()
    if (!body.trim()) return
    setState('sending')
    try { await ask(token, topic, body); setBody(''); setState('sent') } catch { setState('error') }
  }
  return (
    <section className="section askcoach">
      <h2>Ask Coach Gabe</h2>
      <p className="sub">This goes to his email, and his reply comes to yours. Other families can't see it.</p>
      <form onSubmit={send}>
        <div className="chips" role="group" aria-label="What is it about?">{TOPICS.map(t => <button key={t} type="button" aria-pressed={t === topic} onClick={() => setTopic(t)}>{t}</button>)}</div>
        <div className="field"><label htmlFor="ask-body">Your message</label><textarea id="ask-body" rows="4" maxLength={1500} required value={body} onChange={e => { setBody(e.target.value); if (state !== 'sending') setState('idle') }} /></div>
        <button className="btn btn-red" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send to Coach Gabe'}</button>
        <p className="small" role="status">{state === 'sent' ? 'On its way to Coach Gabe.' : state === 'error' ? `That did not send. Your message is still here. Try again, or email ${PROGRAM.contact}.` : ''}</p>
      </form>
      {phone && <p className="ask-now">Running late, or something urgent on a Sunday? <a href={`sms:${phone.replace(/\D/g, '')}`}>Text {phone}</a></p>}
      <p className="small">Messages here are between Coach Gabe and parents. Athletes don't get messages through this site.</p>
    </section>
  )
}

/* ---------- coach side: post once, everyone knows ---------- */
const KINDS = [['on', "We're on"], ['moved', 'Change'], ['off', 'Called off'], ['recap', 'Recap']]
const draft = (kind, week) => {
  const w = WEEKS.find(x => x.n === week)
  if (kind === 'on') return `Week ${w.n}: ${w.title}. ${w.blurb} Bring water, plus sneakers or turf cleats.`
  if (kind === 'off') return 'We are not meeting this Sunday. I will post the plan for next week here.'
  if (kind === 'recap') return `Week ${w.n}: ${w.title}. ${w.blurb}${w.home.length ? `\n\nAt home this week, about 10 minutes: ${w.home.map(id => `${DRILLS[id].name} (${DRILLS[id].reps})`).join(', ')}.` : ''}`
  return ''
}

export function CoachLine({ pin, updates, onPosted }) {
  const last = updates?.[0]
  const [kind, setKind] = useState('on')
  const [week, setWeek] = useState(last?.week || 1)
  const [date, setDate] = useState(last && last.session_date >= today() ? last.session_date : nextSunday())
  const [time, setTime] = useState(last?.session_time || '')
  const [body, setBody] = useState(() => draft('on', last?.week || 1))
  const touched = useRef(false)
  const [email, setEmail] = useState(true)
  const [arm, setArm] = useState(false)
  const [msg, setMsg] = useState('')
  const [heads, setHeads] = useState(null)
  useEffect(() => { if (!touched.current) setBody(draft(kind, week)); setArm(false) }, [kind, week])
  const pick = k => { touched.current = false; setKind(k) }
  const loadHeads = () => headcount(pin, date).then(setHeads).catch(() => setMsg('Enter the coach PIN above first.'))
  const post = async () => {
    if (!date || (['on', 'moved'].includes(kind) && !time.trim()) || (kind === 'moved' && !body.trim())) { setMsg(kind === 'moved' && !body.trim() ? 'Say what changed.' : 'Add the date and time first.'); return }
    if (!arm) { setArm(true); setMsg(''); return }
    try {
      const n = await postUpdate(pin, { kind, session_date: date, session_time: time.trim(), week, body: body.trim() }, email)
      setMsg(email ? `Posted. ${n} ${n === 1 ? 'family is' : 'families are'} being emailed.` : 'Posted to the site. No email sent.')
      setArm(false); touched.current = false; onPosted()
    } catch { setArm(false); setMsg('Not posted. Check the coach PIN and signal.') }
  }
  const group = v => heads.filter(h => (h.coming ?? null) === v)
  return (
    <section className="section coachline">
      <h2>Tell the parents</h2>
      <p className="sub">Post once. It shows at the top of the site and goes to every confirmed family's email.</p>
      <div className="card">
        <div className="switch four" role="group" aria-label="Kind of update">{KINDS.map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => pick(k)}>{l}</button>)}</div>
        <div className="grid-2" style={{ marginTop: 16 }}>
          <div className="field"><label htmlFor="cl-date">Sunday</label><input id="cl-date" type="date" value={date} onChange={e => { setDate(e.target.value); setHeads(null); setArm(false) }} /></div>
          <div className="field"><label htmlFor="cl-time">Time</label><input id="cl-time" value={time} placeholder="2:00 PM" onChange={e => { setTime(e.target.value); setArm(false) }} /></div>
        </div>
        <div className="field"><label htmlFor="cl-week">Week</label><select id="cl-week" value={week} onChange={e => setWeek(Number(e.target.value))}>{WEEKS.map(w => <option key={w.n} value={w.n}>Week {w.n}: {w.title}</option>)}</select></div>
        <div className="field"><label htmlFor="cl-body">Message</label><textarea id="cl-body" rows="5" maxLength={1500} value={body} placeholder={kind === 'moved' ? 'What changed, and what should families do?' : ''} onChange={e => { touched.current = true; setBody(e.target.value); setArm(false) }} /></div>
        <label className="check"><input type="checkbox" checked={email} onChange={e => { setEmail(e.target.checked); setArm(false) }} /> Email every confirmed family too</label>
        <button className="btn btn-red btn-block" style={{ marginTop: 6 }} onClick={post}>{arm ? (email ? 'Yes, post and email everyone' : 'Yes, post it') : 'Post update'}</button>
        <p role="status" className="small">{arm ? 'Read it once more, then tap again to send.' : msg}</p>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="kid-top"><h3 style={{ fontSize: 18 }}>Who's coming</h3><button className="linkish" onClick={loadHeads}>{heads ? 'Refresh' : 'Show'}</button></div>
        {heads && <>
          <div className="tool-stats"><div><span>Coming</span><b className="good">{group(true).length}</b></div><div><span>Out</span><b>{group(false).length}</b></div><div><span>No answer</span><b className="gold">{group(null).length}</b></div></div>
          {[[true, 'Coming'], [false, 'Out'], [null, 'No answer']].map(([v, l]) => group(v).length > 0 && <p key={l} style={{ margin: '12px 0 0', lineHeight: 1.5 }}><b>{l}:</b> {group(v).map(h => h.name).join(', ')}</p>)}
        </>}
      </div>
    </section>
  )
}
