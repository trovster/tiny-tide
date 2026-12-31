import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { fights } from './faces.mjs'
import { modules } from './harness.mjs'

const { server, result: [f] } = await modules(['sea/Fleet'])
after(() => server.close())
const PAINT = 0x3f7fc1, boats = { delivery: f.delivery(), ferry: f.ferry(), raft: f.raft(), trawler: f.trawler(PAINT), speedboat: f.speedboat(PAINT), yacht: f.yacht(PAINT), 'rowing boat': f.moored(0, PAINT), 'day boat': f.moored(1, PAINT), 'moored yacht': f.moored(2, PAINT) }

for (const [name, b] of Object.entries(boats)) test(`nothing flickers on the ${name}`, () => assert.deepEqual(fights(b.geometry()), []))
