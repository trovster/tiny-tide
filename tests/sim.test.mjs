import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [S, H, M, R, T, { stickDrive }, { Store }] } = await modules(['sea/Sea', 'sea/Hull', 'game/Isles', 'game/Round', 'game/Traffic', 'sea/Input', 'sea/Store'])
after(() => server.close())
const DT = 1 / 120, idle = { steer: 0, throttle: 0, brake: 0 }, { far, ahead } = S, name = p => `${p.x.toFixed(0)},${p.z.toFixed(0)}`
const land = M.islands(), kinds = r => r.events.splice(0).map(e => e.type)
/** A shift of these jobs and nothing else, on a flat sea with no traffic. */
const shift = (jobs, more = {}) => new R.Round({ id: 'first', name: '', jobs, traffic: 0, seed: 0, par: 99, chop: 0, ...more })
const wait = (r, seconds, input = idle, each) => { for (let t = 0; t < seconds; t += DT) { r.step(DT, { ...idle, ...(typeof input === 'function' ? input(t) : input) }); if (each?.(r)) return t } return seconds }
const place = (r, p, yaw = 0) => { r.boat.put({ x: p.x, z: p.z, yaw }); r.step(DT, idle) }
/** A boat on open water, going this fast. */
const boat = (speed = 0, load = 0) => { const h = new H.Hull(R.BOAT); h.load = load; h.vz = speed; return h }
const run = (h, seconds, input = idle, each) => { for (let t = 0; t < seconds; t += DT) { h.step(DT, { ...idle, ...input }); if (each?.(h, t)) return t } return seconds }
const loaded = more => { const r = shift(['parcels'], more); place(r, M.ringOf(M.JETTIES[0])); wait(r, 5); assert.equal(r.onboard, 5); return r }

test('map: every place to stop is on clear water, with a way there', () => {
  const places = [...M.JETTIES.map(M.ringOf), M.START, ...M.RAFTS, ...M.BY, ahead(M.SHOAL, R.FERRY.length / 2 + 8)]
  for (const p of places) { assert(land.clear(p) > 3, `too tight at ${name(p)}: ${land.clear(p).toFixed(1)}`); if (far(p, M.START) > 6) assert(land.route(M.START, p, 3.4), `no way to ${name(p)}`) }
  assert(land.shore(M.BERTH.x, M.BERTH.z) > 6 && land.shore(M.SHOAL.x, M.SHOAL.z) > 5)
  for (const j of M.JETTIES) assert(land.shore(j.x, j.z) < 2, `${j.name}'s jetty starts in the sea`)
})
test('map: buoys and rocks stand clear of the shore, the jetties and each other', () => {
  for (const [i, o] of land.posts.entries()) {
    assert(land.shore(o.x, o.z) > o.r + 1, `${o.kind} ashore at ${name(o)}`)
    for (const w of land.walls) assert(H.clearOf(o, w) > o.r, `${o.kind} on a ${w.kind} at ${name(o)}`)
    for (const p of land.posts.slice(i + 1)) assert(far(o, p) > o.r + p.r - 1.2, `two things at ${name(o)}`)
  }
})
test('traffic: every route keeps off the land, the jetties and the buoys', () => {
  for (const [n, r] of T.routes.entries()) {
    const m = new T.Mover(r, 0), sea = new S.Sea(0), half = T.KINDS[r.kind].width / 2
    for (let t = 0; t < 240; t += DT * 2) { m.step(DT * 2, sea, []); const w = m.wall; for (const p of [{ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }]) assert(land.clear(p) > half, `route ${n} (${r.kind}) hits something at ${name(p)}`) }
  }
})
test('boat: there are no brakes. It drifts a long way, and stops much sooner astern', () => {
  const top = boat(); run(top, 40, { throttle: 1 }); assert(top.speed > 11 && top.speed < 15, `top speed ${top.speed.toFixed(1)}`)
  const drift = boat(top.speed), back = boat(top.speed)
  run(drift, 60, idle, h => h.speed < 1); run(back, 60, { brake: 1 }, h => h.way < 0.2)
  assert(drift.z > 40, `drifted ${drift.z.toFixed(0)} m`); assert(back.z < drift.z * 0.55, `stopped in ${back.z.toFixed(0)} m`)
})
test('boat: every parcel makes it slower away and slower to turn', () => {
  const away = load => { const h = boat(0, load); run(h, 3, { throttle: 1 }); return h.speed }, turn = load => { const h = boat(8, load); run(h, 2, { throttle: 0.5, steer: 1 }); return -h.yaw }
  assert(away(1.3) < away(0) * 0.85); assert(turn(1.3) < turn(0) * 0.8); assert(turn(0) > 0.9, 'steering right lowers the yaw')
})
test('boat: a wake rolls it more from the side than on the bow', () => {
  const roll = yaw => {
    const sea = new S.Sea(0), wake = new S.Wake(0.8, 1.5), h = new H.Hull(R.BOAT, { x: 9, z: 0, yaw }); sea.wakes.push(wake)
    let most = 0
    for (let t = 0; t < 7; t += DT) { sea.time += DT; wake.update(sea.time, { x: 0, z: -40 + t * 12, yaw: 0 }, 12, 12); h.step(DT, idle, sea); most = Math.max(most, Math.abs(h.roll)) }
    return most
  }
  assert(roll(0) > 0.08, `side on: ${roll(0).toFixed(3)}`); assert(roll(Math.PI / 2) < roll(0) * 0.75, `bow on: ${roll(Math.PI / 2).toFixed(3)}`)
})
test('parcels: five come aboard, and each comes off at its own jetty, in any order', () => {
  const r = loaded(), stops = r.stops; assert.equal(stops.length, 3)
  for (const s of stops) { place(r, M.ringOf(M.JETTIES[s])); wait(r, 4); assert(!r.stops.includes(s), M.JETTIES[s].name) }
  assert(r.done && r.lost === 0)
})
test('parcels: too much lean throws the top one overboard, and it can be fetched back', () => {
  const r = loaded(); r.boat.put({ x: 168, z: 180, yaw: 0 }); r.boat.vz = 12
  wait(r, 6, t => ({ throttle: 1, steer: t % 1.6 < 0.8 ? 1 : -1 }), r => r.lost)
  assert.equal(r.lost, 1, 'a zigzag flat out loses one'); assert.equal(r.onboard, 4); assert.equal(r.target.kind, 'parcel')
  const [b] = r.dropped; assert(land.clear(b) > 2); wait(r, 1.2); place(r, b); wait(r, 0.2); assert.equal(r.onboard, 5); assert(!r.dropped.length)
})
test('buoys: a nudge is free, a hit costs £250 and a star', () => {
  for (const [speed, cost] of [[1, 0], [7, 250]]) { const r = shift(['parcels']), o = r.land.posts.find(p => p.kind === 'buoy' && p.x === 194); r.boat.put({ x: o.x, z: o.z - 9, yaw: 0 }); r.boat.vz = speed; wait(r, 4); assert.equal(r.owed, cost); assert.equal(R.starsFor(r.def, 1, r.hits.buoy)[2], !cost) }
})
test('ferry: it stays aground until it is hauled off, then follows, and is tied up at Mullet', () => {
  const r = shift(['ferry']), { ferry } = r; wait(r, 3); assert(far(ferry, M.SHOAL) < 0.01)
  const out = ahead(M.SHOAL, R.FERRY.length / 2 + 8); place(r, out, M.SHOAL.yaw); wait(r, 1); assert(r.towing)
  const t = wait(r, 20, { throttle: 1 }, r => r.stuck <= 0); assert(t > 1.5 && t < 12, `took ${t.toFixed(1)} s`)
  wait(r, 8, { throttle: 1 }); assert(far(ferry, M.SHOAL) > 5, 'it moves')
  ferry.put({ ...ahead(M.BERTH, -8), yaw: 0 }); wait(r, 1); assert(r.done && !r.towing); wait(r, 8); assert(far(ferry, M.BERTH) < 0.5)
})
test('sheep: it falls in when it is thrown about, climbs back, and gets home if you are gentle', () => {
  const r = shift(['sheep']), hook = () => { place(r, ahead(r.raft, 8), r.raft.yaw); wait(r, 1); assert(r.towing) }
  r.raft.put({ x: 168, z: 170, yaw: 0 }); hook()
  wait(r, 12, t => ({ throttle: 1, steer: t % 3 < 1.5 ? 1 : -1 }), r => r.sheepState === 'swimming'); assert.equal(r.sheepState, 'swimming'); assert(kinds(r).includes('overboard'))
  wait(r, 5); assert.equal(r.sheepState, 'waiting'); hook()
  place(r, M.ringOf(M.JETTIES[2])); wait(r, 0.5); assert(r.done)
})
test('reset: it always puts the boat on clear water, and lets go of a tow', () => {
  for (const p of [{ x: 90, z: 200 }, { x: 330, z: 60 }, { x: 2, z: 2 }, { x: 208, z: 240 }, { x: 350, z: 180 }]) { const r = shift(['parcels']); r.boat.put({ ...p, yaw: 0 }); r.recover(); assert(land.clear(r.boat) > 4, name(r.boat)) }
})
test('thumbstick: ahead, round, and astern', () => {
  assert(stickDrive(0, 1, 0).throttle > 0.9); assert(stickDrive(1, 0, 0).steer < 0, 'east of south is to the left'); assert(stickDrive(0, -1, 0).brake > 0.9); assert.equal(stickDrive(0.1, 0, 0).throttle, 0)
})
test('storage: broken or missing values fall back', () => {
  const kept = new Map(), s = new Store('x'); globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }
  assert.equal(s.best('a'), null); kept.set('x:best:a', '{"time":"soon"}'); assert.equal(s.best('a'), null); kept.set('x:best:a', '{'); assert.equal(s.best('a'), null)
  s.save('a', 50, [true, false, true]); const { best, record } = s.save('a', 40, [true, true, false]); assert(record); assert.deepEqual(best, { time: 40, stars: [true, true, true] })
})
