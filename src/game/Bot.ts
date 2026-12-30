import type { Drive } from '../sea/Hull'
import { Pilot } from '../sea/Pilot'
import { BY } from './Isles'
import { far } from '../sea/Sea'
import type { Round } from './Round'

/** Plays a shift: see Pilot.ts. */
export class Bot {
  private pilot: Pilot
  private round: Round
  private by = 0
  constructor(round: Round) { this.round = round; this.pilot = new Pilot(round.land) }
  input(dt: number): Drive {
    const { target, boat, onboard, towing, traffic, kind } = this.round, heavy = towing ? kind === 'ferry' ? 3.2 : 1.6 : 1
    if (target.kind !== 'berth') this.by = 0
    else if (far(boat, BY[0]) < 12) this.by = 1
    return this.pilot.steer(boat, target.kind === 'berth' ? BY[this.by] : target, dt, {
      room: towing && kind === 'ferry' ? 7 : 4.6, cruise: towing ? kind === 'ferry' ? 4.6 : 5.6 : 9.6 - onboard * 0.35, stop: target.kind !== 'parcel' && !(target.kind === 'berth'),
      others: traffic.movers, heavy,
    })
  }
}
