import React, { useEffect, useState } from 'react'
import { STATIONS, lapDone } from '../lib/lap.js'

// Stadium-shaped track. Points run along the centre line, starting at the finish line.
const L = 180, R = 74, CX = 180, CY = 108
const LEN = 2 * L + 2 * Math.PI * R
function at(f) {
  let d = ((f % 1) + 1) % 1 * LEN
  const half = Math.PI * R
  if (d < L / 2) return [CX + d, CY + R]
  d -= L / 2
  if (d < half) { const a = Math.PI / 2 - d / R; return [CX + L / 2 + R * Math.cos(a), CY + R * Math.sin(a)] }
  d -= half
  if (d < L) return [CX + L / 2 - d, CY - R]
  d -= L
  if (d < half) { const a = -Math.PI / 2 - d / R; return [CX - L / 2 + R * Math.cos(a), CY + R * Math.sin(a)] }
  return [CX - L / 2 + (d - half), CY + R]
}
const PATH = `M${CX} ${CY + R}H${CX + L / 2}A${R} ${R} 0 0 0 ${CX + L / 2} ${CY - R}H${CX - L / 2}A${R} ${R} 0 0 0 ${CX - L / 2} ${CY + R}Z`

export default function Lap({ go, stamp, goRace }) {
  const [done, setDone] = useState(lapDone)
  useEffect(() => { setDone(lapDone()) }, [stamp])
  const next = STATIONS.find(s => !done.includes(s.id))
  const [picked, setPicked] = useState(null)
  const sel = STATIONS.find(s => s.id === picked) || next || STATIONS[0]
  const open = s => {
    if (s.go) return goRace()
    if (s.tool) { try { sessionStorage.setItem('sws_tool', s.tool) } catch { /* ignore */ } go('tools'); return }
    go(s.hash)
  }
  const n = done.length, all = n === STATIONS.length
  return (
    <section className="section lap">
      <h2>One warm-up lap</h2>
      <p className="sub">Six stations to finish before Week 1. Do them in any order. Your phone keeps track.</p>
      <div className="lap-grid">
        <div className="lap-track">
          <svg viewBox="0 0 360 216" role="group" aria-label={`Warm-up lap, ${n} of ${STATIONS.length} stations done`}>
            <path d={PATH} fill="#2f6b34" stroke="#9c3226" strokeWidth="44" />
            <path d={PATH} fill="none" stroke="#f4e9e2" strokeOpacity=".35" strokeWidth="1.2" />
            <path className="lap-fill" d={PATH} fill="none" stroke="#ffd34d" strokeWidth="7" pathLength="100" strokeDasharray={`${(n / STATIONS.length) * 100} 100`} />
            <path d={`M${CX} ${CY + R - 22}v44`} stroke="#fff" strokeWidth="4" />
            <text x={CX} y={CY + 8} textAnchor="middle" className="lap-count">{all ? 'Lap done' : `${n} of ${STATIONS.length}`}</text>
            {STATIONS.map((s, i) => {
              const [x, y] = at((i + 0.5) / STATIONS.length)
              const ok = done.includes(s.id)
              return (
                <g key={s.id} className={`station ${ok ? 'ok' : ''} ${sel.id === s.id ? 'sel' : ''}`} role="button" tabIndex={0} aria-pressed={sel.id === s.id} aria-label={`${s.name}${ok ? ', done' : ''}`}
                  onClick={() => setPicked(s.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(s.id) } }}>
                  <circle cx={x} cy={y} r="24" fill="transparent" /><circle className="dot" cx={x} cy={y} r="16" />
                  {ok ? <path d={`M${x - 6} ${y}l4.5 5 8-10`} fill="none" stroke="#07142b" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /> : <text x={x} y={y + 6} textAnchor="middle">{i + 1}</text>}
                </g>
              )
            })}
          </svg>
        </div>
        <div className="lap-info" aria-live="polite">
          <h3>{all && !picked ? 'You are ready for Week 1' : sel.name}</h3>
          <p>{all && !picked ? 'Every station is done. Keep your ghost honest until the first Sunday.' : sel.what}</p>
          <button className="btn btn-ghost" onClick={() => open(sel)}>{done.includes(sel.id) ? 'Do it again' : 'Start this station'}</button>
        </div>
      </div>
    </section>
  )
}
