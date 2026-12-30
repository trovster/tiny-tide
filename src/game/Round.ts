import { closest, Hull, meet, Rope } from '../sea/Hull'
import type { Drive, HullDef } from '../sea/Hull'
import type { Land } from '../sea/Land'
import { ahead, angle, clamp, far, Sea, Wake } from '../sea/Sea'
import type { Point, Pose } from '../sea/Sea'
import { BERTH, DEPTH, islands, JETTIES, RAFTS, RING, ringOf, SHOAL, START, WIDTH } from './Isles'
import { Traffic } from './Traffic'

export type JobKind = 'parcels' | 'ferry' | 'sheep'
export type ShiftId = 'first' | 'ferry' | 'sheep' | 'night' | 'christmas'
export interface ShiftDef { id: ShiftId; name: string; jobs: JobKind[]; traffic: number; seed: number; par: number; /** Half the height of the swell (m). */ chop: number }
/** par: the time to beat (s), a little slower than the pilot in tests/sim.test.mjs. */
export const SHIFTS: ShiftDef[] = [
  { id: 'first', name: 'First Post', jobs: ['parcels'], traffic: 2, seed: 0, par: 115, chop: 0.16 },
  { id: 'ferry', name: 'Ferry Tale', jobs: ['ferry', 'parcels'], traffic: 3, seed: 1, par: 215, chop: 0.24 },
  { id: 'sheep', name: 'Ewe Turn', jobs: ['parcels', 'sheep'], traffic: 4, seed: 2, par: 140, chop: 0.3 },
  { id: 'night', name: 'Night Mail', jobs: ['parcels', 'ferry'], traffic: 5, seed: 3, par: 250, chop: 0.42 },
  { id: 'christmas', name: 'Christmas', jobs: ['parcels', 'sheep', 'parcels'], traffic: 6, seed: 4, par: 330, chop: 0.34 },
]
export const CAPACITY = 5
/** A hit harder than this (m/s) loses the top parcel, or whatever is on the end of the rope. */
export const KNOCK = 3.2
const GRACE = 1.2 // seconds before anything else can be lost
export const LAND = 0.9 // seconds a parcel spends in the air
export const starsFor = (def: ShiftDef, time: number, buoys: number) => [true, time <= def.par, buoys === 0]

export type Bill = 'pots' | 'jetty' | 'buoy' | 'boat' | 'ferry'
/** What you pay for hitting, how much (£), and why. */
export const BILLS: Record<Bill, { cost: number; why: string }> = {
  pots: { cost: 20, why: 'Lobsters on the loose' }, jetty: { cost: 50, why: 'That jetty was new' }, buoy: { cost: 250, why: 'You didn’t mind the buoy' },
  boat: { cost: 400, why: 'That boat had a bow' }, ferry: { cost: 500, why: 'The ferry had paint' },
}

/** The delivery boat, the ferry and the raft. The boat takes about 40 m to stop by itself. */
export const BOAT: HullDef = { length: 9.4, width: 3.9, mass: 3.4, thrust: 5.6, astern: 3.6, ease: 0.11, drag: 0.026, side: 1.5, turn: 3.7, settle: 2.3, bank: 0.014, squat: 0.07 }
export const FERRY: HullDef = { length: 22, width: 7.6, mass: 30, thrust: 0, astern: 0, ease: 0.05, drag: 0.02, side: 0.5, turn: 0, settle: 0.5, bank: 0.004, squat: 0 }
export const RAFT: HullDef = { length: 4.4, width: 3.8, mass: 0.7, thrust: 0, astern: 0, ease: 0.3, drag: 0.05, side: 0.9, turn: 0, settle: 1.6, bank: 0.02, squat: 0 }
const PARCEL = 0.26 // tonnes: they are mostly bricks
/** Where a rope is made fast: the stern of the boat, and the bow of whatever is behind it. */
export const cleat = (h: Pose) => ahead(h, 0.4 - BOAT.length / 2)
export const bow = (h: Hull) => ahead(h, h.def.length / 2 - 0.4)

/** to: the jetty it's for. look: its shape, 0 to 4. */
export interface Parcel { to: number; look: number }
/** Overboard. from: where it fell from. */
export interface Loose extends Point { id: number; age: number; item: Parcel; from: Point }
export type TargetKind = 'parcel' | 'office' | 'jetty' | 'ferry' | 'berth' | 'raft' | 'fold'
export type EventType = 'job' | 'load' | 'loaded' | 'pickup' | 'drop' | 'knock' | 'bill' | 'bump' | 'hoot' | 'rope' | 'afloat' | 'adrift' | 'overboard' | 'aboard' | 'home' | 'edge' | 'done'
export interface RoundEvent { type: EventType; at: Point; power?: number; item?: Parcel; loose?: Loose; bill?: Bill; stop?: number }

/** Something tall that rocks: a stack of parcels, or a sheep. It chases the way that it's tipped, and goes past it. */
export class Balance {
  lean = 0; rate = 0
  step(dt: number, target: number, stiff: number, damp: number) { this.rate += ((target - this.lean) * stiff - this.rate * damp) * dt; this.lean += this.rate * dt }
}

/** One shift: the whole game without any drawing. */
export class Round {
  readonly def: ShiftDef
  readonly land: Land = islands()
  readonly sea: Sea
  readonly boat = new Hull(BOAT, START)
  readonly wake = new Wake(0.5, BOAT.width / 2)
  readonly ferry = new Hull(FERRY, BERTH)
  readonly raft = new Hull(RAFT, { x: -40, z: -40, yaw: 0 })
  readonly traffic: Traffic
  events: RoundEvent[] = []
  time = 0
  running = false
  done = false
  /** Index of the job being done. */
  job = 0
  /** Tied up while parcels go on or off: the boat can't be driven. */
  busy = false
  /** On the boat, from the bottom up. The last is the first to be lost. */
  stack: Parcel[] = []
  readonly tower = new Balance()
  dropped: Loose[] = []
  /** The line to whatever is being towed. */
  rope?: Rope
  /** How firmly the ferry is aground, from 1 to 0. */
  stuck = 0
  ferryState: 'moored' | 'aground' | 'towed' | 'adrift' = 'moored'
  sheepState: 'none' | 'waiting' | 'towed' | 'swimming' | 'home' = 'none'
  readonly sheep = new Balance()
  /** Seconds the sheep has left to swim, and where it's swimming. */
  swim = 0; swimmer: Point = { x: 0, z: 0 }
  /** Parcels and sheep in the sea, and tows that came loose. */
  lost = 0
  readonly hits: Record<Bill, number> = { pots: 0, jetty: 0, buoy: 0, boat: 0, ferry: 0 }
  /** Parcels still in the sorting office. */
  private waiting: Parcel[] = []
  private rounds = 0; private rafts = 0; private grace = 0; private wait = 0; private ids = 0; private warned = 0

  constructor(def: ShiftDef) {
    this.def = def
    this.sea = new Sea(def.chop, (x, z) => clamp((this.land.shore(x, z) - 1) / 23, 0.12, 1))
    this.traffic = new Traffic(def.traffic, def.seed)
    this.sea.wakes.push(this.wake, ...this.traffic.movers.map(m => m.wake))
    this.berthed(true); this.begin()
  }
  get kind(): JobKind { return this.def.jobs[Math.min(this.job, this.def.jobs.length - 1)] }
  get onboard() { return this.stack.length }
  get towing() { return !!this.rope }
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  /** How near the stack is to losing its top parcel, 0 to 1. */
  get sway() { return this.onboard ? Math.min(1, Math.abs(this.tower.lean) / this.limit) : 0 }
  private get limit() { return 0.8 - this.onboard * 0.07 }
  /** Where the arrow points: something in the water first, then whatever the job needs next. */
  get target(): Point & { kind: TargetKind; r: number; stop?: number } {
    const [p] = this.dropped
    if (p) return { x: p.x, z: p.z, kind: 'parcel', r: 3 }
    if (this.kind === 'parcels') { const stop = this.waiting.length ? 0 : this.stack.at(-1)?.to ?? 0; return { ...ringOf(JETTIES[stop]), kind: stop ? 'jetty' : 'office', r: RING, stop } }
    if (this.kind === 'ferry') return this.ferryState === 'towed' ? { x: BERTH.x, z: BERTH.z, kind: 'berth', r: 13 } : { ...ahead(this.ferry, FERRY.length / 2 + 8), kind: 'ferry', r: RING }
    return this.sheepState === 'towed' ? { ...ringOf(JETTIES[2]), kind: 'fold', r: RING, stop: 2 } : { x: this.raft.x, z: this.raft.z, kind: 'raft', r: 9 }
  }
  /** Every jetty that something on board is for. */
  get stops() { return [...new Set(this.stack.map(p => p.to))] }
  private emit(type: EventType, more: Partial<RoundEvent> = {}) { this.events.push({ type, at: { x: this.boat.x, z: this.boat.z }, ...more }) }

  /** In its berth the ferry is as solid as the pier. */
  private berthed(on: boolean) {
    this.ferryState = on ? 'moored' : 'aground'
    this.land.walls = this.land.walls.filter(w => w.kind !== 'ferry')
    if (on) this.land.walls.push({ ...new Hull(FERRY, BERTH).wall(), kind: 'ferry' })
    this.land.changed()
  }
  /** Sets up the current job. */
  private begin() {
    this.wait = 0
    if (this.kind === 'parcels') { // five parcels for three jetties, with the first to go on the top
      const n = JETTIES.length - 1, first = this.def.seed * 2 + this.rounds++ * 3, stops = [0, 1, 2].map(i => 1 + (first + i * (this.def.seed % 2 ? 2 : 3)) % n)
      this.waiting = [stops[2], stops[1], stops[1], stops[0], stops[0]].map((to, look) => ({ to, look }))
    } else if (this.kind === 'ferry') { this.ferry.put(SHOAL); this.berthed(false); this.stuck = 1 }
    else { this.raft.put(RAFTS[(this.def.seed + this.rafts++) % RAFTS.length]); this.sheepState = 'waiting' }
  }
  private finish() {
    this.job++; this.done = this.job === this.def.jobs.length
    if (!this.done) this.begin()
    this.emit(this.done ? 'done' : 'job')
  }
  /** Close to a place, and nearly still. */
  private at(p: Point, r: number, slow = 1.7) { return far(this.boat, p) < r && this.boat.speed < slow }

  step(dt: number, input: Drive) {
    const { boat, sea, land, traffic, ferry, raft } = this
    if (this.busy || this.done) { input = { steer: 0, throttle: 0, brake: 0 }; const k = Math.exp(-(this.busy ? 5 : 0.6) * dt); boat.vx *= k; boat.vz *= k; boat.spin *= k }
    else if (input.throttle || input.brake) this.running = true
    if (this.running && !this.done) this.time += dt
    sea.time += dt; this.grace -= dt
    for (const b of this.dropped) b.age += dt
    boat.load = this.onboard * PARCEL
    this.edge()
    if (this.rope) { const b = this.kind === 'ferry' ? ferry : raft; this.rope.step(boat, cleat(boat), b, bow(b)) }
    const walls = land.walls
    land.walls = [...walls, ...traffic.movers.map(m => m.wall)]
    boat.step(dt, input, sea, land, this.wake)
    land.walls = walls
    this.wake.update(sea.time, { ...ahead(boat, -BOAT.length * 0.42), yaw: boat.yaw }, boat.speed, 13)
    for (const m of traffic.step(dt, sea, this.ferryState === 'moored' ? [boat] : [boat, ferry])) this.emit('hoot', { at: { x: m.x, z: m.z } })
    this.haul(dt)
    this.paddle(dt)
    this.tower.step(dt, boat.roll * 1.35 + boat.swing * 0.042 * (0.5 + this.onboard * 0.1), 30 - this.onboard * 2.6, 2.1)
    if (this.done) return

    const { shore, wall, post, hit, felled } = boat.knocks, hard = Math.max(shore, wall, post)
    for (const p of felled) this.charge(p.kind as Bill, p)
    if (hard > 0.8 && !felled.length) this.emit('bump', { power: hard })
    if (wall > KNOCK && this.grace <= 0 && hit?.kind && hit.kind in BILLS) { this.charge(hit.kind as Bill, boat); if (!this.onboard) this.grace = GRACE }
    if (hard > KNOCK) this.knock()
    else if (this.onboard && Math.abs(this.tower.lean) > this.limit) this.knock()
    this.collect()
    if (this.kind === 'parcels') this.trade(dt)
    else if (this.kind === 'ferry') this.tow(dt)
    else this.shepherd(dt)
  }
  /** Past the edge of the map the tide brings you back. */
  private edge() {
    const { boat } = this, over = (v: number, most: number) => v < 6 ? 6 - v : v > most - 6 ? most - 6 - v : 0, x = over(boat.x, WIDTH), z = over(boat.z, DEPTH)
    if (!x && !z) return
    boat.push(x * boat.mass * 1.1, z * boat.mass * 1.1)
    if (this.sea.time - this.warned > 8 || !this.warned) { this.warned = this.sea.time; this.emit('edge') }
  }

  /** Alongside the sorting office the parcels come aboard, and at a jetty its own come off, wherever they are in the stack. */
  private trade(dt: number) {
    const stop = this.waiting.length ? 0 : this.stack.find(p => this.at(ringOf(JETTIES[p.to]), RING))?.to
    if (!this.busy && !this.dropped.length && stop !== undefined && this.at(ringOf(JETTIES[stop]), RING)) { this.busy = true; this.wait = 0.45 }
    if (!this.busy || (this.wait -= dt) > 0) return
    this.wait = 0.5
    if (this.waiting.length) {
      const item = this.waiting.shift()!
      this.stack.push(item); this.emit('load', { item, stop: 0 })
      if (!this.waiting.length) { this.busy = false; this.emit('loaded') }
      return
    }
    const i = this.stack.findLastIndex(p => p.to === stop)
    if (i >= 0) { const [item] = this.stack.splice(i, 1); this.emit('drop', { item, stop }) }
    if (this.stack.some(p => p.to === stop)) return
    this.busy = false
    if (!this.onboard && !this.dropped.length) this.finish()
  }
  /** Hitching up to the ferry, heaving it off the sand, and bringing it home. */
  private tow(dt: number) {
    const { ferry } = this
    if (this.ferryState !== 'towed') {
      this.wait = this.at(this.target, RING) ? this.wait + dt : 0
      if (this.wait > 0.4) { this.wait = 0; this.rope = new Rope(Math.max(13, far(cleat(this.boat), bow(ferry)))); this.ferryState = 'towed'; this.emit('rope') }
    } else if (far(ferry, BERTH) < 13 && ferry.speed < 3.6) { this.rope = undefined; this.berthed(true); this.emit('home', { at: BERTH }); this.finish() }
  }
  /** The same for the sheep, which is lighter and harder to please. */
  private shepherd(dt: number) {
    if (this.sheepState === 'waiting') {
      this.wait = this.at(this.raft, 9) ? this.wait + dt : 0
      if (this.wait > 0.4) { this.wait = 0; this.rope = new Rope(Math.max(7, far(cleat(this.boat), bow(this.raft))), 5); this.sheepState = 'towed'; this.emit('rope') }
    } else if (this.sheepState === 'towed' && this.at(ringOf(JETTIES[2]), RING, 2.2)) { this.rope = undefined; this.sheepState = 'home'; this.emit('home', { at: { x: this.raft.x, z: this.raft.z } }); this.finish() }
  }
  /** Moves the ferry, aground, behind the boat, or on its way into its berth. */
  private haul(dt: number) {
    const { ferry, boat } = this
    if (this.ferryState === 'moored') { // the ropes ashore bring it in
      const k = Math.min(1, dt * 0.9), way = Math.abs(angle(BERTH.yaw - ferry.yaw)) < Math.PI / 2 ? BERTH.yaw : BERTH.yaw + Math.PI
      const p = { x: ferry.x + (BERTH.x - ferry.x) * k, z: ferry.z + (BERTH.z - ferry.z) * k, yaw: ferry.yaw + angle(way - ferry.yaw) * k }
      ferry.vx = ferry.vz = ferry.spin = 0; ferry.step(dt, IDLE, this.sea); Object.assign(ferry, p); return
    }
    if (this.stuck > 0) {
      ferry.vx = ferry.vz = ferry.spin = 0
      const pull = this.rope?.tension ?? 0
      ferry.step(0, IDLE); ferry.roll = 0.09 * this.stuck + Math.sin(this.sea.time * 9) * 0.012 * Math.min(1, pull / 12); ferry.pitch = 0.05 * this.stuck; ferry.y = 0.35 * this.stuck
      if (pull > 7) this.stuck -= dt * pull / 42
      if (this.stuck <= 0) this.emit('afloat', { at: { x: ferry.x, z: ferry.z } })
    } else ferry.step(dt, IDLE, this.sea, this.land)
    const met = meet(boat, ferry, 0.1), { shore, wall, post, felled } = ferry.knocks, hard = Math.max(shore, wall, felled.length ? 0 : post)
    for (const p of felled) this.charge(p.kind as Bill, p)
    if (met > 0.8 || hard > 0.8) this.emit('bump', { power: Math.max(met, hard), at: { x: ferry.x, z: ferry.z } })
    if ((met > 4.2 || hard > 2.4) && this.grace <= 0) { this.charge('ferry', ferry); if (this.ferryState === 'towed') this.adrift(); this.grace = GRACE }
  }
  private adrift() { this.rope = undefined; this.lost++; this.grace = GRACE; this.wait = 0; if (this.kind === 'ferry') this.ferryState = 'adrift'; this.emit('adrift') }
  private paddle(dt: number) {
    const { raft, sheep } = this
    if (this.sheepState === 'none' || this.sheepState === 'home') return
    raft.step(dt, IDLE, this.sea, this.land)
    meet(this.boat, raft, 0.1)
    if (this.sheepState === 'swimming') {
      this.swim -= dt
      const k = Math.min(1, dt / Math.max(0.05, this.swim)); this.swimmer = { x: this.swimmer.x + (raft.x - this.swimmer.x) * k, z: this.swimmer.z + (raft.z - this.swimmer.z) * k }
      if (this.swim <= 0) { this.sheepState = 'waiting'; sheep.lean = sheep.rate = 0; this.emit('aboard', { at: { x: raft.x, z: raft.z } }) }
      return
    }
    // Whichever way the raft is thrown about, the sheep feels it.
    const c = Math.cos(raft.yaw), s = Math.sin(raft.yaw), across = raft.vx * c - raft.vz * s, hard = Math.max(raft.knocks.shore, raft.knocks.wall, raft.knocks.post)
    sheep.step(dt, raft.roll * 1.4 + raft.swing * 0.035 + across * 0.05, 26, 2.6)
    for (const p of raft.knocks.felled) this.charge(p.kind as Bill, p)
    if (Math.abs(sheep.lean) > 0.62 || hard > KNOCK * 0.8) {
      if (this.grace > 0) return
      const left = Math.sign(sheep.lean) || 1, spot = [4.5, -4.5, 3].map(d => ahead(raft, -1, d * left)).find(p => this.land.clear(p) > 1) ?? raft
      this.swimmer = { x: spot.x, z: spot.z }; this.swim = 3.4; this.sheepState = 'swimming'; this.rope = undefined; this.lost++; this.grace = GRACE; this.wait = 0
      this.emit('overboard', { at: spot })
    }
  }
  private collect() {
    const w = this.boat.wall()
    for (const b of [...this.dropped]) {
      if (b.age < LAND || this.busy) continue
      const [p] = closest(w.x0, w.z0, w.x1, w.z1, b.x, b.z, b.x, b.z)
      if (Math.hypot(p[0] - b.x, p[1] - b.z) > w.r + 1.5) continue
      this.dropped.splice(this.dropped.indexOf(b), 1)
      this.stack.push(b.item); this.emit('pickup', { loose: b, item: b.item })
      this.tower.lean = this.tower.rate = 0; this.grace = GRACE
    }
  }
  private charge(bill: Bill, { x, z }: Point) { this.hits[bill]++; this.emit('bill', { bill, at: { x, z } }) }
  /** Throws the top parcel into the sea, on the side that the stack leans to. */
  private knock() {
    if (this.grace > 0 || !this.onboard || this.busy) return
    const { boat, land } = this, left = Math.sign(this.tower.lean) || 1, item = this.stack.pop()!
    const spots = [0, 1, -1, 2, -2, 3, 4, -3].flatMap(k => [6.5, 9, 12].map(d => ahead({ x: boat.x, z: boat.z, yaw: boat.yaw + left * Math.PI / 2 + k * 0.5 }, d)))
    const spot = spots.find(p => land.clear(p) > 2.6 && p.x > 8 && p.z > 8 && p.x < WIDTH - 8 && p.z < DEPTH - 8 && !this.dropped.some(o => far(o, p) < 3)) ?? spots[0]
    const loose: Loose = { ...spot, id: ++this.ids, age: 0, item, from: { x: boat.x, z: boat.z } }
    this.dropped.push(loose); this.grace = GRACE; this.lost++; this.tower.rate *= -0.4; this.tower.lean *= 0.4
    this.emit('knock', { loose, item })
  }
  /** Puts the boat back on clear water near by, pointing at the open sea. A tow is let go. */
  recover() {
    const { boat, land } = this
    let best: Point = START, least = Infinity
    for (let a = 0; a < 16; a++) for (let d = 0; d < 60; d += 4) { const p = ahead({ x: boat.x, z: boat.z, yaw: a / 16 * Math.PI * 2 }, d); if (d < least && land.clear(p) > 5 && far(p, this.ferry) > 16 && p.x > 10 && p.z > 10 && p.x < WIDTH - 10 && p.z < DEPTH - 10) { best = p; least = d } }
    const open = (yaw: number) => { let d = 0; while (d < 50 && land.clear(ahead({ ...best, yaw }, d)) > 3) d += 4; return d - Math.abs(angle(yaw - boat.yaw)) * 6 }
    const ways = Array.from({ length: 12 }, (_, i) => boat.yaw + i / 12 * Math.PI * 2)
    boat.put({ x: best.x, z: best.z, yaw: ways.reduce((a, b) => open(b) > open(a) ? b : a) })
    if (this.rope) { this.rope = undefined; if (this.kind === 'ferry') this.ferryState = this.stuck > 0 ? 'aground' : 'adrift'; else this.sheepState = 'waiting' }
    this.tower.lean = this.tower.rate = 0; this.wait = 0
  }
}
const IDLE: Drive = { steer: 0, throttle: 0, brake: 0 }
