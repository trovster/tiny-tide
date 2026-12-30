import type { Post, Wall } from '../sea/Hull'
import { Land } from '../sea/Land'
import type { Flat, Isle } from '../sea/Land'
import { ahead } from '../sea/Sea'
import type { Point, Pose } from '../sea/Sea'

export const WIDTH = 432, DEPTH = 330
const E = Math.PI / 2, W = -Math.PI / 2, N = Math.PI, S = 0

export const ISLES: Isle[] = [
  { name: 'Stampsay', hills: 3, shape: [[160, 272], [178, 252], [206, 247], [234, 250], [258, 262], [262, 284], [240, 302], [206, 306], [174, 298]] },
  { name: 'Mullet', hills: 7, shape: [[56, 134], [86, 121], [114, 133], [128, 160], [116, 180], [113, 200], [122, 220], [116, 244], [86, 262], [54, 250], [36, 214], [36, 168]] },
  { name: 'Ewist', hills: 5, shape: [[40, 66], [66, 38], [110, 28], [154, 33], [182, 52], [176, 78], [142, 92], [100, 99], [60, 92]] },
  { name: 'Lampay', kind: 'rock', hills: 2, shape: [[220, 146], [232, 133], [252, 136], [259, 151], [247, 165], [227, 163]] },
  { name: 'Eggsay', kind: 'rock', hills: 9, shape: [[268, 64], [286, 40], [318, 30], [354, 38], [378, 62], [366, 88], [330, 98], [294, 90]] },
  { name: 'Camp Coll', hills: 5, shape: [[308, 180], [322, 158], [350, 149], [380, 158], [392, 182], [370, 199], [334, 201]] },
  { name: 'Wee Coll', hills: 3, shape: [[314, 236], [332, 219], [366, 218], [394, 230], [402, 258], [376, 282], [340, 280], [318, 262]] },
]

/** A jetty: out from (x, z) on the shore, and the colour of its flag and of every parcel that goes there. */
export interface Jetty extends Pose { name: string; colour: number; length: number }
export const RING = 5.4 // radius of the ring to stop in (m)
const jetty = (name: string, colour: number, x: number, z: number, yaw: number, length: number): Jetty => ({ name, colour, x, z, yaw, length })
/** The first is the sorting office, where the parcels come from. */
export const JETTIES: Jetty[] = [
  jetty('Stampsay', 0xdf3b30, 208, 250, N, 17), jetty('Mullet', 0x3f9fd8, 111, 197, E, 20), jetty('Ewist', 0x6fbf5a, 168, 78, Math.PI * 0.28, 19),
  jetty('Lampay', 0xffbe3d, 225, 152, W, 15), jetty('Eggsay', 0xf0805f, 304, 89, S, 18), jetty('Camp Coll', 0xa883e0, 313, 178, W, 17),
]
/** Where to stop, off the end. */
export const ringOf = (j: Jetty) => ahead(j, j.length + 6.4)
export const START: Pose = { x: 208, z: 214, yaw: N }

/** The ferry's own pier, where it lies when nothing has gone wrong, and the sandbank that it finds. */
export const PIER: Pose & { length: number } = { x: 114, z: 234, yaw: E, length: 18 }
export const BERTH: Pose = { ...ahead(PIER, PIER.length + 4.4), yaw: S }
/** Before and past the berth: the way to bring the ferry by, for the bot. */
export const BY: [Point, Point] = [{ x: 147, z: 206 }, { x: 140, z: 266 }]
export const SHOAL: Pose = { x: 276, z: 118, yaw: -2.35 }
/** Where the raft with the sheep on it drifts. */
export const RAFTS: Pose[] = [{ x: 258, z: 206, yaw: 0.6 }, { x: 288, z: 132, yaw: 2 }, { x: 170, z: 226, yaw: -1 }]
/** The big pillar box outside the sorting office. */
export const STAMPS: Point = { x: 220, z: 262 }

const buoy = (x: number, z: number): Post => ({ x, z, r: 1.05, kind: 'buoy', gives: 1.8, down: false, dx: 0, dz: 0, wobble: 0 })
const pots = (x: number, z: number): Post => ({ x, z, r: 0.5, kind: 'pots', gives: 0.6, down: false, dx: 0, dz: 0, wobble: 0 })
const rock = (x: number, z: number, r: number): Post => ({ x, z, r, kind: 'rock', down: false, dx: 0, dz: 0, wobble: 0 })
export const things = (): Post[] => [
  ...([[194, 224], [222, 224], [145, 186], [127, 206], [176, 108], [200, 88], [201, 138], [201, 166], [290, 118], [318, 118], [286, 164], [286, 192], [124, 110], [52, 112], [148, 118], [300, 210], [410, 208], [168, 160], [252, 190], [236, 212], [262, 128], [150, 246], [230, 112], [250, 78], [276, 236]] as const).map(([x, z]) => buoy(x, z)),
  ...([[156, 220], [160, 224], [157, 228], [246, 100], [250, 104], [270, 172], [274, 169], [214, 120], [210, 117], [300, 260], [304, 264]] as const).map(([x, z]) => pots(x, z)),
  ...([[156, 138, 2.6], [161, 142, 1.7], [272, 212, 2.8], [277, 208, 1.8], [184, 190, 2.2], [240, 44, 3], [246, 48, 2], [236, 50, 1.6], [404, 110, 3], [410, 116, 2]] as const).map(([x, z, r]) => rock(x, z, r)),
]
/** Boats on moorings: what they are, their colour, and where. */
export const MOORED: readonly (Pose & { look: number; colour: number })[] = ([
  [0, 0xe5772e, 130, 176, 0.4], [1, 0x3f7fc1, 137, 168, 0.1], [2, 0x3f8f86, 122, 264, 1.9], [0, 0x74b98a, 236, 238, -0.6], [2, 0xc4552e, 250, 246, 0.9], [1, 0x74b98a, 302, 156, 0.7], [0, 0xd8b048, 298, 198, -0.4], [2, 0x2b3f63, 290, 76, 2.6], [1, 0xc4552e, 58, 104, 1.4], [0, 0x4fb0c9, 192, 66, 0.2],
] as const).map(([look, colour, x, z, yaw]) => ({ look, colour, x, z, yaw }))
const HALF = [2, 2.9, 3.7]

/** Somewhere flat for a building to stand. */
export const FLATS: Flat[] = [
  { x: 208, z: 266, r: 15, y: 1.5 }, { x: 236, z: 272, r: 10, y: 1.8 }, { x: 178, z: 276, r: 9, y: 1.8 },
  { x: 98, z: 196, r: 15, y: 1.5 }, { x: 100, z: 164, r: 14, y: 1.8 }, { x: 98, z: 228, r: 15, y: 1.6 }, { x: 66, z: 226, r: 8, y: 5 },
  { x: 150, z: 60, r: 13, y: 1.9 }, { x: 112, z: 66, r: 20, y: 2.4 }, { x: 72, z: 66, r: 14, y: 2.4 },
  { x: 243, z: 149, r: 9, y: 2.6 },
  { x: 306, z: 76, r: 7, y: 2.4 }, { x: 336, z: 60, r: 10, y: 7.5 },
  { x: 330, z: 178, r: 9, y: 1.6 }, { x: 358, z: 172, r: 12, y: 2.2 }, { x: 352, z: 244, r: 11, y: 2.4 },
]

/** The islands, ready to sail round. */
export function islands() {
  const deck = (p: Pose, length: number, r: number, kind: string): Wall => { const b = ahead(p, length - r); return { x0: p.x, z0: p.z, x1: b.x, z1: b.z, r, kind } }
  return new Land(ISLES, WIDTH, DEPTH, [
    ...JETTIES.map(j => deck(j, j.length, 1.8, 'jetty')), deck(PIER, PIER.length, 2.4, 'jetty'),
    ...MOORED.map(({ look, x, z, yaw }): Wall => { const p = { x, z, yaw }, a = ahead(p, -HALF[look] + 0.9), b = ahead(p, HALF[look] - 0.9); return { x0: a.x, z0: a.z, x1: b.x, z1: b.z, r: 1, kind: 'boat' } }),
  ], things())
}
