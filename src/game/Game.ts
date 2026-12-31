import { Group, Mesh, Scene, Vector3, WebGLRenderer } from 'three'
import { Haptics } from '../Haptics'
import { Overhead } from '../sea/Camera'
import { Line, Puffs, searchlight } from '../sea/Effects'
import { DECK, delivery, ferry, model, paintMood, pose, raft, solid, speedboat, trawler, yacht } from '../sea/Fleet'
import { Input } from '../sea/Input'
import { Light } from '../sea/Light'
import type { MoodName } from '../sea/Light'
import { Pointers, ring } from '../sea/Pointers'
import { RED, sheep, WHITE, YELLOW } from '../sea/Scenery'
import { far } from '../sea/Sea'
import { Batch, shade } from '../sea/Shapes'
import { Sound } from '../sea/Sound'
import { billed, store, UI, unlocked } from '../ui/UI'
import { Bot } from './Bot'
import { BERTH, JETTIES, RING, ringOf } from './Isles'
import { bow, CAPACITY, cleat, FERRY, LAND, Round, SHIFTS, starsFor } from './Round'
import type { Parcel, RoundEvent, ShiftId } from './Round'
import { KINDS } from './Traffic'
import type { Kind } from './Traffic'
import { World } from './World'

const STEP = 1 / 120, FOAM = 0xeaf7fa, SIZE = 1.6 // metres across a parcel
const MOOD: Record<ShiftId, MoodName> = { first: 'morning', ferry: 'noon', sheep: 'sunset', night: 'night', christmas: 'snow' }
const FEEL = { engine: [12, 60], bump: [60, 30], lost: [160, 50, 90, 40], done: [60, 60, 60, 60, 160, 40] }
const LOOKS: Record<Kind, (c: number) => Batch> = { trawler, speedboat, yacht }
const place = (kind: 'jetty' | 'office', stop: number) => kind === 'office' ? 'Sorting office' : JETTIES[stop].name

interface Flight { mesh: Mesh; from: Vector3; to: () => Vector3; age: number; length: number; height: number; spin: number; done: () => void }

/** A parcel tied up in the colour of the jetty it's for, or a present at Christmas. */
function parcel({ to, look }: Parcel, present: boolean) {
  const c = JETTIES[to].colour, b = new Batch(), h = [1, 0.86, 1.08, 0.92, 1][look] * SIZE * 0.92, w = SIZE * [1, 1.06, 0.96, 1, 1.04][look]
  b.box(present ? c : 0xc99a60, w, h, w).box(present ? WHITE : c, w * 1.02, h * 1.012, w * 0.38).box(present ? WHITE : c, w * 0.38, h * 1.012, w * 1.02)
  if (present) for (const s of [-1, 1]) b.blob(WHITE, 0.24, { x: s * 0.2, y: h + 0.1, sx: 1.3, sy: 0.7 }); else b.box(0xfff6e4, w * 0.3, 0.03, w * 0.22, { x: w * 0.3, y: h, z: w * 0.32 })
  return solid(b)
}
/** Where each parcel stands on the deck, leaning: like the logo, two, two and one on the top. */
const slot = (i: number, lean: number) => { const layer = Math.floor(i / 2), h = layer * SIZE * 0.95; return { x: (layer < 2 ? (i % 2 ? -0.82 : 0.82) : 0.1) + Math.sin(lean) * (h + 0.4) * 1.1, y: DECK + h, z: -1.7 + (layer === 1 ? 0.1 : 0), tilt: -lean * (0.4 + layer * 0.5) } }

type Mode = 'title' | 'playing' | 'paused' | 'results'
export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  round!: Round
  mode: Mode = 'title'
  private haptics: Haptics
  private scene = new Scene()
  private view = new Overhead({ tilt: 34, low: 60, high: 78, top: 13, narrowest: 36, lead: 0.9 })
  private light: Light
  private world?: World
  private boat = model(delivery())
  private ferry = model(ferry())
  private raft = model(raft())
  private sheep = model(((b: Batch) => (sheep(b, {}, 1.7), b))(new Batch()))
  private cargo = new Group()
  private lamp = searchlight()
  private line = new Line()
  private pointers = new Pointers()
  private rings = new Group()
  private berth = this.outline()
  private halo = ring(3, WHITE, 0.4)
  private puffs = new Puffs()
  private flights: Flight[] = []
  private afloat = new Map<number, Mesh>()
  private movers: Group[] = []
  private sound?: Sound
  private muted = store.muted
  private bot?: Bot
  private index = 0
  /** Whether the parcels are presents. On the title screen it follows the shift that's picked. */
  private christmas = false
  private shown = 0
  private accumulator = 0
  private last = 0
  private ending = 0
  private spray = 0
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.boat.add(this.cargo)
    JETTIES.forEach((j, i) => { const m = ring(RING, i ? j.colour : YELLOW), p = ringOf(j); m.position.set(p.x, 0.1, p.z); this.rings.add(m) })
    this.scene.add(this.boat, this.ferry, this.raft, this.sheep, this.lamp, this.line.mesh, this.pointers.root, this.rings, this.berth, this.halo, this.puffs.mesh)
    this.ui = new UI(parent, this.input, { start: i => this.start(i), resume: () => this.pause(), restart: () => this.start(this.index), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(), preview: i => this.mood(i) })
    this.haptics = new Haptics(...this.ui.thumbs)
    this.ui.muted(this.muted)
    const { signal } = this.controller, sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Tapping the sea sounds the horn.
    canvas.addEventListener('pointerdown', e => { if (this.mode === 'playing') this.input.press('horn', 'tap' + e.pointerId) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(type, e => this.input.release('horn', 'tap' + e.pointerId), { signal })
    const wake = () => { if (this.mode === 'playing') this.wake() } // sound needs a tap or key press first, which ?shift= skips
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title(); this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  /** The shape of the ferry, drawn on the water where it goes. */
  private outline() {
    const b = new Batch(), { length: l, width: w } = FERRY
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) b.quad(YELLOW, 0.4, l / 11, s * w / 2, (i - 3) * l / 7)
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.quad(YELLOW, w / 5, 0.4, (i - 1) * w / 3, s * l / 2)
    const m = new Mesh(b.geometry(), ring(1, WHITE).material); m.position.set(BERTH.x, 0.1, BERTH.z); m.rotation.y = BERTH.yaw; m.renderOrder = 3
    return m
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.look(0, true); this.draw()
  }
  private look(dt: number, snap = false) { this.view.update(this.boat.position, this.round.boat, dt, this.aside, snap) }
  private get aside() { return this.mode === 'title' ? this.canvas.clientWidth > this.canvas.clientHeight ? 0.2 : 0.0001 : 0 }
  private wake() { try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ } }
  private mood(i: number) {
    const { id } = SHIFTS[i], m = this.light.set(MOOD[id]), christmas = id === 'christmas'
    this.world?.mood(m, christmas); paintMood(m.glow); this.lamp.visible = m.glow > 0.3
    if (christmas !== this.christmas) { this.christmas = christmas; this.cargo.userData.key = ''; this.afloat.forEach(m => m.removeFromParent()); this.afloat.clear() } // show() wraps them all again
  }
  private load(round: Round) {
    this.round = round
    this.world?.dispose(); this.world = new World(round.land, round.sea)
    this.movers.forEach(m => m.removeFromParent()); this.movers = round.traffic.movers.map(m => model(LOOKS[m.kind](m.colour)))
    this.scene.add(this.world.root, ...this.movers)
    this.flights.forEach(f => f.mesh.removeFromParent()); this.flights = []; this.afloat.forEach(m => m.removeFromParent()); this.afloat.clear(); this.view.look = undefined
    this.shown = round.onboard; this.accumulator = 0; this.ending = 0; this.last = performance.now(); this.input.clear(); this.show()
  }
  title() { this.mode = 'title'; this.sound?.setActive(false); this.haptics.stop(); this.demo(); this.ui.title() }
  /** The bot works the latest shift behind the title, over and over. */
  private demo() {
    const i = Math.max(0, SHIFTS.findLastIndex((_, i) => unlocked(i)))
    this.load(new Round(SHIFTS[i])); this.bot = new Bot(this.round)
    for (let t = 0; t < 40 && this.round.onboard < CAPACITY && !this.round.towing; t += STEP) this.round.step(STEP, this.bot.input(STEP)) // start with something to do
    this.round.events = []; this.shown = this.round.onboard; this.mood(i); this.show(); this.look(0, true)
  }
  start(i: number) {
    this.mode = 'playing'; this.index = i; this.bot = undefined
    this.wake(); this.sound?.play('tap')
    this.load(new Round(SHIFTS[i])); this.mood(i); this.ui.play(this.round); this.look(0, true)
    setTimeout(() => { if (this.mode === 'playing' && this.round.time < 1) this.brief() }, 500)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(this.round); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = store.muted = !this.muted; this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Says what the job is. */
  private brief() { this.ui.toast({ parcels: 'Stop in the ring to pick up the parcels', ferry: 'The ferry is aground! Take her a rope', sheep: 'There’s a sheep on a raft. Fetch it home' }[this.round.kind]) }
  private finish() {
    const { def, time, hits } = this.round, stars = starsFor(def, time, hits.buoy), { best, record } = store.save(def.id, time, stars)
    this.mode = 'results'; this.haptics.stop()
    this.ui.results(this.index, this.round, stars, best, record, i => this.sound?.play('star', i)); this.input.clear()
  }

  private slot(i: number) { const { x, y, z } = slot(i, this.round.tower.lean); return this.boat.localToWorld(new Vector3(x, y, z)) }
  private fly(item: Parcel, from: Vector3, to: () => Vector3, length: number, height: number, done: () => void, spin = 0) {
    const mesh = parcel(item, this.christmas); mesh.position.copy(from); this.scene.add(mesh); this.flights.push({ mesh, from, to, age: 0, length, height, spin, done })
  }
  private react(e: RoundEvent) {
    const { x, z } = e.at, s = this.round, n = s.onboard, quiet = this.mode === 'title', near = Math.max(0, 1 - far(e.at, s.boat) / 80)
    const say = (text: string, warn = false) => { if (!quiet) this.ui.toast(text, warn) }, sound = (...a: Parameters<Sound['play']>) => { if (!quiet) this.sound?.play(...a) }, shake = (k: number) => { if (!quiet) this.view.shake(k) }, feel = (k: keyof typeof FEEL) => { if (!quiet) this.haptics.play(FEEL[k]) }
    const lands = (k: number) => () => { this.shown = Math.max(this.shown, Math.min(k + 1, s.onboard)); sound('pickup', k + 1) }
    switch (e.type) {
      case 'job': this.later(1.8); break
      case 'load': { const j = JETTIES[0], k = n - 1, p = ringOf(j); this.fly(e.item!, new Vector3(j.x + 1, 2, p.z + 7.6), () => this.slot(k), 0.5, 3.4, lands(k)); break }
      case 'loaded': say('Match the colours to the jetties'); sound('full'); break
      case 'pickup': { const k = n - 1; this.fly(e.item!, new Vector3(e.loose!.x, 0.2, e.loose!.z), () => this.slot(k), 0.4, 3, lands(k)); this.puffs.burst(x, 0.5, z, [FOAM, WHITE], 8, 0.2, 4); break }
      case 'knock': {
        this.shown = Math.min(this.shown, n)
        const b = e.loose!
        this.fly(e.item!, this.slot(n), () => new Vector3(b.x, 0, b.z), LAND, 6, () => { this.puffs.splash(b.x, b.z, 0.7); sound('splash', 0.6) }, 8)
        sound('knock'); shake(0.7); feel('lost'); say('Parcel overboard! Go back for it', true); break
      }
      case 'bump': sound('bump', e.power, Math.max(near, 0.2)); if (e.power! > 2) { shake(e.power! * 0.08 * near); feel('bump') } if (e.power! > 1.4) this.puffs.burst(x, 0.6, z, [FOAM, WHITE], 7, 0.24, 4); break
      case 'drop': {
        this.shown = n
        const j = JETTIES[e.stop!], end = { x: j.x + Math.sin(j.yaw) * (j.length - 4 + n * 0.2), z: j.z + Math.cos(j.yaw) * (j.length - 4) }, left = s.stack.filter(p => p.to === e.stop).length, spot = new Vector3(end.x, 1.2, end.z)
        this.fly(e.item!, this.slot(n), () => spot, 0.5, 3.6, () => { this.puffs.burst(spot.x, 1.8, spot.z, [j.colour, WHITE], 10, 0.22, 5); sound('drop', n) }, 4)
        if (!left) say(n ? `${j.name} is done. ${n} to go` : 'All delivered!'); break
      }
      case 'bill': {
        const b = e.bill!
        if (b === 'buoy') { sound('clang'); shake(0.7); feel('lost'); this.puffs.splash(x, z, 0.9) } else if (b === 'pots') { sound('knock'); this.puffs.burst(x, 0.5, z, [0xf07a22, WHITE], 9, 0.22, 5) } else { sound('knock'); shake(0.9); feel('lost'); this.puffs.burst(x, 1.2, z, [0xc79a62, WHITE, 0x8f949c], 16, 0.24, 7) }
        say(billed(b), true); break
      }
      case 'hoot': sound('honk', 1, near); break
      case 'rope': sound('rope'); say(s.kind === 'ferry' ? s.stuck > 0 ? 'Full ahead! Pull her off the sand' : 'Got her again. Gently…' : 'Gently now, or it gets a bath'); break
      case 'afloat': sound('full'); this.puffs.splash(x, z, 1.4); shake(0.5); say('She’s afloat! Tow her home to Mullet'); break
      case 'adrift': sound('adrift'); shake(0.8); feel('lost'); say('The rope has parted! Go back for her', true); break
      case 'overboard': sound('baa'); this.puffs.splash(x, z, 1); sound('splash', 0.8); feel('lost'); say('Sheep overboard! Wait for it to climb back', true); break
      case 'aboard': sound('baa'); this.puffs.burst(x, 1.6, z, [FOAM, WHITE], 16, 0.2, 5); say('It’s back on the raft. Take it slowly'); break
      case 'home': sound(s.kind === 'sheep' ? 'baa' : 'toot'); this.puffs.burst(x, 2.4, z, [YELLOW, WHITE], 18, 0.24, 7); say(this.ferryHome(e) ? 'The ferry is home!' : 'One sheep, safely delivered'); break
      case 'edge': say('Here be dragons. The tide will bring you back', true); break
      case 'done': sound('done'); feel('done'); this.puffs.burst(x, 2, z, [YELLOW, WHITE, 0x4fb0c9, RED], 44, 0.28, 11); this.ending = 1.8; break
    }
  }
  private ferryHome(e: RoundEvent) { return far(e.at, BERTH) < 1 }
  /** Gives the last thing that was said time to be read before the next job. */
  private later(seconds: number) { const s = this.round; setTimeout(() => { if (this.round === s && this.mode === 'playing' && !s.done) this.brief() }, seconds * 1000) }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause') && (this.mode === 'playing' || this.mode === 'paused')) this.pause()
    if (this.mode === 'paused' || document.hidden) return
    if (this.input.consume('lights') && this.mode === 'playing') { this.lamp.visible = !this.lamp.visible; this.sound?.play('tap') }
    if (this.input.consume('reset') && this.mode === 'playing') { this.round.recover(); this.show(); this.look(0, true) }
    const s = this.round
    this.accumulator += dt
    while (this.accumulator >= STEP) { this.input.update(STEP, s.boat.yaw); s.step(STEP, this.bot ? this.bot.input(STEP) : this.mode === 'results' ? IDLE : this.input); this.accumulator -= STEP }
    for (const e of s.events.splice(0)) this.react(e)
    this.show(); this.world!.update(dt, s.sea); this.water(dt); this.puffs.update(dt); this.airborne(dt)
    this.view.look = s.done && s.kind === 'ferry' ? BERTH : undefined
    this.look(dt)
    const { target } = s, playing = this.mode === 'playing' && !s.done, tint = target.stop ? shade(JETTIES[target.stop].colour, 1.15) : target.kind === 'parcel' ? WHITE : YELLOW
    const label = this.pointers.update(this.boat.position, playing && !s.busy ? target : undefined, s.sea.time, tint, { close: target.kind === 'berth' ? 20 : 13, high: target.kind === 'raft' || target.kind === 'berth' ? 6.5 : 4.6 })
    this.rings.children.forEach((m, i) => { const on = playing && (i === target.stop || i > 0 && target.kind === 'jetty' && s.stops.includes(i)); m.visible = on; m.rotation.y = -s.sea.time * 0.4; m.scale.setScalar(i === target.stop ? 1 + Math.sin(s.sea.time * 5) * 0.03 : 0.8) })
    this.berth.visible = playing && target.kind === 'berth'
    this.halo.visible = playing && ['parcel', 'raft', 'ferry'].includes(target.kind); this.halo.position.set(target.x, 0.1, target.z); this.halo.rotation.y = s.sea.time; this.halo.scale.setScalar((target.kind === 'parcel' ? 1 : target.kind === 'raft' ? 2 : 1.8) + Math.sin(s.sea.time * 5) * 0.05)
    if (this.mode === 'playing') {
      const { boat } = s, speed = Math.min(1, boat.speed / 13)
      this.sound?.update({ speed, throttle: this.input.throttle || this.input.brake * 0.7, horn: this.input.isHeld('horn'), bow: this.spray, sway: s.sway, shore: Math.max(0, 1 - s.land.shore(boat.x, boat.z) / 25), others: Math.max(0, ...s.traffic.movers.map(m => m.kind === 'yacht' ? 0 : 1 - far(m, boat) / 55)) })
      this.haptics.loop(this.input.throttle && boat.speed < 6 ? FEEL.engine : undefined)
      const p = label && new Vector3(label.x, 3.4, label.z).project(this.view.camera), what = target.kind === 'jetty' || target.kind === 'office' ? place(target.kind, target.stop!) : { parcel: 'Parcel', ferry: 'Ferry', berth: 'Mullet pier', raft: 'Sheep', fold: 'Ewist' }[target.kind]
      this.ui.update(s, this.shown, p ? { x: Math.min(this.canvas.clientWidth - 70, Math.max(70, (p.x + 1) / 2 * this.canvas.clientWidth)), y: (1 - p.y) / 2 * this.canvas.clientHeight, text: `${what} ${label.metres} m` } : null)
      if (s.done && (this.ending -= dt) <= 0) this.finish()
    } else this.sound?.update({ speed: 0, throttle: 0 })
    if (this.mode === 'title' && s.done && (this.ending -= dt) <= 0) this.demo()
    this.draw(); this.adapt(raw)
  }
  /** Puts everything that floats where it is. */
  private show() {
    const s = this.round, t = this.accumulator / STEP, { boat, sea } = s
    pose(this.boat, boat, t); pose(this.ferry, s.ferry, t); pose(this.raft, s.raft, t)
    this.lamp.position.set(this.boat.position.x, 0, this.boat.position.z); this.lamp.rotation.y = this.boat.rotation.y
    s.traffic.movers.forEach((m, i) => { const g = this.movers[i], l = KINDS[m.kind].length * 0.4, f = { x: Math.sin(m.yaw) * l, z: Math.cos(m.yaw) * l }, a = sea.height(m.x + f.x, m.z + f.z, m.wake), b = sea.height(m.x - f.x, m.z - f.z, m.wake); g.position.set(m.x, (a + b) / 2, m.z); g.rotation.set(-Math.atan2(a - b, l * 2) - (m.kind === 'speedboat' ? 0.07 : 0), m.yaw, Math.sin(sea.time * 1.2 + i) * 0.05) })
    // Cargo.
    const key = s.stack.slice(0, this.shown).map(p => `${p.to}${p.look}`).join()
    if (this.cargo.userData.key !== key) { this.cargo.userData.key = key; this.cargo.clear(); s.stack.slice(0, this.shown).forEach(p => this.cargo.add(parcel(p, this.christmas))) }
    this.cargo.children.forEach((m, i) => { const p = slot(i, s.tower.lean); m.position.set(p.x, p.y, p.z); m.rotation.z = p.tilt; m.rotation.y = (i % 3 - 1) * 0.06 })
    for (const [id, m] of this.afloat) if (!s.dropped.some(b => b.id === id)) { m.removeFromParent(); this.afloat.delete(id) }
    for (const b of s.dropped) {
      let m = this.afloat.get(b.id)
      if (!m) { this.afloat.set(b.id, m = parcel(b.item, this.christmas)); this.scene.add(m) }
      m.visible = b.age > LAND; m.position.set(b.x, sea.height(b.x, b.z) - 0.35, b.z); m.rotation.set(Math.sin(sea.time * 1.4 + b.id) * 0.16, b.id * 1.3 + sea.time * 0.2, Math.sin(sea.time * 1.1 + b.id) * 0.2)
    }
    // The sheep, on its raft or beside it.
    const on = s.sheepState !== 'none', wet = s.sheepState === 'swimming'
    this.raft.visible = on; this.sheep.visible = on
    if (wet) { this.sheep.position.set(s.swimmer.x, -0.85 + Math.sin(sea.time * 7) * 0.1, s.swimmer.z); this.sheep.rotation.set(0, Math.atan2(s.raft.x - s.swimmer.x, s.raft.z - s.swimmer.z), 0) }
    else { const p = this.raft.localToWorld(new Vector3(Math.sin(s.sheep.lean) * 0.8, 0.6, -0.4)); this.sheep.position.copy(p); this.sheep.rotation.set(0, this.raft.rotation.y + 0.5, -s.sheep.lean * 1.1) }
    this.line.mesh.visible = !!s.rope
    if (s.rope) {
      const b = s.kind === 'ferry' ? s.ferry : s.raft, from = cleat(boat), to = bow(b), d = far(from, to)
      this.line.update(new Vector3(from.x, this.boat.position.y + 1.3, from.z), new Vector3(to.x, s.kind === 'ferry' ? 1.9 : 0.8, to.z), Math.max(0, s.rope.length - d) * 0.35)
    }
  }
  /** Spray off the bow, froth at the stern and smoke from the funnel. */
  private water(dt: number) {
    const s = this.round, { boat, sea } = s, sn = Math.sin(boat.yaw), cs = Math.cos(boat.yaw), rand = () => Math.random() - 0.5, v = boat.speed / 13
    const lift = sea.height(boat.x + sn * 5, boat.z + cs * 5, s.wake) - boat.y, hit = Math.max(0, lift * 2.4) * v
    this.spray += (Math.min(1, hit) - this.spray) * Math.min(1, dt * 7)
    if (Math.random() < dt * (v * 26 + this.spray * 70)) for (const side of [-1, 1]) { const f = 3.4 + Math.random() * 1.2, w = side * (1.6 - (f - 3.4)); this.puffs.add(boat.x + sn * f + cs * w, 0.35, boat.z + cs * f - sn * w, FOAM, 0.16 + Math.random() * 0.22 + this.spray * 0.25, 0.45 + this.spray * 0.3, boat.vx * 0.45 + cs * side * (2 + v * 3), 1.6 + this.spray * 4, boat.vz * 0.45 - sn * side * (2 + v * 3), 9) }
    const drive = Math.abs(boat.engine)
    if (Math.random() < dt * drive * 24) this.puffs.add(boat.x - sn * 4.9 + rand() * 1.8, 0.1, boat.z - cs * 4.9 + rand() * 1.8, FOAM, 0.3 + Math.random() * 0.35, 0.8, -sn * boat.engine * 3, 0.3, -cs * boat.engine * 3)
    if (Math.random() < dt * (2 + drive * 7)) { const p = this.boat.localToWorld(new Vector3(0.75, DECK + 3, 1.2)); this.puffs.add(p.x, p.y, p.z, 0xa9a7a4, 0.2 + Math.random() * 0.16, 0.9, 0.5, 1.4, 0) }
    if (s.stuck > 0 && (s.rope?.tension ?? 0) > 7 && Math.random() < dt * 20) this.puffs.add(s.ferry.x + rand() * 16, 0.2, s.ferry.z + rand() * 8, 0xe4cfa0, 0.4, 0.7, rand() * 3, 1.5, rand() * 3, 6)
    if (s.sheepState === 'swimming' && Math.random() < dt * 14) this.puffs.add(s.swimmer.x, 0.2, s.swimmer.z, FOAM, 0.22, 0.5, rand() * 3, 1.6, rand() * 3, 7)
    for (const m of s.traffic.movers) if (m.kind !== 'yacht' && Math.random() < dt * m.speed * 1.6) { const l = KINDS[m.kind].length / 2; this.puffs.add(m.x - Math.sin(m.yaw) * l + rand(), 0.2, m.z - Math.cos(m.yaw) * l + rand(), FOAM, 0.3 + Math.random() * 0.3, 0.6, rand() * 2, 1, rand() * 2, 4) }
  }
  private airborne(dt: number) {
    const landed: Flight[] = []
    this.flights = this.flights.filter(f => {
      f.age += dt
      const t = Math.min(1, f.age / f.length)
      f.mesh.position.lerpVectors(f.from, f.to(), t); f.mesh.position.y += Math.sin(Math.PI * t) * f.height; f.mesh.rotation.set(f.spin * t * 0.7, f.spin * t, 0)
      if (t < 1) return true
      f.mesh.removeFromParent(); landed.push(f); return false
    })
    for (const f of landed) f.done()
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() }
  }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); this.world?.dispose(); this.renderer.dispose(); this.ui.root.remove() }
}
const IDLE = { steer: 0, throttle: 0, brake: 0 }
