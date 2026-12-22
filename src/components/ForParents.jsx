import React, { useEffect, useRef, useState } from 'react'
import { WEEKS, SESSION, TESTS } from '../data/program.js'
import { DEMO_ATHLETES } from '../data/demo.js'
import { overallImprovement, pct } from '../lib/stats.js'
import { Figure, gait } from './Runner.jsx'
import { Passport } from './Season.jsx'

/* ---------- the same eight kids, ranked two ways ---------- */
const KIDS = DEMO_ATHLETES.map(a => ({ id: a.id, name: a.name, age: a.age, forty: a.results.forty[2], gain: overallImprovement(a) }))
const RAW = [...KIDS].sort((a, b) => a.forty - b.forty).map(k => k.id)
const OURS = [...KIDS].sort((a, b) => b.gain - a.gain).map(k => k.id)
const STAR = KIDS.find(k => k.id === OURS[0])

export function FlipBoard() {
  const [ours, setOurs] = useState(false)
  const order = ours ? OURS : RAW
  return (
    <section className="section flip">
      <div>
        <h2>Your kid doesn't have to be the fastest</h2>
        <p className="sub">Most leaderboards rank raw speed. Ours ranks how much each athlete improves on their own first time. Switch between them and watch {STAR.name.split(' ')[0]}.</p>
        <div className="switch" role="group" aria-label="Rank by">
          <button aria-pressed={!ours} onClick={() => setOurs(false)}>Raw speed</button>
          <button aria-pressed={ours} onClick={() => setOurs(true)}>Improvement</button>
        </div>
        <p className="flip-say" aria-live="polite">{ours
          ? <><b>{STAR.name.split(' ')[0]} is first.</b> He improved {STAR.gain}% on his own Week 1, more than anyone else here.</>
          : <><b>{STAR.name.split(' ')[0]} is last.</b> He's {STAR.age}, and he's running against teenagers.</>}</p>
      </div>
      <div>
        <ol className="flip-list" aria-label={ours ? 'Ranked by improvement' : 'Ranked by 40-yard time'}>
          {order.map((id, i) => ({ k: KIDS.find(x => x.id === id), i })).sort((a, b) => a.k.id.localeCompare(b.k.id)).map(({ k, i }) => (
            <li key={k.id} className={k.id === STAR.id ? 'star' : ''} style={{ transform: `translateY(calc(var(--row) * ${i}))` }}>
              <span className="n">{i + 1}</span><span><b>{k.name}</b> age {k.age}</span><span className="v">{ours ? pct(k.gain) : `${k.forty.toFixed(2)}s`}</span>
            </li>
          ))}
        </ol>
        <p className="small">Sample athletes. Real results start in Week 1.</p>
      </div>
    </section>
  )
}

/* ---------- which test matters for their sport ---------- */
const SPORTS = [
  ['Football', 'dash', 'Getting off the line is all acceleration. We time the first 20 yards inside the 40, so you see the start on its own.'],
  ['Flag Football', 'shuttle', 'Pulling a flag means braking hard and going the other way. The 5-10-5 times exactly that.'],
  ['Soccer', 'forty', 'Chasing a ball into space takes speed that builds and holds. The 40 shows both.'],
  ['Basketball', 'jump', 'Rebounds and layups start with a push off the floor. The broad jump measures that push.'],
  ['Baseball', 'dash', 'On a 60-foot diamond, home to first is exactly 20 yards. We time that distance every testing day.'],
  ['Softball', 'dash', 'On a 60-foot diamond, home to first is exactly 20 yards. We time that distance every testing day.'],
  ['Lacrosse', 'shuttle', 'A dodge is a hard stop and a new direction. The 5-10-5 times exactly that.'],
  ['Track', 'forty', 'The 40 shows how well they build speed out of the start.'],
  ['Other', 'forty', 'No sport yet is fine. Everyone starts from their own first time, whatever they play.'],
]
export function SportFit({ demo, openAthlete }) {
  const [i, setI] = useState(0)
  const [sport, test, why] = SPORTS[i]
  const pick = n => { setI(n); try { sessionStorage.setItem('sws_sport', SPORTS[n][0]) } catch { /* ignore */ } }
  return (
    <section className="section fit">
      <div>
        <h2>What do they play?</h2>
        <p className="sub">Pick a sport to see which test to watch.</p>
        <div className="chips" role="group" aria-label="Sport">
          {SPORTS.map(([s], n) => <button key={s} aria-pressed={n === i} onClick={() => pick(n)}>{s === 'Other' ? 'Something else' : s}</button>)}
        </div>
        <div className="fit-why" aria-live="polite"><h3>Watch the {TESTS.find(t => t.id === test).name.toLowerCase()}</h3><p>{why}</p></div>
      </div>
      <div>
        <Passport athlete={demo} testId={test} key={sport} />
        <button className="btn btn-ghost btn-block" onClick={() => openAthlete(demo)}>Open this sample Speed Card</button>
      </div>
    </section>
  )
}

/* ---------- one Sunday, minute by minute ---------- */
const BLOCKS = [
  { kid: 'Jogging, skipping and moving every joint before anything gets fast.', you: 'Bring water, plus sneakers or turf cleats. You are welcome to stay the whole hour.' },
  { kid: 'Pogos, skips and bounds. Short, springy and off the ground.', you: 'Look for quick, quiet landings. Most of these can be done at home.' },
  { kid: 'Posture, arms and knee drive, one piece at a time.', you: 'Listen for the coaching cue. It is the one to repeat at home this week.' },
  { kid: null, you: 'On testing days we may ask you to help with timing.' },
  { kid: 'A few all-out flying sprints with full rest between them.', you: 'The long rests are on purpose. Speed is trained fresh, never tired.' },
  { kid: 'Everybody races, then everybody cools down.', you: 'Be here for pickup. Most weeks they go home with a 10-minute challenge.' },
]
const EDGES = SESSION.reduce((a, s) => [...a, a[a.length - 1] + s.min], [0])
const HOUR = EDGES[EDGES.length - 1]

export function SundayWalk() {
  const [m, setM] = useState(0)
  const [week, setWeek] = useState(WEEKS[2])
  const [playing, setPlaying] = useState(false)
  const raf = useRef(0)
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const tick = now => {
      const d = (now - last) / 1000; last = now
      setM(v => { const n = v + d * 4; if (n >= HOUR) { setPlaying(false); return HOUR } return n })
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing])
  const b = Math.min(SESSION.length - 1, EDGES.findIndex((e, i) => m >= e && m < (EDGES[i + 1] ?? 999)))
  const f = m / HOUR
  const jump = b === 1 ? Math.abs(Math.sin(m * 4)) * 16 : 0
  const main = b === 3
  return (
    <section className="section walk">
      <h2>One Sunday, start to finish</h2>
      <p className="sub">Drag the runner through the hour to see what they're doing and what you're doing.</p>
      <div className="walk-lane">
        <svg style={{ left: `${f * 100}%`, transform: `translateX(${-14 - f * 72}%)` }} viewBox="0 0 90 90" aria-hidden="true"><Figure x={42} y={45 - jump} w={8} p={gait(1 + m * 2.4)} color="#fff" /></svg>
        <input type="range" min="0" max={HOUR} step="0.25" value={m} aria-label="Minute of the session" aria-valuetext={`Minute ${Math.floor(m)}, ${SESSION[b].name}`} onChange={e => { setPlaying(false); setM(Number(e.target.value)) }} />
      </div>
      <div className="walk-blocks" aria-hidden="true">{SESSION.map((s, i) => <button key={s.name} tabIndex={-1} className={i === b ? 'on' : ''} style={{ flex: s.min }} onClick={() => { setPlaying(false); setM(EDGES[i] + 0.25) }}>{s.min}′</button>)}</div>
      <div className="walk-head"><h3>{SESSION[b].name}</h3><span className="mono">Minute {Math.floor(m)}</span></div>
      <div className="walk-two">
        <div><h4>Your athlete</h4><p>{main ? <><b>Week {week.n}, {week.title}.</b> {week.blurb}</> : BLOCKS[b].kid}</p></div>
        <div><h4>You</h4><p>{BLOCKS[b].you}</p></div>
      </div>
      <div className="walk-foot">
        <button className="btn btn-ghost" onClick={() => { if (!playing && m >= HOUR) setM(0); setPlaying(!playing) }}>{playing ? 'Pause' : 'Play the hour'}</button>
        <label>Choose a week <select value={week.n} onChange={e => { setWeek(WEEKS.find(w => w.n === Number(e.target.value))); setPlaying(false); setM(EDGES[3] + 0.25) }}>{WEEKS.map(w => <option key={w.n} value={w.n}>Week {w.n}: {w.title}</option>)}</select></label>
      </div>
      <p className="small">This is a typical Sunday. Weeks 1, 5 and 10 are testing days, built around the timed tests.</p>
    </section>
  )
}
