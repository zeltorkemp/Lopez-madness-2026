import React, { useCallback, useEffect, useRef, useState } from 'react'
import { pose, gait } from './Runner.jsx'
import { usePlayers, Players } from '../lib/players.jsx'
import { loadRuns, saveRun } from '../lib/lap.js'

// A 40-yard dash run with two thumbs. The first run is recorded and becomes the
// ghost for the next one, which is the whole idea of the clinic in 20 seconds.
const YARDS = 40
const DRAG = 1.6, PUSH = 3, TOP = 13
const MARKS_MS = 1100
const STANCE = { lean: 0.95, legs: [[1.05, 1.5], [-0.15, 0.75]], arms: [[0.1, 0.2], [-0.9, 0.5]] }
const CHEER = { lean: -0.06, legs: [[0.35, 0.2], [-0.3, 0.1]], arms: [[2.7, 0.25], [-2.7, -0.25]] }
const STEP = 0.05 // seconds between saved ghost positions

const ghostAt = (trace, t) => {
  if (!trace?.length) return 0
  const i = t / STEP, a = Math.floor(i)
  if (a >= trace.length - 1) return trace[trace.length - 1]
  return trace[a] + (trace[a + 1] - trace[a]) * (i - a)
}

function drawRunner(c, x, ground, s, p, ghost) {
  const flat = pose(0, 0, p)
  const low = Math.max(...flat.legs.map(l => Math.max(l.ankle.y, l.toe.y)))
  const P = pose(0, -low, p)
  c.save()
  c.translate(x, ground); c.scale(s, s)
  c.lineCap = 'round'; c.lineJoin = 'round'
  if (ghost) c.globalAlpha = 0.5
  const seg = (a, b, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke() }
  const skin = ghost ? '#a9d2ff' : '#f7f3ea', far = ghost ? '#7fb2ea' : '#b9b7bd', top = ghost ? '#a9d2ff' : '#ff493e', shorts = ghost ? '#7fb2ea' : '#0b1220'
  const leg = (l, col) => { seg(P.hip, l.knee, 9, col); seg(l.knee, l.ankle, 6.5, col); seg(l.ankle, l.toe, 5.5, ghost ? col : '#ffd34d'); seg(P.hip, { x: P.hip.x + (l.knee.x - P.hip.x) * 0.55, y: P.hip.y + (l.knee.y - P.hip.y) * 0.55 }, 11.5, shorts) }
  const arm = (a, col) => { seg(P.sh, a.elbow, 6, col); seg(a.elbow, a.hand, 5, col) }
  arm(P.arms[1], far); leg(P.legs[1], far)
  seg(P.hip, P.sh, 14, top)
  leg(P.legs[0], skin); arm(P.arms[0], skin)
  c.fillStyle = skin; c.beginPath(); c.arc(P.head.x + 1, P.head.y - 2, 8, 0, 7); c.fill()
  c.restore()
}

export default function SprintGame({ onRun }) {
  const [players, setPlayers] = usePlayers()
  const player = players.cur
  const [phase, setPhase] = useState('idle') // idle | marks | set | run | false | lock | done
  const [clock, setClock] = useState(0)
  const [result, setResult] = useState(null)
  const [saved, setSaved] = useState(() => loadRuns(player))
  const [hit, setHit] = useState(null)
  const canvas = useRef(null)
  const g = useRef({ pos: 0, v: 0, t: 0, side: null, trace: [], ghost: null, stage: 'idle', phase: 0 })
  const timers = useRef([]), raf = useRef(0)

  const draw = useCallback(() => {
    const el = canvas.current
    if (!el) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const W = el.clientWidth, H = el.clientHeight
    if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr) }
    const c = el.getContext('2d')
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    const s = g.current
    const ppy = Math.max(24, W / 24)
    const cam = s.pos * ppy - W * 0.26
    const X = yd => yd * ppy - cam
    const grass = H * 0.5, track = H * 0.6

    const sky = c.createLinearGradient(0, 0, 0, grass)
    sky.addColorStop(0, '#061a45'); sky.addColorStop(1, '#123a7c')
    c.fillStyle = sky; c.fillRect(0, 0, W, grass)
    // floodlights and trees move slower than the track
    const gap = 330, off = ((-cam * 0.25) % gap + gap) % gap
    for (let x = off - gap; x < W + gap; x += gap) {
      c.fillStyle = '#2c4a7d'; c.fillRect(x - 2, H * 0.16, 4, grass)
      const glow = c.createRadialGradient(x, H * 0.14, 2, x, H * 0.14, 62)
      glow.addColorStop(0, '#dcebff99'); glow.addColorStop(1, '#dcebff00')
      c.fillStyle = glow; c.fillRect(x - 62, H * 0.14 - 62, 124, 124)
      c.fillStyle = '#fff'
      for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(x - 15 + (i % 4) * 10, H * 0.115 + Math.floor(i / 4) * 10, 3.4, 0, 7); c.fill() }
    }
    c.fillStyle = '#071327'
    const tg = 46, to = ((-cam * 0.45) % tg + tg) % tg
    for (let x = to - tg; x < W + tg; x += tg) { c.beginPath(); c.arc(x, grass + 6, 30, Math.PI, 0); c.fill() }
    c.fillStyle = '#2f6b34'; c.fillRect(0, grass, W, track - grass)
    c.fillStyle = '#9c3226'; c.fillRect(0, track, W, H - track)
    c.fillStyle = '#f4e9e2'
    ;[0, 0.36, 0.78].forEach(k => c.fillRect(0, track + (H - track) * k, W, 2.5))

    // painted yard lines lean with the lanes
    const lean = 26
    for (let y = 0; y <= YARDS; y += 5) {
      const x = X(y); if (x < -60 || x > W + 60) continue
      const main = y === 0 || y === YARDS
      c.strokeStyle = main ? '#fff' : y % 10 ? '#f4e9e255' : '#f4e9e2aa'; c.lineWidth = main ? 6 : 2
      c.beginPath(); c.moveTo(x + lean * 0.4, track); c.lineTo(x - lean, H); c.stroke()
      if (y % 10 === 0 && y > 0 && y < YARDS) { c.save(); c.translate(x - 18, H - 9); c.transform(1, 0, -0.3, 1, 0, 0); c.fillStyle = '#f4e9e2'; c.font = '26px Anton, sans-serif'; c.fillText(String(y), 6, 0); c.restore() }
    }
    const fx = X(YARDS)
    if (fx < W + 80) {
      c.fillStyle = '#fff'; c.fillRect(fx + 8, H * 0.24, 5, track - H * 0.24)
      for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#ff493e' : '#fff'; c.fillRect(fx + 13 + (i % 6) * 11, H * 0.24 + Math.floor(i / 6) * 11, 11, 11) }
    }
    const size = H / 190
    if (s.ghost && s.stage !== 'idle') {
      const gp = Math.min(YARDS + 3, ghostAt(s.ghost, s.t))
      drawRunner(c, X(gp), track + (H - track) * 0.3, size * 0.92, s.stage === 'run' || s.stage === 'end' ? gait(1 + gp * 1.75) : STANCE, true)
    }
    if (s.v > 5) {
      c.strokeStyle = '#ffffff55'; c.lineWidth = 2
      for (let i = 0; i < 5; i++) { const y = grass - 30 + i * 17, x = W * 0.18 - ((s.pos * 40 + i * 53) % 90); c.beginPath(); c.moveTo(x, y); c.lineTo(x - s.v * 7, y); c.stroke() }
    }
    const down = s.stage === 'marks' || s.stage === 'set'
    drawRunner(c, X(s.pos), track + (H - track) * 0.72, size, down ? STANCE : s.stage === 'idle' ? { lean: 0.05, legs: [[0.12, 0.05], [-0.12, 0.05]], arms: [[-0.1, 0.3], [0.1, 0.3]] } : s.stage === 'end' && s.won ? CHEER : gait(s.phase), false)
  }, [])

  const stop = () => { cancelAnimationFrame(raf.current); timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => {
    draw(); document.fonts?.ready.then(draw)
    const r = new ResizeObserver(draw); r.observe(canvas.current)
    return () => { stop(); r.disconnect() }
  }, [draw])
  useEffect(() => { setSaved(loadRuns(player)); setResult(null); stop(); setPhase('idle'); g.current = { ...g.current, pos: 0, v: 0, t: 0, stage: 'idle' }; draw() }, [player, draw])

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms))
  const start = () => {
    stop()
    const runs = loadRuns(player)
    g.current = { pos: 0, v: 0, t: 0, side: null, trace: [0], ghost: runs?.trace || null, stage: 'marks', phase: 1 }
    setResult(null); setClock(0); setHit(null); setPhase('marks'); draw()
    later(() => { g.current.stage = 'set'; setPhase('set') }, MARKS_MS)
    later(go, MARKS_MS + 900 + Math.random() * 1300)
  }
  const go = () => {
    const s = g.current
    s.stage = 'run'; setPhase('run'); navigator.vibrate?.(40)
    let last = performance.now()
    const tick = now => {
      let left = Math.min(0.1, (now - last) / 1000); last = now
      while (left > 0 && s.pos < YARDS) {
        const dt = Math.min(0.005, left); left -= dt
        s.t += dt; s.v -= s.v * DRAG * dt; s.pos += s.v * dt; s.phase += s.v * dt * 1.75
        if (s.t >= s.trace.length * STEP) s.trace.push(Math.round(s.pos * 100) / 100)
      }
      setClock(s.t); draw()
      if (s.pos >= YARDS) return finish()
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }
  const finish = () => {
    const s = g.current
    s.stage = 'end'; s.trace.push(YARDS)
    const time = Math.round(s.t * 100) / 100
    const before = loadRuns(player)
    const next = saveRun(player, time, s.trace)
    s.won = !before || time < before.best; draw()
    setClock(time); setSaved(next); setResult({ time, prev: before?.best ?? null }); setPhase('lock'); onRun?.()
    // Thumbs are still flying at the line, so hold the button back for a moment.
    later(() => setPhase('done'), 900)
  }
  const step = side => {
    const s = g.current
    if (s.stage === 'set') { stop(); s.stage = 'idle'; setPhase('false'); draw(); return }
    if (s.stage !== 'run') return
    if (side === s.side) { s.v *= 0.9; return } // same foot twice: a stumble
    s.side = side; s.v += PUSH * (1 - s.v / TOP); setHit(side)
  }
  const stepRef = useRef(step); stepRef.current = step
  useEffect(() => {
    const key = e => {
      if (e.repeat || !['ArrowLeft', 'ArrowRight'].includes(e.key) || !['set', 'run'].includes(g.current.stage)) return
      e.preventDefault(); stepRef.current(e.key === 'ArrowLeft' ? 'L' : 'R')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const busy = ['marks', 'set', 'run', 'lock'].includes(phase)
  const call = { marks: 'On your marks', set: 'Set', false: 'False start' }[phase]
  const diff = result?.prev != null ? Math.round((result.prev - result.time) * 100) / 100 : null
  const line = !result ? null
    : diff == null ? ['Time set.', 'That run is now your ghost. Go again and race it.']
    : diff > 0 ? [`${diff.toFixed(2)}s faster than your best.`, 'You just beat your old self. Your new ghost is quicker, so go get that one.']
    : diff === 0 ? ['Dead heat with your ghost.', 'One more. Somebody has to win.']
    : [`Your ghost won by ${Math.abs(diff).toFixed(2)}s.`, 'Steady left, right, left, right beats wild tapping.']

  return (
    <section className="section game" id="race" tabIndex={-1}>
      <h2>Run the 40 with your thumbs</h2>
      <p className="sub">Tap left, right, left, right. Your first run becomes a ghost, then you race it.</p>
      <div className={`stadium ${phase}`}>
        <canvas ref={canvas} role="img" aria-label="A runner on a 40-yard track under stadium lights" />
        <span className="stadium-clock mono">{clock.toFixed(2)}</span>
        {saved?.best != null && <span className="stadium-best">Best {saved.best.toFixed(2)}</span>}
        <strong className="stadium-call" aria-live="assertive">{call}</strong>
        {line && phase === 'done' && <div className="stadium-result" role="status"><b>{line[0]}</b><span>{line[1]}</span></div>}
      </div>
      {busy
        ? <div className="game-pads">
            {['L', 'R'].map(d => <button key={d} className={hit === d ? 'hit' : ''} disabled={phase === 'lock'} onPointerDown={e => { e.preventDefault(); step(d) }} onKeyDown={e => { if (!e.repeat && ['Enter', ' '].includes(e.key)) { e.preventDefault(); step(d) } }}>{d === 'L' ? 'Left' : 'Right'}</button>)}
          </div>
        : <button className="btn btn-red btn-block game-start" onClick={start}>{phase === 'false' ? 'Line up again' : saved?.best != null ? 'Race your ghost' : 'Get on the line'}</button>}
      <p className="small game-note">Wait for the clock to start before you tap. On a keyboard, use the left and right arrows. This is a thumb time, not your real 40. We time that one on the track.</p>
      <Players st={players} set={setPlayers} />
    </section>
  )
}
