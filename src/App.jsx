import React, { useMemo, useEffect, useState, useCallback } from 'react'
import { LIVE, PROGRAM } from './config.js'
import { getAthletes, rsvpCount, getUpdates } from './lib/store.js'
import { getMe, claimCard } from './lib/me.js'
import Home from './components/Home.jsx'
import { FamilyHome, SundayStrip, claimFamily, currentUpdate, getFamilyToken } from './components/ParentLine.jsx'
import Tools from './components/Tools.jsx'
import Board from './components/Board.jsx'
import Plan from './components/Plan.jsx'
import School from './components/School.jsx'
import Join from './components/Join.jsx'
import Coach from './components/Coach.jsx'
const SpeedCard = React.lazy(() => import('./components/SpeedCard.jsx'))

const TABS = [
  { id: 'home', label: 'Home', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { id: 'board', label: 'Speed Board', icon: 'M5 20V10M12 20V4M19 20v-7' },
  { id: 'tools', label: 'Tools', icon: 'M12 8v5l3 2M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9 2h6' },
  { id: 'learn', label: 'Learn', icon: 'M2 8l10-5 10 5-10 5zM6 10.5V16c3 2 9 2 12 0v-5.5' },
  { id: 'join', label: 'Join', icon: 'M12 5v14M5 12h14' },
]

const readHash = () => { const h = window.location.hash.replace('#', '') || 'home'; return ['home','parents','athletes','board','tools','lab','learn','plan','join','coach'].includes(h) ? h : 'home' }
const readToken = () => { const m = window.location.hash.match(/^#me\/([a-z0-9]{12,40})$/i); return m ? m[1] : null }

export default function App() {
  const [tab, setTab] = useState(readHash)
  const [listed, setAthletes] = useState([])
  const [open, setOpen] = useState(null)
  const [me, setMe] = useState(getMe)
  const [linkMsg, setLinkMsg] = useState(null)
  const [family, setFamily] = useState(getFamilyToken)
  const [kidView, setKidView] = useState(false)
  const [updates, setUpdates] = useState([])
  const loadUpdates = useCallback(() => { getUpdates().then(u => setUpdates(u || [])).catch(() => setUpdates([])) }, [])
  useEffect(() => {
    loadUpdates()
    const back = () => { if (!document.hidden) loadUpdates() } // reopening the tab on Sunday morning shows the latest
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [loadUpdates])
  // Sign-up counts for the header button and Home. Refreshed on every tab change so a new sign-up shows up.
  const [count, setCount] = useState(null)
  useEffect(() => { rsvpCount().then(setCount).catch(() => setCount(null)) }, [tab])
  const full = count ? count.confirmed >= PROGRAM.cap : false

  // On a linked phone the athlete's name comes from their private link, whatever the public list shows.
  const athletes = useMemo(() => me?.name ? listed.map(a => a.id === me.id ? { ...a, name: me.name } : a) : listed, [listed, me])
  const refresh = useCallback(() => { getAthletes().then(setAthletes).catch(() => setAthletes([])) }, [])
  useEffect(() => { refresh() }, [refresh])
  // A family's private link (#me/<token>) ties this phone to their athlete's Speed Card.
  useEffect(() => {
    const check = () => {
      const fam = window.location.hash.match(/^#family\/([a-z0-9]{12,40})$/i)?.[1]
      if (fam) {
        window.history.replaceState(null, '', '#home')
        claimFamily(fam).then(() => { setFamily(fam); setKidView(false); setTab('home') })
          .catch(() => setLinkMsg({ ok: false, text: 'That family link did not work. Ask Coach Gabe for a new one.' }))
        return
      }
      const token = readToken()
      if (!token) return
      window.history.replaceState(null, '', '#home')
      claimCard(token)
        .then(m => { setMe(m); setLinkMsg({ ok: true, text: `Linked to ${m.name}: quizzes and practice bests on this phone now show on their Speed Card.` }) })
        .catch(e => setLinkMsg({ ok: false, text: e.message }))
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [])
  useEffect(() => {
    const onHash = () => { setTab(readHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = id => { window.location.hash = id }
  // Speed Card opens as its own history entry so the phone's Back button/swipe closes it
  const openAthlete = a => { window.history.pushState({ card: true }, ''); setOpen(a) }
  const closeCard = useCallback(() => { if (window.history.state?.card) window.history.back(); else setOpen(null) }, [])
  useEffect(() => {
    const onPop = () => setOpen(null)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const atHome = family && tab === 'home' && !kidView
  const note = currentUpdate(updates)
  const current = tab === 'lab' ? 'tools' : ['parents', 'athletes'].includes(tab) ? 'home' : tab
  return (
    <div className="app">
      {!LIVE && (
        <div className="demo-banner" role="note">Preview mode: sample athletes shown. Real Speed Cards go live on Week 1.</div>
      )}
      <header className="topbar">
        <button className="brand" onClick={() => go('home')} aria-label="Speed Work Sundays home">
          <img src="/sws.svg" width="78" height="34" alt="" />
          <span>Speed Work<br /><em>Sundays</em></span>
        </button>
        <nav className="desktop-nav" aria-label="Main">
          {[...TABS.slice(0,4), {id:'plan', label:'10-Week Plan'}].map(t =>
            <a key={t.id} href={`#${t.id}`} aria-current={current === t.id ? 'page' : undefined}>{t.label}</a>
          )}
        </nav>
        {me
          ? <button className="top-cta" onClick={() => { const a = athletes.find(x => x.id === me.id); if (a) openAthlete(a) }}>My Card</button>
          : family ? (!atHome && <button className="top-cta" onClick={() => { setKidView(false); go('home') }}>My family</button>)
          : tab !== 'join' && <a className="top-cta top-cta-red" href="#join">{/* one inline wrapper: as direct flex children the words would lose the space between them */}<span>{full ? 'Waitlist' : <>Reserve<span className="wide"> a spot</span></>}</span></a>}
      </header>

      {linkMsg && (
        <div className={`link-banner ${linkMsg.ok ? '' : 'bad'}`} role="status">
          <span>{linkMsg.ok ? '✅ ' : '⚠️ '}{linkMsg.text}</span>
          <div>
            {linkMsg.ok && <button onClick={() => { const a = athletes.find(x => x.id === me?.id); if (a) openAthlete(a); setLinkMsg(null) }}>Open my Speed Card</button>}
            <button onClick={() => setLinkMsg(null)} aria-label="Dismiss">×</button>
          </div>
        </div>
      )}
      {current === 'home' && !atHome && <SundayStrip u={note} />}
      <main className="main">
        {atHome && <FamilyHome token={family} updates={updates} athletes={athletes} openAthlete={openAthlete} onAthleteView={() => { setKidView(true); window.scrollTo(0, 0) }} />}
        {current === 'home' && !atHome && <Home go={go} side={tab} athletes={athletes} openAthlete={openAthlete} me={me} count={count} />}
        {tab === 'board' && <Board athletes={athletes} openAthlete={openAthlete} />}
        {(tab === 'lab' || tab === 'tools') && <Tools />}
        {(tab === 'learn' || tab === 'plan') && <Learn view={tab === 'plan' ? 'plan' : 'school'} go={go} />}
        {tab === 'join' && <Join />}
        {tab === 'coach' && <Coach onSaved={refresh} updates={updates} onPosted={loadUpdates} />}
        <footer className="footer">
          <p>{PROGRAM.name} · Free youth speed clinic · {PROGRAM.location}</p>
          <p>{PROGRAM.coach}{PROGRAM.contact && <> · <a href={`mailto:${PROGRAM.contact}`}>{PROGRAM.contact}</a></>}</p>
          <a href="#coach" className="coach-link">Coach login</a>
        </footer>
      </main>

      <nav className="tabbar" aria-label="Sections">
        {TABS.map(t => (
          <a key={t.id} href={`#${t.id}`} className={current === t.id || (t.id === 'learn' && tab === 'plan') ? 'active' : ''} aria-current={current === t.id || (t.id === 'learn' && tab === 'plan') ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.icon} /></svg>
            <span>{t.label}</span>
          </a>
        ))}
      </nav>

      {open && <React.Suspense fallback={<div className="loading-card" role="status">Opening Speed Card…</div>}><SpeedCard athlete={open} athletes={athletes} onClose={closeCard} /></React.Suspense>}
    </div>
  )
}

function Learn({ view, go }) {
  return (
    <>
      <div className="section" style={{ marginTop: 20, marginBottom: 0 }}>
        <div className="toggle" role="group" aria-label="Learn section" style={{ marginBottom: 0 }}>
          <button aria-pressed={view === 'school'} onClick={() => go('learn')}>🧠 Speed School</button>
          <button aria-pressed={view === 'plan'} onClick={() => go('plan')}>📋 10-Week Plan</button>
        </div>
      </div>
      {view === 'school' ? <School /> : <Plan />}
    </>
  )
}
