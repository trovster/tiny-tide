![Tiny Tide: Mind the buoy. A red boat piled with parcels leaves a wake past a buoy, on its way to a jetty.](public/assets/img/og-image.jpg)

# Tiny Tide

> **Mind the buoy.**

[![Play Tiny Tide](play-the-game.svg)](https://tiny-tide.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tide/)

A little red boat is the only delivery service for six small islands. It takes parcels between the jetties, tows the ferry when it finds the sandbank, and brings home a sheep that has gone to sea on a raft. What it doesn't have is brakes. Let go and it drifts, so go astern to stop, and start sooner than you think.

Follow the arrow: it says where to go next and how far it is. Stop inside the ring. There are three kinds of job.

- **Parcels.** Five come aboard at the sorting office, stacked as high as they go. The colours match the jetties, and you can take them in any order. Every parcel makes the boat sit lower, slower to get going and slower to turn.
- **The ferry.** It is aground. Back up to take a line, go full ahead until it comes off the sand, then tow it home and lay it alongside the pier at Mullet. It weighs a great deal more than you do, and carries on when you stop.
- **The sheep.** It is on a raft, and it isn't good at it. Tow it back to its flock on Ewist slowly. Throw it about and it falls in, and you have to wait for it to climb back.

Three things rock the boat: the swell, turning hard, and the wakes of everyone else out there. Lean too far and the top parcel goes overboard. It floats, so go back for it. A wake does most harm from the side, so turn towards it.

A nudge does no harm, but a knock goes on the bill: lobster pots are £20, a jetty £50, a buoy £250, a boat £400 and the ferry £500.

There are three stars a shift: finish it, beat the bot's time, and mind the buoys. There are five shifts, and finishing one opens the next.

| Shift | Jobs |
| --- | --- |
| First Post | Parcels, first thing in the morning |
| Ferry Tale | The ferry, then parcels |
| Ewe Turn | Parcels, then the sheep, at sunset |
| Night Mail | Parcels, then the ferry, by the light of the buoys and the lighthouse |
| Christmas | Presents, the sheep and more presents, in the snow |

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Pads, bottom left (or a thumbstick, in the pause menu) |
| Ahead / astern | ↑ ↓ or W S | Pads, bottom right |
| Horn | H | Tap the sea |
| Lamp on or off | L | – |
| Reset to clear water | R | Button |
| Pause / mute | P or Escape / M | Buttons |

It plays on iPhones, iPads and desktops, and works offline once it has loaded.

## Development

Use Node 24 (`.nvmrc`).

```sh
npm ci
npm run dev          # http://localhost:5173/
npm test             # the islands, the boat, the wakes, the jobs, the traffic, and the bot on every shift
npm run build        # type check and production build
node tests/play.mjs  # the bot works every shift and reports its time
```

`?unlock` opens every shift, `?shift=3` starts one, and `?touch=1` shows the touch controls on a desktop.

Three.js, TypeScript and Vite; every model is built in code. The simulation draws nothing, so the tests replay whole shifts:

- `src/sea/` is the sea and everything that any boat needs: `Sea.ts` has the swell and the wakes, `Hull.ts` a boat, what it bumps into and the tow rope, `Land.ts` the islands and the way round them, and `Pilot.ts` steers for the bot. The rest of the folder draws it, plays the sounds and reads the controls. Tiny Tide 2 and 3 started from the same files.
- `src/game/Isles.ts` is the map: the shape of each island, the jetties, buoys, rocks and moorings.
- `src/game/Round.ts` has the shifts and the rules, `Traffic.ts` everyone else, and `Bot.ts` the skipper who sets the times to beat and plays behind the title.
- `src/game/World.ts` builds what stands on the islands.

Which parcels go where comes from each shift's `seed`. After changing a seed or the map, run `node tests/play.mjs` and set the shift's `par` a little above the bot's time.

A push to `main` tests, builds and deploys the game to GitHub Pages. See `docs/artwork.md` to draw the icons, logo and social card again.

## Credits

[Barlow](https://github.com/jpt/barlow) (SIL Open Font License) and [Hugeicons](https://hugeicons.com) (MIT License).
