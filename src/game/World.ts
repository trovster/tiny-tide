import { Group } from 'three'
import type { Mesh } from 'three'
import { beam, Buoys, dispose, Flags, Gulls, words } from '../sea/Effects'
import { moored, model } from '../sea/Fleet'
import type { Land } from '../sea/Land'
import type { Mood } from '../sea/Light'
import { boulder, CREAM, DARK, GLASS, Ground, house, jetty, Kit, RED, scatter, sheep, WHITE, WOOD, YELLOW } from '../sea/Scenery'
import type { Colour } from '../sea/Shapes'
import { ahead, far } from '../sea/Sea'
import type { Point, Sea } from '../sea/Sea'
import { Batch, shade, snow } from '../sea/Shapes'
import { Foam, Water } from '../sea/Water'
import { FLATS, JETTIES, MOORED, PIER, STAMPS } from './Isles'

const LAMP: Point = { x: 243, z: 149 }, TENTS = [0xe5772e, 0x4fb0c9, 0xffbe3d, 0x74b98a, 0xe98a7a, 0xa883e0]
const HOUSES: [x: number, z: number, y: number, ry: number][] = [
  // Mullet: a street along the front, and some more behind.
  [104, 156, 1.8, 0.2], [96, 161, 1.8, 0.1], [88, 158, 1.8, 0], [108, 168, 1.8, 0.4], [97, 171, 1.8, 0], [101, 186, 1.5, 0.1], [92, 184, 1.5, 0], [90, 194, 1.5, 0], [99, 207, 1.5, 0.1], [89, 205, 1.5, 0], [104, 219, 1.6, 0.2], [94, 218, 1.6, 0], [102, 239, 1.6, 0], [92, 236, 1.6, 0], [84, 227, 1.6, 0],
  [340, 176, 1.6, 0], [170, 274, 1.8, 0.2], [180, 281, 1.8, 0], [241, 278, 1.8, -0.1], [232, 267, 1.8, 0.1], [72, 65, 2.4, 0.2], [336, 58, 7.5, 0.3],
]
/** Where people have walked: from the jetties to the doors. */
const PATHS = [
  [[208, 252], [208, 262]], [[208, 256], [180, 270]], [[208, 256], [236, 268]], [[111, 197], [96, 197], [94, 165], [104, 160]], [[96, 197], [96, 228], [113, 234]], [[166, 76], [152, 66], [112, 68], [74, 68]], [[227, 152], [243, 152]], [[304, 86], [306, 74], [318, 66], [334, 62]], [[315, 178], [340, 180], [358, 176]], [[336, 224], [352, 244]],
].map(line => line.map(([x, z]) => ({ x, z })))
const NAMES: [string, number, number, number][] = [['STAMPSAY', 34, 216, 317], ['MULLET', 30, 78, 111], ['EWIST', 26, 112, 18], ['LAMPAY', 22, 246, 176], ['EGGSAY', 28, 326, 17], ['CAMP COLL', 34, 356, 210]]

/** The islands, the sea and everything on them that doesn't earn a living. */
export class World {
  readonly root = new Group()
  private water: Water
  private foam: Foam
  private kit = new Kit()
  private buoys: Buoys
  private flags = new Flags()
  private gulls = new Gulls([{ x: 150, z: 232 }, { x: 320, z: 70 }, { x: 240, z: 160 }, { x: 208, z: 236 }, { x: 180, z: 90 }])
  private beam: Mesh
  private moored = MOORED.map(m => ({ ...m, mesh: model(moored(m.look, m.colour)) }))
  private flock: { mesh: Group; x: number; z: number; r: number; a: number }[] = []
  /** The yard at the sorting office: cardboard for most of the year, and then presents and a tree. */
  private yard = model(stacks(false)); private festive = model(stacks(true)).add(fir(208, 258))
  constructor(land: Land, sea: Sea) {
    const { kit } = this, ground = new Ground(land, FLATS, PATHS)
    this.water = new Water(land); this.foam = new Foam(sea.wakes); this.buoys = new Buoys(land.posts); this.beam = beam(LAMP)
    HOUSES.forEach(([x, z, y, ry]) => house(kit, x, z, y, ry))
    office(kit); church(kit, 66, 226, 5); shops(kit); farm(kit); lighthouse(kit); eggsay(kit); camp(kit)
    for (const j of JETTIES) { jetty(kit, j, j.length, 3.6, j.colour); const p = ahead(j, j.length - 2.4, 1.7); this.flags.add(p.x, 6.4, p.z, j.colour) }
    jetty(kit, PIER, PIER.length, 4.8); const end = ahead(PIER, PIER.length - 1); kit.solid.put(end, PIER.yaw).box(0xb48a5c, 13, 0.16, 2.2, { y: 1.06, z: 1 }).box(WHITE, 0.3, 1.4, 0.3, { x: 5.8, y: 1.1, z: 1.4 }).box(WHITE, 0.3, 1.4, 0.3, { x: -5.8, y: 1.1, z: 1.4 })
    for (const o of land.posts) if (o.kind === 'rock') { boulder(kit, o.x, o.z, 0, o.r * 0.95); boulder(kit, o.x + o.r * 0.6, o.z + o.r * 0.5, -0.2, o.r * 0.5) }
    const keep = [...HOUSES.map(([x, z]) => ({ x, z, r: 5.5 })), ...FLATS.slice(0, 1).map(f => ({ ...f, r: 14 })), { ...FLATS[8], r: 21 }, { x: 150, z: 60, r: 12 }, { x: 66, z: 226, r: 11 }, { x: 243, z: 149, r: 8 }, { x: 98, z: 196, r: 14 }, { x: 358, z: 172, r: 11 }, { x: 352, z: 246, r: 12 }, { x: 98, z: 228, r: 10 }]
    scatter(kit, land, ground, 1500, (x, z) => !keep.some(k => Math.hypot(k.x - x, k.z - z) < k.r) && !PATHS.some(line => line.some((b, i) => i && near({ x, z }, line[i - 1], b) < 2.6)) && !JETTIES.some(j => far(j, { x, z }) < 5))
    for (let i = 0; i < 16; i++) { const m = model(sheepAt()), x = 100 + (i * 37 % 26), z = 58 + (i * 23 % 17); m.position.set(x, ground.height(x, z), z); m.rotation.y = i * 2.1; this.flock.push({ mesh: m, x, z, r: 0.6 + i % 3 * 0.5, a: i }) }
    this.moored.forEach(m => m.mesh.position.set(m.x, 0, m.z))
    this.root.add(this.water.root, this.foam.mesh, ...ground.meshes(), kit.root(), this.buoys.root, this.flags.root, this.gulls.mesh, this.gulls.shadows, this.beam, this.yard, this.festive, ...this.moored.map(m => m.mesh), ...this.flock.map(f => f.mesh))
    void document.fonts.load('italic 900 100px Barlow').then(() => this.root.add(...NAMES.map(([text, w, x, z]) => words(text, '#ffffff', w, x, z, { opacity: 0.5 })), words('SORTING OFFICE', '#fff6e4', 11, 208, 271.2, { y: 8.2 })))
  }
  mood(m: Mood, christmas: boolean) {
    snow.value = christmas ? 1 : 0; this.yard.visible = !christmas; this.festive.visible = christmas
    this.water.mood(m.deep, m.shallow, m.glint, m.foam, m.shade); this.foam.mood(m.foam); this.kit.mood(m.leaves, m.glow); this.buoys.mood(m.glow); this.beam.visible = m.glow > 0.5
  }
  update(dt: number, sea: Sea) {
    const { time } = sea
    this.water.update(sea); this.foam.update(time); this.buoys.update(dt, sea); this.flags.update(time); this.gulls.update(time, dt); this.beam.rotation.y = time * 0.62
    this.moored.forEach(({ mesh, x, z, yaw }, i) => { const e = 1.6, y = sea.height(x, z); mesh.position.y = y; mesh.rotation.set((sea.height(x, z + e) - sea.height(x, z - e)) / -4, yaw + Math.sin(time * 0.25 + i) * 0.05, (sea.height(x + e, z) - sea.height(x - e, z)) / 3 + Math.sin(time * 1.1 + i * 2.3) * 0.03) })
    this.flock.forEach(f => { const t = time * 0.12 + f.a; f.mesh.position.x = f.x + Math.cos(t) * f.r; f.mesh.position.z = f.z + Math.sin(t) * f.r; f.mesh.rotation.y = -t; f.mesh.rotation.x = Math.max(0, Math.sin(time * 0.7 + f.a * 3)) * 0.1 })
  }
  dispose() { this.root.removeFromParent(); dispose(this.root) }
}
const near = (p: Point, a: Point, b: Point) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t) }
const sheepAt = () => { const b = new Batch(); sheep(b, {}, 1.25); return b }

/** A present, the same as in Tiny Tarmac: green paper, two thin red bands, and a bow across them. */
export function gift(b: Batch, w: number, h: number, { x = 0, y = 0, z = 0 } = {}) {
  const t = w * 0.12, k = w * Math.SQRT1_2, ry = Math.PI / 4, dark = shade(RED, 0.8)
  b.box(0x14713c, w, h, w, { x, y, z }).box(0xc22a22, t, h + 0.03, w + 0.03, { x, y, z }).box(0xc22a22, w + 0.03, h + 0.025, t, { x, y, z })
  for (const s of [-1, 1]) b.cone(RED, w * 0.17, w * 0.36, { x: x + s * k * 0.36, y: y + h + w * 0.07, z: z - s * k * 0.36, rz: s * Math.PI / 2, ry, sx: 0.5 }, 7).box(dark, w * 0.09, 0.05, w * 0.34, { x: x + k * (0.18 + s * 0.1), y: y + h, z: z + k * (0.18 - s * 0.1), ry: ry + s * 0.5 })
  b.blob(dark, w * 0.08, { x, y: y + h + w * 0.08, z })
}
/** What waits in the yard, on the side by the jetty: parcels, or presents at Christmas. */
function stacks(present: boolean) {
  const b = new Batch()
  for (let i = 0; i < 13; i++) {
    const c = JETTIES[1 + i % 5].colour
    b.offset = { x: 197 + i % 5 * 1.8 + (i > 8 ? 14 : 0), y: 1.6, z: 260.5 + Math.floor(i / 5) * 1.7, ry: i * 0.4 }
    if (present) gift(b, 1.3, 1.1); else b.box(0xc79a62, 1.3, 1.1, 1.3).box(c, 1.32, 1.12, 0.36).box(c, 0.36, 1.12, 1.32)
  }
  return b
}
/** The sorting office: red roof, a yard full of parcels, and the biggest pillar box in the islands. */
function office(kit: Kit) {
  const y = 1.5, at = { x: 208, z: 268 }, b = kit.solid.put(at, 0, y), c = kit.clean.put(at, 0, y), g = kit.glass.put(at, 0, y)
  b.box(0xb9b0a2, 28, 0.3, 19, { y: -0.2, z: -1 }).box(CREAM, 18, 5, 8.6, { z: 1.4 }).gable(0xb8332a, CREAM, 18.6, 3, 9.8, { y: 5, z: 1.4 }).box(CREAM, 6, 6.4, 1, { z: 5.6 }).gable(0xb8332a, CREAM, 1.6, 1.6, 6.6, { y: 6.4, z: 5.4, ry: Math.PI / 2 })
  c.box(RED, 13, 1.5, 0.3, { y: 5.8, z: 6.2, rx: -0.3 })
  for (const x of [-7, -4.4, 4.4, 7]) { b.box(WHITE, 1.8, 1.7, 0.14, { x, y: 1.6, z: 5.7 }); g.box(0x5f8494, 1.5, 1.4, 0.2, { x, y: 1.75, z: 5.7 }) }
  b.box(0x7c1f1a, 2.6, 3, 0.2, { y: 0, z: 6.12 })
  const p = kit.clean.put(STAMPS, 0, y)
  p.cylinder(DARK, 1.5, 0.6, {}, 18).cylinder(RED, 1.35, 5, { y: 0.6 }, 18).cylinder(shade(RED, 0.8), 1.6, 0.4, { y: 5.6 }, 18).cylinder(RED, 1.6, 0.6, { y: 6 }, 18, 0.7).box(DARK, 1.5, 0.3, 0.3, { y: 4.5, z: 1.25 }).box(CREAM, 0.9, 1.1, 0.2, { y: 2.8, z: 1.28 })
}
function church(kit: Kit, x: number, z: number, y: number) {
  const b = kit.solid.put({ x, z }, 0, y), g = kit.glass.put({ x, z }, 0, y), stone = 0xc9bfae, slate = 0x6b7280
  b.box(stone, 12, 5, 6.4, { x: 3, y: -1 }).gable(slate, stone, 12.4, 3, 7.2, { x: 3, y: 4 }).box(shade(stone, 1.06), 4.4, 9, 4.4, { x: -5.2, y: -1 }).box(shade(stone, 0.85), 4.8, 0.4, 4.8, { x: -5.2, y: 8 }).cone(slate, 3, 5, { x: -5.2, y: 8.4, ry: Math.PI / 4 }, 4).box(YELLOW, 0.12, 1.1, 0.12, { x: -5.2, y: 13.3 }).box(YELLOW, 0.7, 0.12, 0.12, { x: -5.2, y: 13.9 })
  for (let i = 0; i < 4; i++) g.box(0x7f9fd0, 0.9, 2, 0.12, { x: -1.6 + i * 2.8, y: 1.2, z: 3.2 })
  b.cylinder(CREAM, 0.9, 0.1, { x: -5.2, y: 5.8, z: 2.15, rx: Math.PI / 2 }, 14).box(DARK, 0.1, 0.6, 0.1, { x: -5.2, y: 5.8, z: 2.28 })
}
/** Striped awnings along the front at Mullet. */
function shops(kit: Kit) {
  ;([[107, 183, 0x3f9fd8], [107, 212, 0xe5772e], [105, 229, 0x6fbf5a]] as const).forEach(([x, z, c]) => {
    const b = kit.solid.put({ x, z }, Math.PI / 2, 1.5), g = kit.glass.put({ x, z }, Math.PI / 2, 1.5)
    b.box(0xf6d9a0, 7, 3.4, 4.6, { y: -0.4 }).box(0x5f6d7c, 7.4, 0.3, 5, { y: 3 })
    for (let i = 0; i < 7; i++) b.box(i % 2 ? WHITE : c, 1, 0.12, 1.9, { x: -3 + i, y: 2.3, z: 3, rx: 0.4 })
    g.box(0x5f8494, 4.4, 1.3, 0.2, { x: -0.8, y: 0.8, z: 2.3 }); b.box(c, 1.1, 2.1, 0.2, { x: 2.5, y: 0, z: 2.3 })
    for (let i = 0; i < 4; i++) b.box(0xb98a57, 0.9, 0.5, 0.7, { x: -2.6 + i * 1.1, y: 0, z: 3.4 }).blob([0xe5772e, 0x74b98a, 0xdf3b30, YELLOW][i], 0.36, { x: -2.6 + i * 1.1, y: 0.6, z: 3.4 })
  })
}
function farm(kit: Kit) {
  const { rand } = kit
  const b = kit.solid.put({ x: 150, z: 56 }, 0.15, 1.9), g = kit.glass.put({ x: 150, z: 56 }, 0.15, 1.9) // the barn
  b.box(0xb04436, 11, 4.4, 7, { y: -0.6 }).gable(0x7c4a3a, 0xb04436, 11.6, 3, 8.2, { y: 3.8 }).box(WHITE, 3.4, 3.2, 0.2, { z: 3.5 }).box(0x7c2c22, 2.9, 2.8, 0.24, { z: 3.52 }).box(WHITE, 0.24, 3.8, 0.26, { z: 3.54, rz: 0.82 }).box(WHITE, 0.24, 3.8, 0.26, { z: 3.54, rz: -0.82 })
  g.box(0x5f8494, 1.2, 1.2, 0.2, { x: 4, y: 1.6, z: 3.5 })
  for (let i = 0; i < 7; i++) kit.solid.put({ x: 137 + (i % 4) * 2.3, z: 68 + (i % 2) * 1.6 }, rand(), 2).cylinder(0xe0bb5c, 0.95, 1.5, { x: -0.75, y: 0.95, rz: -Math.PI / 2 }, 12).cylinder(0xc99f45, 0.55, 1.54, { x: -0.77, y: 0.95, rz: -Math.PI / 2 }, 10)
  // A dry stone wall round the field, with a gate.
  for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2, x = 112 + Math.cos(a) * 19, z = 66 + Math.sin(a) * 13.5; if (i > 0 && i < 4) continue; kit.solid.put({ x, z }, -Math.atan2(Math.cos(a) * 13.5, -Math.sin(a) * 19), 2.1).box(shade(0xa9a59c, 0.88 + rand() * 0.2), 2.5, 1, 0.6) }
  // The fold by the jetty, where the lost sheep belongs.
  for (let i = 0; i < 9; i++) kit.solid.put({ x: 158 + i * 1.5, z: 70.5 - i * 0.55 }, 0.35, 1).box(WHITE, 0.2, 1.5, 0.2).box(WHITE, 1.6, 0.16, 0.1, { x: 0.7, y: 0.6 }).box(WHITE, 1.6, 0.16, 0.1, { x: 0.7, y: 1.1 })
}
function lighthouse(kit: Kit) {
  const y = 2.6, b = kit.solid.put(LAMP, 0, y), c = kit.clean.put(LAMP, 0, y), g = kit.glass.put(LAMP, 0, y), R = [2.5, 2.28, 2.06, 1.84, 1.62, 1.42]
  b.cylinder(0xb9b3a8, 3.4, 1.8, { y: -0.8 }, 16)
  for (let i = 0; i < 5; i++) c.cylinder(i % 2 ? 0xf6f1e4 : 0xd23b30, R[i], 2.4, { y: 1 + i * 2.4 }, 16, R[i + 1])
  for (const h of [2.4, 7, 9.6]) g.box(GLASS, 0.6, 0.9, 0.3, { y: h, z: 2.45 - h * 0.1 })
  b.cylinder(DARK, 2.1, 0.24, { y: 13 }, 16).cylinder(0x3b4048, 2.1, 0.08, { y: 13.8 }, 16, 2.1).cylinder(0xd23b30, 1.5, 1.2, { y: 14.8 }, 12, 0.2); g.cylinder(0xffe7b0, 1.05, 1.7, { y: 13.2 }, 10)
  b.box(0xf2ead8, 5, 2.6, 4, { x: 6, y: -0.2, z: 1 }).gable(0xb5614a, 0xf2ead8, 5.4, 1.4, 4.8, { x: 6, y: 2.4, z: 1 }).box(0x2f6f9f, 0.8, 1.8, 0.1, { x: 6.8, y: -0.2, z: 3.02 }); g.box(0x5f8494, 1, 0.9, 0.1, { x: 5, y: 0.8, z: 3.02 })
}
/** Puffins, and a hide to watch them from. */
function eggsay(kit: Kit) {
  const { rand } = kit
  for (let i = 0; i < 34; i++) {
    const a = rand() * Math.PI * 1.1 + 0.2, r = 0.62 + rand() * 0.2, x = 322 + Math.cos(a) * 52 * r, z = 64 + Math.sin(a) * 32 * r, b = kit.solid.put({ x, z }, rand() * 6, 4 + rand() * 1.2)
    b.blob(DARK, 0.42, { y: 0.5, sy: 1.25 }).blob(WHITE, 0.36, { y: 0.45, z: 0.14, sy: 1.15 }).blob(WHITE, 0.26, { y: 1.12, z: 0.06 }).blob(DARK, 0.25, { y: 1.2, z: -0.08 }).cone(0xf07a22, 0.13, 0.34, { y: 1.08, z: 0.26, rx: Math.PI / 2 }, 6)
  }
  kit.solid.put({ x: 306, z: 74 }, 0, 2.4).box(WOOD, 4.6, 2.4, 3.4, { y: -0.4 }).box(0x7f9452, 5, 0.3, 3.8, { y: 2, rx: 0.12 }).box(DARK, 3.6, 0.4, 0.1, { y: 1.1, z: 1.7 })
}
/** Tents, bunting and a fire. */
function camp(kit: Kit) {
  const tent = (x: number, z: number, y: number, c: Colour, ry: number) => kit.solid.put({ x, z }, ry, y).gable(c, shade(c, 0.8), 4.4, 2.5, 3.6).box(shade(c, 1.15), 4.5, 0.1, 0.3, { y: 2.45 }).box(CREAM, 0.06, 1.7, 1.1, { x: 2.19 })
  TENTS.forEach((c, i) => { const a = i / 6 * Math.PI * 2; tent(358 + Math.cos(a) * 7.5, 172 + Math.sin(a) * 6, 2.2, c, -a) }); TENTS.slice(0, 4).forEach((c, i) => tent(343 + i * 6, 241 + (i % 2) * 7, 2.4, c, i * 0.7))
  for (const [x, z] of [[358, 172], [352, 252]]) { const b = kit.solid.put({ x, z }, 0, 2.3); for (let i = 0; i < 8; i++) b.blob(0x8d8a84, 0.3, { x: Math.cos(i * 0.785) * 0.9, z: Math.sin(i * 0.785) * 0.9 }, 0); kit.glass.put({ x, z }, 0, 2.3).cone(0xffa03c, 0.55, 1.5, {}, 6).cone(0xffd75e, 0.32, 1.1, { x: 0.2 }, 5); for (let i = 0; i < 4; i++) b.cylinder(0x8a6a48, 0.24, 2, { x: Math.cos(i * 1.57) * 2.3, y: 0.2, z: Math.sin(i * 1.57) * 2.3 - 1, rx: Math.PI / 2 }, 7) }
  const h = kit.solid.put({ x: 330, z: 178 }, 0, 1.6) // canoes on a rack
  ;[RED, 0x4fb0c9, YELLOW].forEach((c, i) => h.blob(c, 0.5, { x: 0, y: 0.6 + i * 0.7, z: 0, sz: 4.4 }))
  h.box(WOOD, 0.2, 2.6, 0.2, { x: 0.7, z: 1 }).box(WOOD, 0.2, 2.6, 0.2, { x: 0.7, z: -1 })
}
function fir(x: number, z: number) {
  const b = new Batch(), g = new Group()
  b.offset = { x, y: 1.5, z }
  b.cylinder(0x6b4a32, 0.5, 2).box(RED, 2, 1, 2)
  for (let i = 0; i < 5; i++) b.cone(shade(0x2f7d4a, 0.85 + i * 0.09), 3.6 - i * 0.62, 3, { y: 1.4 + i * 1.7, ry: i }, 9)
  for (let i = 0; i < 38; i++) { const t = i / 38, r = 3.3 * (1 - t) + 0.25, a = i * 2.4; b.blob([RED, YELLOW, 0x4fb0c9, WHITE][i % 4], 0.24, { x: Math.cos(a) * r, y: 2 + t * 8, z: Math.sin(a) * r }) }
  b.blob(YELLOW, 0.6, { y: 11.4 }, 0)
  g.add(b.mesh()); return g
}
