import React, { useEffect, useMemo, useState } from 'react'
import { PROGRAM } from '../config.js'
import { overallImprovement, pct } from '../lib/stats.js'
import { squadStats, BADGES, AGE_GROUPS, badgesFor, badgeProgress } from '../lib/fun.js'
import { activeDays, streak, dayKey, isMine, markActive } from '../lib/me.js'
import { currentPlayer } from '../lib/lap.js'
import { DEMO_ATHLETES } from '../data/demo.js'
import { Journey, NextSession, Parents } from './Season.jsx'
import SprintGame from './SprintGame.jsx'
import Lap from './Lap.jsx'
import { FlipBoard, SportFit, SundayWalk } from './ForParents.jsx'

const DAY = 86400000
function useDaysToStart() {
  if (!PROGRAM.startDate) return null
  const diff = new Date(`${PROGRAM.startDate}T00:00:00`).getTime() - Date.now()
  return diff > 0 ? Math.ceil(diff / DAY) : 0
}

/* The squad goal is real numbers only: sample athletes never count toward the pizza. */
function SquadGoal({ athletes }) {
  const real = athletes.filter(a => !a.sample)
  const s = useMemo(() => squadStats(real), [athletes])
  const goal = PROGRAM.cap
  const started = real.some(a => !a.empty)
  const pctDone = Math.min(100, (s.seconds / goal) * 100)
  return (
    <div className="squad-goal">
      <div className="squad-goal-head"><b>Squad goal: {goal} seconds faster, together</b><span className="mono">{started ? `${Math.round(pctDone)}%` : 'Week 1'}</span></div>
      <div className="squad-meter" role="img" aria-label={`${s.seconds} of ${goal} seconds`}>
        <i style={{ width: `${pctDone}%` }} />
        <em className="meter-prize" aria-hidden="true">🍕</em>
        {[0.25, 0.5, 0.75].map(m => <span key={m} className={pctDone >= m * 100 ? 'hit' : ''} style={{ left: `${m * 100}%` }} />)}
      </div>
      <p className="pizza">🍕 Hit the goal and the whole squad gets a pizza party after the Week 10 workout.</p>
      <p className="small" style={{ margin: '8px 0 0' }}>{started ? `${s.seconds.toFixed(1)} seconds shaved so far, counting every athlete's 40 and shuttle.` : 'The meter starts moving after Week 5 testing. Every athlete counts.'}</p>
    </div>
  )
}

function Icon({ d }) {
  return <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
}

/* ---------- visitors: one page for parents, one for athletes ---------- */
const SIDE = 'sws_side'
const remembered = () => { try { return localStorage.getItem(SIDE) } catch { return null } }
const toRace = () => {
  const el = document.getElementById('race')
  if (!el) return
  el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  el.focus({ preventScroll: true })
}

function ShowParent() {
  const [note, setNote] = useState('')
  const share = async () => {
    const url = `${PROGRAM.siteUrl}/#parents`
    const text = 'Can I do this? Speed Work Sundays is a free 10-week speed clinic in Raleigh.'
    try {
      if (navigator.share) { await navigator.share({ text, url }); return }
      await navigator.clipboard.writeText(`${text} ${url}`); setNote('Copied. Paste it in a text to your parent.')
    } catch (e) { if (e?.name !== 'AbortError') setNote(`Send them this link: ${url}`) }
  }
  return (
    <section className="section ask">
      <h2>Want in? Ask a parent</h2>
      <p className="sub">A parent or guardian has to sign you up. Send them the page made for them.</p>
      <button className="btn btn-red" onClick={share}>Send it to my parent</button>
      <p className="small" role="status">{note}</p>
    </section>
  )
}

function VisitorHome({ go, athletes, openAthlete, count, side }) {
  const days = useDaysToStart()
  const [stamp, setStamp] = useState(0)
  const [role, setRole] = useState(() => side === 'athletes' ? 'athlete' : side === 'parents' ? 'parent' : remembered() === 'athlete' ? 'athlete' : 'parent')
  useEffect(() => { if (side === 'athletes') setRole('athlete'); if (side === 'parents') setRole('parent') }, [side])
  const pick = r => { setRole(r); try { localStorage.setItem(SIDE, r) } catch { /* ignore */ } }
  const kid = role === 'athlete'
  const spotsLeft = count == null ? null : Math.max(PROGRAM.cap - count.confirmed, 0)
  const full = spotsLeft === 0
  const demo = { ...DEMO_ATHLETES[0], sample: true }
  const join = full ? 'Join the waitlist' : 'Reserve a spot'

  return (
    <>
      <section className={`hero hero-${role}`}>
        <picture><img src="/sprint.webp" width="1536" height="1024" alt="Young sprinter on a track at dusk" fetchpriority="high" /></picture>
        <div className="hero-copy">
          <div className="switch hero-switch" role="group" aria-label="Who is looking?">
            <button aria-pressed={!kid} onClick={() => pick('parent')}>I'm a parent</button>
            <button aria-pressed={kid} onClick={() => pick('athlete')}>I'm an athlete</button>
          </div>
          <h1>{kid ? <>How fast<br />can you get?</> : <>Watch them<br />get faster</>}</h1>
          <p className="pitch">{kid
            ? 'Run a 40 right now. Then come race your real one on Sundays.'
            : `A free Sunday speed clinic in Raleigh for ages ${PROGRAM.ages}, any sport. Timed in Weeks 1, 5 and 10, so you both see what changed.`}</p>
          <div className="actions">
            {kid
              ? <><button className="btn btn-red hero-cta" onClick={toRace}>Run the 40</button><a className="plan-link" href="#join">{join}</a></>
              : <><a className="btn btn-red hero-cta" href="#join">{join}</a><a className="plan-link" href="#plan">See the 10 weeks</a></>}
          </div>
          <div className="availability" role="status">
            {count && <div className="capacity-meter" aria-hidden="true">{Array.from({ length: PROGRAM.cap }, (_, i) => <i key={i} className={i < count.confirmed ? 'taken' : ''} />)}</div>}
            {full ? 'Clinic full. Waitlist open.' : spotsLeft == null ? `${PROGRAM.cap} athletes per group` : `${spotsLeft} of ${PROGRAM.cap} spots left`}
          </div>
        </div>
      </section>
      <section className="details" aria-label="Clinic details">
        <div><Icon d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4" /><span>{days > 0 ? `Starts in ${days} days` : 'Season'}<b>{PROGRAM.startDate ? new Date(PROGRAM.startDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : PROGRAM.startLabel.replace(/^Starting /, '')}</b></span></div>
        <div><Icon d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2" /><span>Sundays<b>{PROGRAM.sessionLength}</b></span></div>
        <div><Icon d="M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 7M18 15q4 1 4 6" /><span>Free<b>Ages {PROGRAM.ages}</b></span></div>
        <a href={PROGRAM.locationMapUrl} target="_blank" rel="noreferrer"><Icon d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0" /><span>Raleigh, NC<b>{PROGRAM.location}</b></span></a>
      </section>

      {kid ? (
        <>
          <SprintGame onRun={() => setStamp(n => n + 1)} />
          <Lap go={go} stamp={stamp} goRace={toRace} />
          <Journey />
          <section className="section">
            <h2>The squad</h2>
            <p className="sub">Every second anyone shaves goes into one team total.</p>
            <SquadGoal athletes={athletes} />
            <h3 className="badge-title">Badges to chase</h3>
            <div className="badge-strip">
              {BADGES.map(b => <div key={b.id} className="badge-pill"><span aria-hidden="true">{b.icon}</span><b>{b.label}</b><small>{b.desc}</small></div>)}
            </div>
          </section>
          <ShowParent />
        </>
      ) : (
        <>
          <FlipBoard />
          <SundayWalk />
          <SportFit demo={demo} openAthlete={openAthlete} />
          <Parents />
          <section className="section closing">
            <h2>{full ? 'Next in line' : 'Get them a number'}</h2>
            <p className="sub">Three short steps, about two minutes. You can add a brother or sister without starting over.</p>
            <a className="btn btn-red btn-block" href="#join">{join}</a>
            <button className="linkish" onClick={() => { pick('athlete'); window.scrollTo(0, 0) }}>Hand the phone to your athlete</button>
          </section>
        </>
      )}
    </>
  )
}

/* ---------- athletes: their own home ---------- */
const CHALLENGES = [
  { id: 'react', icon: '🚦', title: 'Reaction Start', desc: 'Play one 5-round set and try to beat your best.', tool: 'react' },
  { id: 'feet', icon: '👟', title: 'Quick Feet', desc: 'Two 10-second rounds. Beat your tap count.', tool: 'feet' },
  { id: 'timer', icon: '⏱️', title: '3 practice sprints', desc: '10 yards each, full rest in between. Get someone to stand at the finish.', tool: 'timer' },
  { id: 'session', icon: '🔁', title: 'Sprint Session', desc: '4 reps of 10-yard starts with 60 seconds rest. Hands-free.', tool: 'session' },
]

function AthleteHome({ me, mine, athletes, go, openAthlete }) {
  const [stamp, setStamp] = useState(0)
  const ran = () => { if (isMine(currentPlayer())) markActive(); setStamp(n => n + 1) }
  const days = useDaysToStart()
  const first = mine.name.split(' ')[0]
  const earned = badgesFor(mine, athletes)
  const next = badgeProgress(mine, athletes).slice(0, 3)
  const runDays = activeDays()
  const doneToday = runDays.includes(dayKey())
  const st = streak(runDays)

  // Speed School comes first until it's passed, then the tools rotate by day.
  const dayNum = Math.floor(Date.now() / DAY)
  const challenge = (mine.lessons || 0) < 3
    ? { id: 'school', icon: '🧠', title: `Speed School lesson ${(mine.lessons || 0) + 1}`, desc: 'About 2 minutes, then a 3-question quiz. Counts toward Speed Scholar.', learn: true }
    : CHALLENGES[dayNum % CHALLENGES.length]
  const startChallenge = () => {
    if (challenge.learn) { go('learn'); return }
    try { sessionStorage.setItem('sws_tool', challenge.tool) } catch { /* ignore */ }
    go('tools')
  }

  const group = AGE_GROUPS.slice(1).find(g => g.test(mine))
  const peers = athletes.filter(a => !a.sample && !a.empty && group?.test(a)).sort((a, b) => overallImprovement(b) - overallImprovement(a))
  const rank = mine.empty ? null : peers.findIndex(a => a.id === mine.id) + 1

  const status = mine.empty
    ? (days != null ? `${days} days to Week 1. Get a head start below.` : `Week 1 is in ${PROGRAM.startLabel.replace(/^Starting /, '')}. Get a head start below.`)
    : `${pct(overallImprovement(mine))} overall since Week 1.`

  return (
    <>
      <section className="section me-hero">
        <p className="eyebrow">Speed Work Sundays</p>
        <h1 className="me-hi">Hey {first}!</h1>
        <p className="me-status">{status}</p>
        <NextSession athlete={mine} />
        <div className="tool-stats" style={{ marginTop: 14 }}>
          <div><span>Streak</span><b className="gold">{st ? `🔥 ${st}` : '0'}</b></div>
          <div><span>Badges</span><b className="good">{earned.length}/{BADGES.length}</b></div>
          <div><span>{rank ? `Ages ${group.label}` : 'Lessons'}</span><b>{rank ? `#${rank} of ${peers.length}` : `${mine.lessons || 0}/3`}</b></div>
        </div>
        <button className="btn btn-ghost btn-block" style={{ marginTop: 12 }} onClick={() => openAthlete(mine)}>Open my Speed Card</button>
      </section>

      <section className="section">
        <h2>Today's challenge</h2>
        <div className={`challenge ${doneToday ? 'done' : ''}`}>
          <span className="challenge-icon" aria-hidden="true">{challenge.icon}</span>
          <div>
            <b>{challenge.title}</b>
            <p>{challenge.desc}</p>
          </div>
        </div>
        <button className="btn btn-red btn-block" onClick={startChallenge}>{doneToday ? 'Done today ✓ · go again' : "Let's go"}</button>
        <p className="small" style={{ marginTop: 8 }}>{st >= 2 ? `${st} days in a row. Keep it going tomorrow.` : 'Do something every day to build a streak.'}</p>
      </section>

      <SprintGame onRun={ran} />
      {mine.empty && <Lap go={go} stamp={stamp} goRace={toRace} />}

      {next.length > 0 && (
        <section className="section">
          <h2>Closest badges</h2>
          <div className="next-badges">
            {next.map(b => (
              <div key={b.id} className="next-badge">
                <span aria-hidden="true">{b.icon}</span>
                <div>
                  <b>{b.label}</b>
                  <small>{b.desc}</small>
                  <div className="scholar-bar"><i style={{ width: `${Math.round(b.pct * 100)}%` }} /></div>
                  <small className="hint">{b.hint}</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <h2>The Squad</h2>
        <SquadGoal athletes={athletes} />
      </section>

      <section className="section">
        <div className="btn-row" style={{ marginTop: 0 }}>
          <button className="btn btn-ghost" onClick={() => go('board')}>Speed Board</button>
          <button className="btn btn-ghost" onClick={() => go('plan')}>10-Week Plan</button>
        </div>
      </section>
    </>
  )
}

export default function Home({ go, athletes, openAthlete, me, count, side }) {
  const mine = me && athletes.find(a => a.id === me.id)
  return mine
    ? <AthleteHome me={me} mine={mine} athletes={athletes} go={go} openAthlete={openAthlete} />
    : <VisitorHome go={go} athletes={athletes} openAthlete={openAthlete} count={count} side={side} />
}
