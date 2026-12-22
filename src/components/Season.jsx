import React, { useState } from 'react'
import { PROGRAM } from '../config.js'
import { TESTS, WEEKS, SESSION, TEST_WEEKS } from '../data/program.js'
import { fmt, pct, improvement } from '../lib/stats.js'

function record(a,t) {
  const values = (a.results[t.id] || []).filter(Number.isFinite)
  if (!values.length) return null
  return (t.lowerIsBetter ? Math.min : Math.max)(...values)
}

export function Records({ athlete }) {
  return <div className="records">{TESTS.map(t => <div key={t.id}>
    <small>{t.short}</small><strong>{fmt(t.id,record(athlete,t))}</strong>
  </div>)}</div>
}

export function Passport({ athlete, count, testId }) {
  const [event,setEvent] = useState(TESTS.find(t=>t.id===testId) || TESTS[0])
  const values = athlete.results[event.id] || []
  const compared = values[0] != null && values.slice(1).some(Number.isFinite)
  const gain = improvement(event.id,values)
  return <div className="passport">
    <div className="label-row"><span>{athlete.sample ? 'Sample athlete' : 'Speed Work Sundays'}</span><b>SWS</b></div>
    <div className="identity">{athlete.name}</div>
    <div className="byline">{[athlete.sport,athlete.age && 'Age '+athlete.age,count != null && count+' badges'].filter(Boolean).join('  /  ')}</div>
    <div className="pick-event" role="group" aria-label="Choose a test">
      {TESTS.map(t=><button key={t.id} aria-pressed={t.id===event.id} onClick={()=>setEvent(t)}>{t.short}</button>)}
    </div>
    <div key={event.id} className="results-row" aria-live="polite">
      <div>{event.name} <span>{compared ? pct(gain)+' since Week 1' : 'Testing days'}</span></div>
      <div className="records">{TEST_WEEKS.map((week,i)=><div key={week}>
        <small>Week {week}</small><strong>{fmt(event.id,values[i])}</strong>
      </div>)}</div>
    </div>
  </div>
}

// The export uses only numeric records and the badge count.
export async function downloadRecords(athlete, count) {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const c = canvas.getContext('2d')
  c.fillStyle='#071529'
  c.fillRect(0,0,1080,1350)
  c.fillStyle='#ff493e'
  for(let x=876;x<1120;x+=80) {
    c.beginPath()
    c.moveTo(x,0); c.lineTo(x+48,0); c.lineTo(x-52,300); c.lineTo(x-100,300); c.fill()
  }
  function line(text,y,size,color='#fff') {
    c.fillStyle=color
    c.font=size+'px Anton, sans-serif'
    c.fillText(text,80,y,920)
  }
  line('SPEED WORK SUNDAYS',105,46,'#ff6357')
  line(athlete.sample ? 'SAMPLE CARD' : 'MY BESTS',295,122)
  TESTS.forEach((t,i)=>{
    const y = 385+i*178
    c.fillStyle='#233955'
    c.fillRect(80,y,920,3)
    line(t.name.toUpperCase(),y+95,44,'#b2c7de')
    c.textAlign='right'
    c.fillStyle='#fff'
    c.font='94px Anton, sans-serif'
    c.fillText(fmt(t.id,record(athlete,t)),1000,y+116,440)
    c.textAlign='left'
  })
  line(count+(count===1?' BADGE':' BADGES')+' EARNED',1180,50,'#ff6357')
  line('SPEEDWORKSUNDAYS.COM',1280,36)
  const a = document.createElement('a')
  a.href=canvas.toDataURL('image/png')
  a.download='SWS-personal-bests.png'
  a.click()
}

export function Journey() {
  const [week,pick]=useState(WEEKS[0])
  return <section className="section journey">
    <h2>Ten Sundays on the track</h2>
    <p className="sub">Choose a week to see the workout. We measure progress in Weeks 1, 5 and 10.</p>
    <div className="week-line" role="group" aria-label="Training week">
      {WEEKS.map(w=><button key={w.n} aria-label={'Week '+w.n} aria-pressed={week.n===w.n} className={w.test?'test':''} onClick={()=>pick(w)}>{String(w.n).padStart(2,'0')}</button>)}
    </div>
    <div className="week-copy" aria-live="polite">
      <div><small>Week {week.n} / {week.focus}</small><h3>{week.title}</h3><p>{week.blurb}</p></div>
      <a className="btn btn-ghost" href="#plan" onClick={()=>sessionStorage.setItem('sws_plan_week',week.n)}>See the drills →</a>
    </div>
  </section>
}

export function Parents() {
  return <section className="section parents">
    <div><h2>Before Sunday</h2>
    <a href={'mailto:'+PROGRAM.contact}>Email Coach Gabe</a></div>
    <div>{[
      ['Can beginners join?', 'Yes. Athletes ages '+PROGRAM.ages+' from any sport can train here. Everyone starts with their own baseline. The Most Improved ranking compares each athlete with their first results.'],
      ['When and where do we meet?', <>Sundays at <a href={PROGRAM.locationMapUrl} target="_blank" rel="noreferrer">{PROGRAM.location}</a> in Raleigh. {PROGRAM.startDate ? 'First session on '+PROGRAM.startDate+'.' : PROGRAM.startLabel+'.'} Tell us your preferred time at signup. Watch your email for the confirmed schedule.</>],
      ['What happens in an hour?', SESSION.map(s=><div key={s.name}>{s.min} min · {s.name}</div>)],
      ['What should we bring?', 'Water and sneakers or turf cleats. Parents are welcome to stay and help with timing. Training is free. Equipment donations are optional.'],
      ['What if it rains?', 'Check the site by Saturday night for weather updates. Email Coach Gabe if you’re unsure before heading out.'],
      ['Who can see results?', 'The public Speed Board and Speed Cards can show a display name, age, sport, results and badges. Keep your family link private. It connects practice on your device to your athlete’s card. The downloadable graphic leaves out names, ages and contact details.']
    ].map(([q,a])=><details key={q}><summary>{q}</summary><div>{a}</div></details>)}</div>
  </section>
}

export function NextSession({ athlete }) {
  const start=PROGRAM.startDate && new Date(PROGRAM.startDate+'T12:00:00Z')
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/New_York'})
  const day=new Date(today+'T12:00:00Z')
  const index=start ? Math.max(0,Math.ceil((day-start)/604800000)) : 0
  const week=WEEKS[index]
  const date=start && new Date(+start+index*604800000)
  return <div className="next-session">
    <small>{week ? date ? date.toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'}) : PROGRAM.startLabel+' · Date to come' : 'Season complete'}</small>
    <h3>{week ? 'Week '+week.n+' / '+week.title : 'Your final results'}</h3>
    {week && <p>{week.blurb}</p>}
    {!athlete.empty && <><small>Personal records</small>
    <Records athlete={athlete}/></>}
  </div>
}
