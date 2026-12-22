// The warm-up lap: six things an athlete can do before Week 1. Everything here is
// read from what the games and lessons already save on this phone. Nothing is sent.
const RKEY = 'sws_sprint40_v1'
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d } catch { return d } }

export const loadRuns = player => read(RKEY, {})[player] || null
export function saveRun(player, time, trace) {
  const all = read(RKEY, {}), old = all[player]
  const better = !old || time < old.best
  const next = { runs: (old?.runs || 0) + 1, wins: (old?.wins || 0) + (old && better ? 1 : 0), best: better ? time : old.best, trace: better ? trace : old.trace }
  try { localStorage.setItem(RKEY, JSON.stringify({ ...all, [player]: next })) } catch { /* private mode */ }
  return next
}
export const currentPlayer = () => read('sws_players_v1', { cur: 'Me' }).cur

export const STATIONS = [
  { id: 'run', name: 'Set a time', what: 'Run the thumb 40 once.', go: 'race' },
  { id: 'ghost', name: 'Beat your ghost', what: 'Race your first run and win.', go: 'race' },
  { id: 'react', name: 'Reaction Start', what: 'Five rounds. Tap the moment it turns green.', tool: 'react' },
  { id: 'feet', name: 'Quick Feet', what: 'Ten seconds, as many taps as you can.', tool: 'feet' },
  { id: 'school', name: 'Speed School', what: 'Pass lesson 1. It takes about two minutes.', hash: 'learn' },
  { id: 'sprint', name: 'First real sprint', what: 'Get a parent to stand 10 yards away and time you with their phone.', tool: 'timer' },
]
export function lapDone(player = currentPlayer()) {
  const runs = loadRuns(player)
  const has = k => read(k, []).some(r => (r.p || 'Me') === player)
  const lessons = read('sws_school_v1', {})[player] || {}
  const done = []
  if (runs) done.push('run')
  if (runs?.wins > 0) done.push('ghost')
  if (has('sws_react_v1')) done.push('react')
  if (has('sws_feet_v1')) done.push('feet')
  if (Object.values(lessons).some(Boolean)) done.push('school')
  if (has('sws_practice_v1')) done.push('sprint')
  return done
}
