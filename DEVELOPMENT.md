# F1 Racing Game + Earth B&B town — Development Notes

Status: **v0.13.0**. A 3D browser game: Grand Prix racing (realistic and crazy modes), an open-world town you start in
(shops, homes, an Aetherfall fight arena, a stadium, four sport arenas), a phone with messaging/takeout/Earth B&B/sports/career apps,
accounts and saves, and a shared world server. Everything is TypeScript with a custom WebGL2 renderer and pure-TS physics.

## Run it

```
npm install          # dev dependencies only (esbuild, typescript, tsx, playwright-core)
npm start            # http://localhost:8083 (bundles on each request); the /ws relay and /world server are part of it
npm run build        # typecheck + production bundle in dist/
npm test             # unit tests (tsx --test tests/*.test.ts)
npm run e2e          # race lobby, driving, pit stops, series (real Chrome, software WebGL)
npm run e2e:mp       # two Chrome windows: room codes, shared mods, remote cars, results
npm run e2e:watch    # the classic Watch mode: grandstand, bets, vendor shift, home editor
npm run e2e:world    # shared world server: channels, phone numbers, visiting homes
npm run e2e:social   # messaging, friends, visiting
npm run e2e:town     # walking the town, shops, realty, doors
npm run e2e:auth     # accounts, sign-in on another device, save files
npm run e2e:bnb      # Earth B&B hosting and renting
npm run e2e:arena    # Aetherfall: lobby, fights, results
npm run e2e:chat     # phone chat, group chats, bots
npm run e2e:sports   # Sports Center app, odds, parlays, TV channel
npm run e2e:venues   # sport arenas in the town: watch live, play each sport
```

URL switches (used by tests): `?lobby` opens the race setup screen instead of the town, `?autostart` starts a race directly,
`?localworld` forces the offline local world, `?scale=0.5` lowers the resolution.

## How the game starts

The game opens in the **town** (`Game` calls `watch.openTown()`). Esc in a race returns to the town. The race setup screen
(circuit, laps, bots, rooms) is reached from the stadium or with `?lobby`. The classic Watch menu (grandstand, takeout)
is still there (`WatchMode.openMenu()`). New players start with $300 and **no home**: buy one at the realty office.

## Systems

- **Racing** (`src/physics`, `src/game`, `src/ai`, `src/tracks`): per-wheel tyre model, damage, pit stops, 4 circuits, bots, championships, spectating.
  Online rooms of 2-4 players use `scripts/rooms.mjs` and `scripts/relay.mjs` (client-authoritative, see v0.7 below).
- **Town + Watch** (`src/watch`): walker, shops (hunger/energy needs affect grip), properties with furniture editor, Earth B&B hosting/renting,
  takeout, Live TV Ticket (Sports Center on TVs and the phone), Ad-Free Pass, unskippable video ads (`src/ui/adPlayer.ts`).
- **Shared world server** (`src/server`, `scripts/world.mjs`, WebSocket `/world`): race channels with betting, commentary,
  phone numbers and addresses, texting, friends, group chats (iMessage-style), scripted persona bots (`src/server/bots.ts`, not an LLM unless
  a `brainHook` is plugged in), accounts and server-side save copies (`src/server/social.ts`), Aetherfall arena rooms (`src/arena/room.ts`).
  If the server is unreachable the **offline local world** (`WorldClient.useLocal`) provides channels and a local phone.
- **Aetherfall arena** (`src/arena`): melee/ranged arena combat with weapons, armour, emotes, tiers. Rings are gated by arena form (see Careers).
- **Sports** (`src/sports`): a deterministic shared league (`league.ts`: seasons, 14 rounds, 3-minute games, odds, bets/parlays settled against the league clock).
  Each sport has a playable engine (`playBasketball/Soccer/Football/Baseball.ts`) used two ways: **you play it** in the arena (P key, prizes $300-$400), or
  **bots play it live** (`live.ts`): the same engines run with bots on both teams and a `fate` function from the league decides how many points each side may score
  at any moment, so everyone sees the same score and the same game. Rules in the engines: basketball dunks/blocks/fouls/free throws/shot clock;
  soccer fouls/cards/free kicks/penalties/throw-ins/corners/goal kicks; football FG/XP/punts/kickoffs/fumbles/flags/4th-down choice;
  baseball pitch types/HBP/errors/steals/fielders. Scores are scaled down (about 34 basketball points, 9 football, 3 baseball innings) so bots can play at real speed.
  `scene.ts` choreography is the fallback for finished games. The same live engine feeds the arenas (`venueMode.ts`), the TV channel and the phone canvas (`sportsViz.ts`).
- **Careers** (`src/watch/career.ts`, phone *Career* app): racing and arena careers with 15 teams in three divisions. You start as a Division 3 free agent.
  Contracts pay a salary per event plus win/podium bonuses, run a set number of events and can be bought out (35% of the remaining salary). Form rating moves with results;
  40 unlocks Division 2 teams, 70 Division 1. Contracted racers face bots of the division's skill and earn division prize multipliers (1x / 1.5x / 2.2x).
  Arena fights pay salary and bonus; the Veterans' Cage needs form 40 and the Champions' Sands 70. Stored in `SaveData.career` (older saves load as rookies).

## Saves and compatibility

`SaveData` (`src/watch/save.ts`, localStorage key `f1game.watch.save.v2`, copied to the server for signed-in accounts) is sanitised on load (`sane`).
New optional fields (like `career`) get defaults, so older saves keep working. A v1 save is migrated.

## Trust model (honest limits)

- **The wallet is client-side.** Money, prizes, salaries, bets and rent payouts are computed in the browser and trusted. A modified client can cheat. Making this server-authoritative is the next big piece of work.
- Sports bets are settled client-side against the shared league clock. Rent payout can double-credit if a player has two connections.
- Racing rooms are client-authoritative (positions, laps).
- Bots chat from scripted personas. The offline fallback world has no other players.
- No human has play-tested the sports engines or the new rules; they are verified by unit tests and browser scripts only.
- Emotes are an emoji bubble plus basic body motion; arena visuals are original simple geometry, ads are generated animations.
- Soccer has no offside; football has no live kick returns.

## Verified

`npx tsc --noEmit`, `npm run build`, the unit tests and all `e2e:*` scripts listed above (software WebGL in the build sandbox, not a real GPU).

# Older notes (kept for reference)

## IMPORTANT deviation from the master prompt

The spec asks for Three.js, Vite and Rapier. The build environment had no network access, so none of
them could be installed or tested. Rather than ship untested code, this version uses:

- **Rendering:** a small dependency-free WebGL2 renderer (`src/engine/`) instead of Three.js.
- **Build/dev server:** esbuild + a tiny Node server (`scripts/`) instead of Vite. `npm start` serves on port 8083.
- **Physics:** the custom vehicle model (`src/physics/`) plus a custom wall-collision resolver. Rapier is not used.

The simulation (`src/physics`, `src/tracks`, `src/input`, `src/vehicles`, `src/cameras`, `src/core`) has no DOM or
renderer imports, so a Three.js port only has to replace `src/engine`, `src/world` and `src/game/game.ts`.

## v0.3 changes

- **Grip:** tyre peak friction raised ~45% (mu 2.55 front / 2.7 rear); brakes strengthened to match (about 5 g at speed).
- **Speed loss:** tyres lose up to 25% grip at 100 m/s (`tireModel.speedLoss`, grows with speed^1.5), so high-speed corners get loose.
- **Wear over time:** per-wheel wear (HUD shows 4 tyre bars). Slow with time, ~4x faster when sliding; a fully worn tyre has 40% less grip.
- **Durability:** wall impacts take durability by impact energy (`src/physics/damage.ts`). Front/rear hits damage the wings (less downforce), corners (less grip, steering pull) and, for hard hits, the engine (less power). At 0% the car is wrecked; press R to respawn and repair.
- **Lobby:** mode (Realistic/Crazy), laps (0 = practice), driver name, circuit/bots (coming) and 10 mods (`src/game/config.ts`). Esc returns to the lobby during a session. `?autostart` skips the lobby (used by e2e).
- Crazy mode = turbo + mega downforce + super grip + nitro (hold Shift) + reduced damage.

## v0.4 changes

- **Bots:** `src/ai/botDriver.ts`. Pedals and steering only (no state changes): looks ahead along the circuit, brakes for curvature using the current tyre condition, overtakes slower cars, never reverses, pits when tyres/damage are bad. Three skill levels. Lobby: 0–11 bots.
- **Race:** `src/game/race.ts` is a renderer-free simulation of a whole session (grid, 4 s countdown with cars held by a parking brake, laps, positions, finish, retirements, pit stops). Unit tests run complete races headless.
- **Circuits:** Prototype, Speedbowl (fast tri-oval), Alpine Pass (38 m elevation, hairpins), Harbour Run (narrow, close barriers). All original layouts. `tests/circuits.test.ts` checks closure, minimum radius, no self-overlap and a straight start/finish.
- **Pit lane:** asphalt strip beside the start straight with 12 boxes (yellow) and garages where there is room. Stop in any box: tyres are replaced (2.4 s) and damage repaired (more damage = longer). Pit speed limit 80 km/h is shown as a warning, not enforced.
- **Crash physics:** car-to-car rigid-body collisions (`src/physics/carCollision.ts`: SAT contact, mass and yaw-inertia impulse, friction) with damage to both cars. The "Ghost cars" mod turns them off. Wrecked bots retire and stay on track as obstacles.
- **HUD:** timing tower, lap/position/lap-time strip, countdown lights, pit-stop timer, results table.
- **Mods** (lobby): super grip, slippery track, turbo, mega downforce, fast/no tyre wear, fragile/unbreakable, nitro, ghost cars. Crazy mode bundles turbo + downforce + grip + nitro.

## v0.5: spectating

- After the player takes the flag, an autopilot cruises the player's car and the camera follows the next car to finish (auto), the driving HUD is hidden and the timing tower stays. Left/Right/Tab switch car, Space returns to auto-follow, 1-4 change camera, Enter opens the results (they also open automatically 2.5 s after the last car finishes).

## v0.6: championship mode

- Lobby "Series" slider (2-8 races) + "Race laps". Starts with a free practice (no bots, no countdown) on the selected circuit; press Enter to start that round's race with your bots; after the results (race table plus championship table, F1 points 25-18-15-12-10-8-6-4-2-1) the button goes to the next circuit's practice. The last round shows final standings. Esc leaves the series. Logic: `src/game/series.ts` (pure, unit-tested); flow: `Game.startSeries/startSeriesPractice/startSeriesRace/resultsClosed`.
- Each practice/race is a fresh `Race`, so tyres and damage reset every session. Standings are kept in memory only (no save between page loads).

## v0.7: online multiplayer (2-4 players, room codes)

**How to play:** the host runs `npm start` (or `npm run preview` for the built game); the relay is part of that server at `ws://<host>:8083/ws`. Player 1 opens the lobby and presses *Create room*; the lobby shows a 5-letter code. Other players open the same address (`http://<host-ip>:8083`, same network or a forwarded port), type the code and press *Join*. Only the host can change the mode, circuit, laps and mods and press Start; guests see the same settings live (their controls are locked). Bots (0-6) work online too (below). The *Series* slider (2-8 races) also works online (below).

**Mods are identical for everyone** by construction, in three layers: (1) the server holds the one room config and sanitises it (`sanitizeConfig`); guests cannot change it; (2) every player is sent the same config in the `start` message; (3) after applying it each client reports a fingerprint of what it *actually applied* (circuit, laps, effective mods, and the real grip/power/downforce/wear/damage scales on the car, `appliedHash`). The server releases the countdown (`ready`) only if all fingerprints match, otherwise it cancels (`abort`).

**Architecture**
- `scripts/rooms.mjs`: room logic, no sockets (create/join/config/start/applied/state/lobby/leave; host hand-over; max 4; version check).
- `scripts/relay.mjs`: dependency-free WebSocket (RFC 6455) endpoint attached to the dev server by `attachRelay(server)`.
- `src/net/protocol.ts` / `client.ts`: message types and a thin WebSocket client.
- `Race` has an optional `NetSetup`: each player index is a grid slot, other players' cars are *remote puppets* (`Racer.remote`).
- Each client simulates **only its own car** and sends its state ~30 Hz (pose, velocity, damage, lap progress, finish time). Puppets are dead-reckoned from the last message and eased towards it.
- Collisions: each client resolves contact between its own car and a puppet, applying impulse and damage to its own car only (the puppet is restored). The other client does the same from its side, so both cars react.
- A race starts frozen ("WAITING FOR PLAYERS"); the countdown begins at `ready`. Leaving to the lobby (Esc) or disconnecting retires that car for the others, so the race can still end. After the results everyone returns to the same room.

**Online championship:** the host sets *Series* and *Start series*. Each practice and race is one server `start` (the host may start the next session while one is still open; the server accepts `session {circuit, laps}` from the host only and validates it). Every client keeps its own identical `Series` from the sessions it receives and records the race result itself, so the championship tables match (checked in e2e). Host Enter in practice starts the race for everybody; after each race only the host's button moves on (guests see "WAITING FOR HOST"). The final results button, Esc or a disconnect-free leave by any player ends the series for everybody (`seriesEnd`). Nobody can join while a championship is running. Limits: if the host disconnects mid-series the new host's UI is not re-synced (use Esc to end); a player who leaves scores nothing afterwards; tested with 2 players only.

**Online bots:** the host's client simulates the bots (real `BotDriver`s, full collisions with the host's car) and sends each bot's state like a player's (`state` with `bot: index`); other clients show them as puppets and collide with them on their own car. Bot count and skill are part of the shared room config and of the applied-settings fingerprint. If the host disconnects the bots stop (retired). Limits: bots react to the host's view of the other players (puppets, slightly delayed), so guests may see bot-vs-bot or bot-vs-other-guest contact that differs a little; max 6 bots online (message rate); only tested with 2 players.

**Limits (not hidden):**
- **Trust-based, client-authoritative:** a modified client can cheat (teleport, ignore damage, fake lap counts). Fine for friends, not for public play.
- Physics is not deterministic across clients; positions of other cars are approximate (dead-reckoning, ~30 Hz, typically within a few metres at speed over a good connection). Contact may feel slightly different on each screen.
- The countdown starts when each client receives `ready`, so start times differ by the network latency between clients and the server.
- Tested here: unit tests, a real-WebSocket integration test, and two Chrome windows on one machine through localhost with a simulated 25 ms delay only in the unit test. **Not tested** over a real network, across different computers, with 3-4 players in a browser, or on a phone.
- No server-side persistence, no spectators, no rejoin after disconnect, no text chat, no public matchmaking. For internet play the host must expose the port (or deploy `scripts/dev.mjs --dist` somewhere with WebSocket support).

## v0.9: strict pit limiter + animation, and Watch mode

**Pit stops.** The pit lane has a hard 80 km/h limit for every car (player and bots): inside the lane the car's throttle is cut, brakes are applied above 97 % of the limit and speed is clamped after each physics step, so it cannot be exceeded even with full throttle (unit-tested). The HUD shows `PIT LIMITER 80 km/h`. During the stop the car is jacked up, the four wheels come off and are carried away/in by crew, and a lollipop man signals stop/go (`src/game/pit.ts` `pitAnimation`, `src/world/pitCrew.ts`). Crew meshes are simple boxes.

**Watch mode** (lobby → *WATCH RACES*). An endless programme of 12-car, all-bot races (3 laps, rotating circuits) with a 25 s grid betting window. Money is saved in `localStorage` (key `f1game.watch.save.v1`).
- *Earning:* race normally (prize money by finishing position, paid on the flag in races with laps), work a 60 s vendor shift at the staff counter in the stands, or win bets.
- *Odds:* computed from running order, gap and remaining distance with a 10 % house margin, updated twice per second; betting closes when the leader starts the last lap; bets are refunded if everyone retires. **All bots have equal pace, so odds reflect position and grid slot only, not driver skill.**
- *Live:* third-person character walks the existing grandstand to a promenade with a burger stall, snack bar (mood), staff counter (vendor job) and betting booth. W/S/A/D, arrows turn, Shift runs, E interact, B bet list.
- *Home:* first-person apartment. Five homes (studio → mansion) and 14 furniture pieces. Tab opens the overhead editor (click to place, click to select/move, R rotate, X store, sell for 60 %, buy homes; furniture is carried over and stashed if it does not fit). A TV must be bought and placed; walk up and press E to cut to the broadcast. TV tiers: Tube (CRT look, low resolution, 2 channels, 1 commentator, basic graphics), HD (4 channels incl. timing wall and pit cam, 2 commentators, timing tower), 4K (6 channels incl. heli cam and telemetry, 3 commentators, full graphics). P opens the phone betting app.
- Commentary is generated from race events by fictional commentators (captions; V toggles browser speech synthesis, **untested by ear**). The phone UI is generic.
- Verified: 161 unit tests (odds, wallet, layout, vendor, commentary, session, walker), `npm run e2e:watch` 36 browser checks (walk, bet + payout flow, food, vendor pay, editor place/move/rotate/store, buy home, TV broadcast and channels, phone bet, persistence).
- **Not verified:** real-GPU frame rate; a human playing it; the bet *win* path in the browser (only unit-tested); commentary voice and audio.
- Limits: no NPC crowd interaction beyond scenery, no multiplayer in Watch mode, prize amounts and prices are untuned guesses.

## Controls

| Key | Action |
|---|---|
| W / Up | Throttle |
| S / Down | Brake (reverse when stopped) |
| A / D, Left / Right | Steer |
| E / Q | Shift up / down (manual gearbox) |
| T | Toggle automatic / manual gearbox |
| C or 1–4 | Camera: chase, cockpit, hood, TV |
| R | Recover car to track; Shift+R back to start |
| P | Pause; M mute; H hide help |

Gamepad and steering-wheel input modules exist but have **not** been tested on hardware.

## Architecture

- `src/core` math, fixed-step loop, seeded random.
- `src/physics` tyre model (combined slip, friction ellipse, load sensitivity), vehicle (per-wheel load, weight transfer,
  aero, differential, gearbox), surfaces, wall collision.
- `src/tracks` spline track with arc-length progress, offset and surface lookup; `circuits/prototype.ts` is the test circuit.
- `src/input` keyboard, gamepad, wheel, manager.
- `src/cameras` chase / cockpit / hood / TV rig.
- `src/engine` mat4, mesh builder, WebGL2 renderer.
- `src/world` circuit, scenery, sky and car meshes.
- `src/game` game loop (fixed 1/120 s step, interpolated rendering). `src/ui` HUD. `src/audio` procedural engine sound.
- `scripts/` build, dev server, browser e2e test. `tests/` unit tests.

Coordinates: x/y ground plane, z up, heading counter-clockwise. Wheel order FL, FR, RL, RR.

## What was verified

- `tsc --noEmit`, `npm run build` succeed.
- 161 unit tests pass (tyres, wear, damage, vehicle, track, circuits, wall and car collisions, bots, whole races on every circuit, pit stops, input, cameras, loop, matrices, mesh winding).
- 65 browser checks pass (lobby, circuit preview, 8-car race start, pit stop, plus all earlier driving checks) in real Chrome (software WebGL) on both `npm start` (port 8083) and the built `dist/` bundle:
  rendering, keyboard driving, steering, braking, gears, wall contact, camera switching, recover, no console errors.
- Measured: 0–100 km/h about 3.1 s, top speed about 320 km/h, scripted lap about 53 s without wall hits.
- Bugs found by testing and fixed: reverse engaging while sliding, reverse stuck on gravel, spins from over-large
  steering lock at speed, auto-shift on wheelspin, terrain normals not normalised.

## Known issues / not verified

- **Steering lock** is limited by available grip at speed. This is an input-range mapping, not a stability assist,
  but it is a judgement call against the "no assists" rule. Review it.
- Frame rate was only measured on software GL (about 10 fps); real GPU performance is untested.
- Engine audio is only tested for construction and no errors, not by ear.
- Gamepad / wheel untested on hardware. No human driving-feel evaluation yet.
- No skid marks or tyre smoke; damage is not shown visually on the cars (only in the HUD and handling).
- Bots are tuned by simulation only; no human has raced against them. Pack racing in tight places (first corners) can still cause crashes.
- Nitro is player-only. Bots do not use nitro.
- Multiplayer limits: see v0.7 above (trust-based, no rejoin, untested over a real network).
- Wall collisions are simplified corner impulses.
- Replays, weather, qualifying, car upgrades/setup: not started.

## Next

1. Milestone 2 per the master prompt.
2. Optional Three.js port isolated to `src/engine`, `src/world`, `src/game/game.ts`; optional Rapier for non-car bodies.
3. Tune handling with real-player feedback.

## Phase 2 — jobs (in progress)

Architecture (reusable for every industry):
- `src/jobs/sim.ts`: fixed-step (1/60 s) pure sims behind a `JobSim` interface, a registry (`registerJob`), 5-channel ternary `JobInput`, run-length recordings, `replay()`.
- `src/jobs/forklift.ts`: CONSTRUCTION — material yard forklift. Pallets are lifted because the forks are physically under them; loads spill if the mast is up and you drive/turn hard; crashes, stabs and crushed pallets are mistakes. Time limit 150 s.
- `src/jobs/mower.ts`: LANDSCAPING — ride-on mower on a real grid of grass cells; blades toggle with Space; flower beds, sprinklers, trees and a pond are obstacles/mistakes. `src/jobs/catalog.ts` lists jobs per industry. View in `src/watch/jobMower.ts`.
- `src/jobs/baggage.ts`: AIRLINE/AIRPORT — baggage tug with a really articulated towed cart (hitch latches physically, cart swings, jack-knife), speed limit, stands A/B/C beside aircraft. View in `src/watch/jobBaggage.ts`. New job views implement `JobView` (jobMode.ts).
- `src/jobs/kitchen.ts`: RESTAURANT — on foot, one item in your hands: crates, knife taps on the board, grill that really cooks/burns, plate built at the pass, tickets with patience, tables. View `src/watch/jobKitchen.ts`.
- `src/watch/jobMode.ts`: `JobClient` (3D drawing, key→input, recording, HUD). Entered from town buildings with `kind: 'job'` (Harbor Construction).
- Server (`Social.jobStart/jobFinish`): the server picks the seed, replays the recorded inputs through the same sim and credits `Account.earnings` (existing payout path) from ITS result; refuses runs faster than real time, caps pay per hour, keeps `Account.jobs` stats. Same code runs in the offline local world.
- Honest limits: a script could press keys (we replay inputs, we cannot tell a bot from a person); floating-point differences between engines could change a borderline replay (the server's result is the one that counts); only four jobs exist so far (forklift, lawn mowing, baggage tug, line cook).
- Tests: `tests/jobs.test.ts`, `tests/jobsServer.test.ts` (with a key-pressing bot in `tests/forkliftBot.ts`), `npm run e2e:jobs`.

### Housing, backyards and privacy (Phase 2)
- 13 backyard objects in `FURNITURE` (`outdoor: true`): swimming pool, hot tub, outdoor kitchen, grill, vegetable garden, basketball court, tennis court, playground, patio, fire pit, shed, garage, patio set. `canPlace` puts them only on plot land outside rooms (`fitsInYard`); indoor furniture stays indoors. The yard is walkable (`onPlot`) and has a sky. Visuals are simple built shapes; the courts/pool are decor, not playable.
- Privacy (server-authoritative, `Social.canEnter`): Public / Friends only / Private / Invite only per home, plus a friends list and per-home invites by phone number. Enforced on `visit` and on joining `home:` places; changing it evicts people who no longer qualify; non-public homes are hidden from the directory and B&B listings. Controls: phone → Earth B&B → Host tab. Tests: `tests/privacy.test.ts`, `npm run e2e:yards`.
- Limits: the world server trusts the client's furniture positions (it only validates kinds), a visitor's yard is the owner's saved plan, and there is no gameplay yet on the courts or pool.

### All twenty industries (v0.13)
Two shared engines carry the sixteen new jobs; each job is data (floor plan or map) plus a few rules, and each has its own workplace in the work district behind the second row of houses (y −92..−82, a path runs along its doors).
- `src/jobs/station.ts` + `stationJobs.ts` — CARRY-AND-PROCESS (on foot, one item in your hands): supermarket, hotel, hospital, school, automotive, electrical, plumbing, media/TV studio, entertainment (amusement-park concessions). Supplies hand out items; machines either run by themselves (and spoil if left in) or need tool-key taps; benches combine parts into a product; requests arrive at the places that asked, with patience; wrong things, spoiled things, dropping on the floor and customers giving up cost points. View: `src/watch/jobStation.ts`.
- `src/jobs/drive.ts` + `driveJobs.ts` — DRIVE-AND-WORK (a vehicle with momentum, lateral slip and collisions with buildings, rocks, trees, traffic, pedestrians, boats): delivery van, city bus, refuse truck, fire engine, police car, tractor, fishing boat. Shifts are lists of stops (stop and hold, hold in range, or keep moving along a strip), with prerequisites, deadlines (late = half, or "gets worse" for fires), moving targets (suspects), speed limits. View: `src/watch/jobDrive.ts`.
- Tests: `tests/jobs2.test.ts` — every request can be built from scratch with the supplies and machines; every stop can be worked; real keyboard-style driving finishes a van's depot stop and a whole tractor shift. `npm run e2e:jobs` opens all sixteen workplaces.
- Honest limits: these are compact versions of each industry (a ward, a garage, a bus route), not full simulations; the nine on-foot jobs share rules and differ in layout, items and chains; the vehicle jobs share one vehicle model; the "solvable" tests place the worker or vehicle at each step, so they prove the rules and chains work, not that a person finds them easy; the construction crane, airline flights between airports, player-owned businesses, schedules, uniforms and shared doors/containers are still not built. The server credits pay by replaying the recording through the same sim, like before.

### Threads & Treads: clothing and shoe store (v0.13)
- `src/watch/wardrobe.ts`: 10 hair styles, 10 tops, 7 bottoms, 12 hats, 6 glasses, 8 skin tones, 24 colours, and 26 shoes whose `speed` multiplies how fast you walk and run (0.95 flip-flops … 1.5 winged sandals). `src/watch/avatarLook.ts` draws a person from a look in standing, sitting and lying poses (every shoe has its own shape).
- The store (town building `threads`, panel `store`) is a fitting room: a side panel with a Shoe department and clothing tabs; things you do not own are tried on for free (you turn slowly so you can see yourself), BUY & WEAR charges your wallet once, the look and what you own are saved in your save (`wardrobe`, `look`). You can only wear what you own.
- Other players see your clothes: your look code rides along with your position (`lk`) and the server validates it against the catalog.
- Limits: speed shoes work in the open world only (walk/run in town, yards and homes); jobs and sports use their own movement. Walking speed is decided by the client (the world server does not check movement speed), and ownership is checked by your own save (like the emote shop), so a modified client could wear anything; the server only checks a look is made of real catalog items.

## v0.13.1 — the living town (server-persistent)

- **Career panel & uniforms**: the server sends a `career` message (level, xp, pay, hired) on hello and after each shift; the job panel shows it. Each of the 20 jobs has a uniform applied to your avatar while on shift (`src/watch/uniforms.ts`).
- **Harbor Tower**: forklift pallets delivered in verified shifts (max 8/shift) raise a shared tower (4 pallets per floor, 20 floors, then a new tower). State lives in `src/server/town.ts` and is saved with the accounts.
- **Real deliveries**: delivery shifts route to four real player homes (chosen by the shift seed); the home owners get a "SwiftPost" text.
- **Player-owned businesses**: buy a workplace (max 3 per player), set hiring on/off and an owner-funded worker bonus (0/10/20/30%), deposit/withdraw funds. The owner earns 15% of each worker's replay-verified pay, and the town pays a contract reward after 5 qualifying shifts.
- Tests: `tests/livingTown.test.ts`.

### Honest limits
- Business purchase price and fund deposits are deducted by the client wallet (same trust model as homes); the server refunds on refusal.
- Owner profit share is minted by the town, not taken from the worker's pay.
- The server replays recordings but cannot tell bots from people.
- Not built yet: construction crane job, flights between airports, shift schedules, training/qualifications beyond the interview, shared doors/containers.

## v0.14.0 — hands-on tasks (several different tasks per workplace)

A workplace can now offer several tasks. The job id stays the same (so one career ladder per job); the server hands out a seed whose remainder picks the task (`seedForVariant`, `variantOf` in `src/jobs/sim.ts`), the job panel has one START button per task and the replay runs the same task. Counter versions were kept as "Supply run" tasks, nothing was removed.

New mechanics (pure deterministic sims, one shared 3D view `src/watch/jobMini.ts`):
- **Rhythm** (`miniRhythm.ts`): CPR (hospital), live camera cuts (media), fountain show (entertainment).
- **Torque wrench** (`miniTorque.ts`): wheel nuts in a star pattern, hold and release in the green band (automotive).
- **Walk-to-answer** (`miniPads.ts`): triage (hospital), maths lesson and spelling bee (school).
- **Sweeping** (`miniSweep.ts`): suite vacuuming with a filling bag and noise-sensitive guests (hotel); spill mopping with wet-floor signs and slipping shoppers (supermarket).
- **Wire drawing** (`miniWire.ts`): circuit boards with water hazards and a wire budget (electrical).
Tests: `tests/mini.test.ts` plays every task with a bot (keys only), checks idling fails and that the server replay gives the same score; `scripts/e2e-jobs.mjs` opens every task in the browser.

Second batch (the driving workplaces also got on-foot tasks; the driving shift stays as "On the road"): fire **Hose team** (`miniAim.ts`, aim and tank), fishing **Reel in** (`miniReel.ts`, line tension), police **Speed trap** (`miniRadar.ts`, radar reaction), waste **Sorting line** (rhythm engine), farming **Hand harvest** (sweep engine), delivery **Parcel sorting** and transit **Ticket desk** (walk-to-answer engine).

Honest limits: delivery, transit, and the other driving shifts themselves still work by driving and holding Space, and a few tasks share one engine with a different theme (rhythm: media/entertainment/CPR/sorting; walk-to-answer: school/triage/parcels/fares; sweeping: hotel/supermarket/farming); the rhythm/pads/sweep games reuse an engine across jobs (themes differ, the core mechanic is shared); shift schedules and training courses are not built; replay cannot tell a bot from a person.

## v0.14.1 — boxing and the Jobs & Stocks tab

- **Boxing replaces the Aetherfall duel.** Same fight engine, but everyone fights with boxing gloves: three styles (balanced, heavyweight, speed; 1/2/3 switch), no armour, no shield. Moves: jab-cross-hook, haymaker, uppercut, guard/parry. The arena is a blue-canvas ring with ropes. Bouts are Amateur Bout / Club Fight / Pro Circuit / Title Fight, the building is the BOXING GYM and the sports career teams are boxing clubs. Internal ids (`arena`, `rookie`, `colosseum`) are unchanged so old saves load; an old saved weapon becomes plain gloves.
- **Phone "Jobs & Stocks"** (was Career): *Jobs* lists all 20 jobs with level, pay rate and experience; *Stock market* has eight stocks with charts, buy/sell with a 0.5% fee; *Sports* keeps the racing and boxing contracts.
- Stock prices (`src/watch/stocks.ts`) are a pure function of the shared clock (new price every 15 s), so everyone sees the same market. Honest limits: holdings and cash live in the client save like other purchases (not server-checked); prices are not driven by what players do in the town.
- Tests: `tests/stocks.test.ts`, `npm run e2e:stocks`.

## v0.15.0 — touchscreen mode and realistic boxing

- **Touch mode** (`src/ui/touch.ts`): an on-screen stick (W/A/S/D, 8 directions with hysteresis), big E and Space buttons, F, Q, ◀ ▶ (turn), a ⋯ drawer (punch, C, V, R, G, X, Tab, Enter, Shift, 1-3), Menu (Esc) and phone buttons. It turns touches into real KeyboardEvents on the window, so every mode works unchanged (driving, walking, jobs, boxing). It turns on by itself on touch devices (`pointer: coarse`), or with `?touch=1`; the 👆 button at the bottom switches it on/off and remembers. Limits: the stick is digital (no analogue speed or gyro steering); boxing is buttons (punch/haymaker/block/dodge), not swipe gestures. `npm run e2e:touch`.
- **Boxing is a bout, not a brawl** (`src/arena/boxing.ts`): 3 rounds of 90 s with a bell and an 8 s rest (stamina and health come back a little); running out of health is a **knockdown** with an 8 s standing count (the boxer on the canvas can't be hit, everyone else is frozen, he gets up with partial health); **three knockdowns is a TKO**; otherwise **judges' scorecards** (10-point-must: 10-9 for the round winner by damage landed, -1 per knockdown) decide, ties are draws. HUD shows round, clock, count and scorecard.
- **Boxer bodies** (`src/arena/boxer.ts`): bare torso, trunks, bent knees; both arms are bent (shoulder-elbow-glove) and always end in gloves: guard by the chin, hands to the face when blocking, the punching arm reaches to where the simulation says the fist is (so what you see is what hits), lean back when hurt, flat on the canvas when down. Honest limit: still blocky figures with no legs animation beyond a bob, and no clinching, head/body targeting or punch-specific camera.
- J = jab/cross/hook on a keyboard too (the touch button uses it).

## v0.16.0 — the city (stage 1 of the life-sim overhaul)

- **Roads** (`src/watch/city.ts`): 12 wide (14-22 m) curving roads from Catmull-Rom splines, with pavements, kerbs, lane lines (amber doubles on the avenues, none through junctions), lamps and street trees. Not a grid: Grand Avenue, Central Boulevard, Stadium Drive, Industrial Way, Maple Lane, Cedar Crescent and five connectors. `npx tsx scripts/cityMap.ts out.svg` draws the plan.
- **Buildings stand along the roads facing the street** (`lay()` walks along a road and pushes each building back until every corner clears the pavement): 66 buildings. All 20 workplaces, the stadium, boxing gym, venues, shops, realty and clothing store were kept (same ids), and 35 new shop fronts were added (restaurants, bank, pharmacy, cinema, library, gym, ...) plus 5 apartment blocks. The new `place` buildings only show "Coming soon" until the next stage adds their interiors.
- **Houses look like their plan**: `buildHouse` draws the walls, windows and front door of the real floor plan (the same one you walk around inside, via `buildHomeShell`), turned so the front door faces the street, with a pitched roof, chimney, steps and path. Honest limit: other players see the plan the property type starts with, not rooms the owner added later.
- **Apartments are buildings**: studios and flats live in apartment blocks (8 units each). The block's door opens a lobby intercom listing the units; your own opens your home, others let you visit. Houses stand on plots sized to the type (cabin S, loft/house M, mansion L); the server picks the first free plot that fits (`lotFits`). Old saves keep a lot only if it still fits.
- Pedestrians now stroll along the pavements (they stay on the road they started on and turn back at the ends).
- Tests: town layout test (roads bend, nothing on a road, every property type has a plot, 30+ flats), the e2e scripts now use `devGoto(id)` instead of hard-coded coordinates. `npm run e2e:city` takes sightseeing screenshots.

## v0.17.0 — interiors: every building has an inside

- **Property exteriors follow the owner's plan**: the lot list sent by the server now carries each home's current plan plus a version hash, and the client rebuilds the outside with the same `buildHouse` function whenever it changes (add a room and everyone sees it).
- **Interiors** (`places.ts` data and rules, `placeLayout.ts` geometry, `placeScene.ts` drawing, `placeMode.ts` the client, state `'place'`). Five room flows reused by ~40 buildings with their own menus, colours and staff:
  - *quick counters* (burger, pizza, diner, bakery, café, tacos, pita, noodles, ice cream, wings): talk to the cashier, pick items, pay, watch the cooks work and put the dishes on a tray, collect at the pickup, eat at a table (or on the way out).
  - *sit-down* (Trattoria, steakhouse, sushi, curry house): the host seats you at once or quotes a wait (busy at mealtimes, deterministic from the game clock), you can reserve a table (saved, half an hour before to an hour after), a waiter takes the order by course (drinks, starters, mains, desserts), the kitchen fires courses in order, the waiter carries them, you eat, then ask for the bill and tip 0/10/15/20 % (the waiter reacts and tips affect mood). You cannot walk out without paying.
  - *retail* (grocery, pharmacy, books, florist, electronics, hardware, toys, thrift, jewellers, pets): pick goods off real shelves (E), pay at the till, the clerk bags it.
  - *services*: barber and salon (a haircut/colour really changes your look), gym (treadmill workout), laundromat (wash and come back), library (read), cinema (film), bank (statement and market-movers advisor), post office.
  - *front desks* for the workplaces, clothes store, estate agent, sports center and apartment lobbies: a person at a counter who opens the panels the game already had.
- Game clock (`gameClock.ts`): one real minute is one game hour, so opening hours, mealtime rushes and waits follow the wall clock (a place is closed at night).
- Honest limits: interiors are client-side (nobody else sees you inside); goods from shops are used up at once (mood/energy), there is no inventory; wait times are real seconds; guests are ambient decoration, not simulated customers who take your table in a queue order.
- Tests: `tests/places.test.ts` (reachability of every counter, seat and shelf from the door, every building has an interior, waits and reservations, bills); `npm run e2e:places` (orders a burger and watches it made, a full sit-down dinner with tip, a booking, shop, haircut, bank, job desk). Older e2e scripts use `?directdoors` to open the plain panels.

## v0.18.0 — Delivery and TV news

- **Deliver app** (phone, 🛵): every restaurant, takeaway and the grocery that is open delivers to your home. Needs a home with an address. You pay up front (items + fee by distance + courier tip). Timeline is real seconds: cooking → on the way → arrived (`src/watch/delivery.ts`, `src/ui/deliverApp.ts`). The courier is drawn walking up your path for the last 24 m and stands at the door with the bag; a doorbell toast fires; press E at the door (outside, or just inside at home) to eat. Orders are saved in `wallet.data.deliveries`.
- **News channel** (`news.ts`, `newsScene.ts`): channel on every home TV. Show depends on game hour (Morning Report 5–9, Midday Live 11–14, Evening News 17–20, Late Edition 22–2, otherwise an overnight loop). Stories are built from real data: stock movers, busiest/quietest open restaurant, race phase, weather (deterministic per day), people near you. Studio with two anchors, lower third and ticker.
- Tests: `tests/delivery.test.ts`, `tests/news.test.ts`, `npm run e2e:delivery`, `npm run e2e:news`.
- Honest limits: the news is a rotating script of facts, not live reporting; "people near you" counts only those in your current place; the courier path is straight and only drawn near your door; delivery state is client-side like reservations; the e2e fakes a lot address because addresses come from signed-in accounts.

## v0.19.0 — Tower crane

- New Construction job `crane` (`src/jobs/crane.ts`, view `src/watch/jobCrane.ts`): slew the jib (A/D), run the trolley (W/S), reel the hook (R/F), hook on/release (Space). The hanging load is a real pendulum driven by the trolley's own acceleration (so slewing at a long reach throws it out), with damping. Four coloured loads go to the pad of the same colour; two half-built blocks and the mast are real obstacles; touching down faster than 0.9 m/s, dropping from height, or swinging into a block are mistakes. Server replays the inputs like every other job, and each crane load counts as two pallets for the Harbor Tower.
- Layout is seeded and tested (nothing overlaps, everything is inside jib reach). A scripted careful operator (`tests/craneBot.ts`) completes seeds with no mistakes; `tests/crane.test.ts` has 6 tests; `e2e-jobs` drives the crane through the real UI.
- Honest limits: the camera rides above and behind the trolley (the cab is drawn but you are not looking out of it); loads cannot be stacked or rotated; the cable is drawn as short straight pieces; there is a single wind-free condition.

## v0.20.0 — Airline captain

- New Airline & airport job `flight` (`src/jobs/flight.ts`, view `src/watch/jobFlight.ts`). Fly Harbor Airport → three beacon gates → the next airport's runway and land. Flight model: thrust vs. drag, climbing costs speed, stall below 42/36/30 m/s (flaps up/10°/30°), flap and gear speed limits, banking turns the aircraft (turn rate = g·tan(roll)/v), pitch is a flight-path rate (let go and it holds). Takeoff needs rotate speed; touchdown is judged on gear, sink rate (>2.6 m/s hard, >4 crash), bank, alignment and speed, and landing off the runway or gear-up crashes the aircraft (pay is then a small fraction). Scored on gates, touchdown quality and time. Layouts are seeded: the second gate sits on the extended runway axis so the last leg is a straight line-up.
- Controls: W/S pitch, A/D bank, R/F throttle, Z/X flaps, G gear.
- A scripted captain (`tests/flightBot.ts`, taps keys like a person) flies and lands 8 seeds with no mistakes in ~4 min of the 7 min limit; `tests/flight.test.ts` has 6 tests; `e2e-jobs` takes off through the real UI.
- Honest limits: one aircraft type, no wind or weather, no taxiing to a gate (the flight ends when you stop on the runway), flat ground with no other traffic, no engine failures, the chase camera is fixed.

## v0.21.0 — Shift schedules and qualifications

- `src/jobs/schedule.ts` (pure, shared by client and server). Every workplace has shift hours on the game clock (one real minute = one game hour): forklift 06–18, crane 07–17, airline 05–23, police 18–06, hospital and fire all day, and so on (default 08–20). A shift that **starts** on shift pays +25 % (the server decides from its own clock, the client only shows it); off shift you can still work, without the premium. The foreman's board shows "On shift now / Off shift, starts at …", and the debrief says when the premium was included.
- Qualifications: the crane needs Operator (rung 2) at the forklift job, the airline captain needs Operator at baggage handling. The board shows a 🔒 line with the requirement, the client refuses, and the server refuses too (`Qualification needed: …`). Rungs are the existing employment ladder (interview → trainee → operator → senior → supervisor).
- Tests: `tests/schedule.test.ts` (windows incl. overnight, qualification rules, the server refusing and then allowing a crane, same seed paid higher on shift). `e2e-jobs` checks the lock and the shift line, then practises offline with a faked qualification because the dev server correctly refuses unqualified shifts.
- Honest limits: the premium and the windows follow the server's wall clock (game clock offset only shifts what the client shows); only crane and flight have prerequisites; there is no rota that forces you to attend; no overtime or night differential beyond the shift premium.

## v0.22.0 — The bag (shop goods are no longer consumed on the spot)

- Shop purchases now go in your bag (`src/watch/bag.ts`, saved in `wallet.data.bag`, max 60 items, sanitised on load). Food, drinks and medicine are "use" items: open the 🎒 Bag app on the phone and press Use to eat/take one (mood, fullness, energy move then). Books, toys, jewellery and other goods are keepsakes: a one-time mood lift when bought, then they stay in the bag (Drop to throw away). Full bag: extra goods are left at the shop and you are told.
- Restaurant food, takeaway and delivered meals are still eaten at the counter, table or door as before.
- Tests: `tests/bag.test.ts`; `e2e-places` checks the bought book is in the bag. The older `e2e-watch` expects 4 channels now that the news is on every TV.
- Honest limits: keepsakes do nothing beyond the one-time lift (no home decoration yet); items cannot be given to other players or sold; delivery groceries are still consumed at the door.
- Regression sweep for this block: all older e2e scripts pass (multiplayer 19/19, watch 49/49, auth 8/8, chat, sports 30/30, yards 8/8, town 28/28, store, jobs 107/107, places 72, delivery 10, news 12).

## v0.23.0 — Other players inside shops and restaurants

- Inside a building your place on the world server is `in:<building id>`: players in the same shop or restaurant see each other (avatar with their look, name tag, sitting at the tables), players elsewhere do not. Position is the room-local coordinate; the layout is the same for everyone.
- The staff, the cooks, the queue and the guests are still simulated on each player's own computer, so two players in the same restaurant each see their own waiter; orders, tables, reservations and bills are private. Touch mode gained a Z button for the aircraft flaps.
- Test: `npm run e2e:presence` (two players in one shop see each other, a third in another shop sees nobody, leaving clears it).

## v0.24.0 — cars
- `src/watch/cars.ts`: 8 models (hatch to supercar, one EV), value from miles and condition, used-lot stock (fresh deterministic batch per game day), fuel/charge, wear, crash damage, repair cost, private-sale timing.
- `src/watch/townCar.ts`: bicycle-model town car with collision against buildings/trees, `spawnSpot` for parking.
- `src/watch/motorPanels.ts`: panels and actions for Prestige Motors (new cars, trade-in), Honest Joe's Used Cars (buy, sell to the lot, list privately) and Quick Fix Garage & Fuel (fill, repair, switch car). New building kind `motor`.
- Wallet `garage`/`driving`; E near your parked car gets you in; W/S/A/D, Space handbrake, E out. Car stays parked where left; a car must be within 30 m of a business to be refuelled, repaired, sold or traded in.
- Tests: `tests/cars.test.ts`, `npm run e2e:cars` (27 checks).
- Honest limits: the showrooms are panels, not walk-in interiors; other players do not see your car (they see you slide along); no traffic or pedestrian collisions; fuel/wear use a 25x town scale; cars are saved client-side only; the on-screen help line still says "walk".

## v0.25.0 — the wider world: travel, holidays, moving, commuting
- `src/watch/geo.ts`: 3 continents, 4 countries, 12 cities (Harborview plus 11), distances, routes by mode (trains stay on a continent, ferries join ports, planes join airports), fares and journey times. Each city has three holiday activities.
- `src/watch/travel.ts` (pure): journeys on the game clock, commute passes (12 trips in 14 game days), moving (one-off fee, then rent every game day; broke means you are sent back to Harborview), once-a-day activities and nights away.
- `src/watch/travelPanels.ts`: station, ferry terminal and airport panels in Harborview (new building kind `transit`), and the hub for any other city.
- WatchMode state `away`: a postcard skyline per city (`awayScene.ts`) or moving countryside during a journey. Saved with the wallet (`data.travel`); the game resumes mid-journey.
- Tests: `tests/travel.test.ts` (7), `npm run e2e:travel` (23 checks).
- Honest limits: only Harborview is a real city you can walk around, with jobs, shops, homes and other players. The other cities are destinations: a postcard view and a panel (hotels, activities, a flat to rent), not walkable. You cannot work or own property away from Harborview; commuting means riding in to Harborview. Journey times are compressed so no trip takes more than a few real minutes. The journey is a looping view, not a map. Other players do not see you while you are away. Travel is saved on your device only.

## v0.26.0 — cars shown to others, car sales job
- Your car is sent with your position (`cv: model:colour`, validated on the server) and drawn for other players instead of the walker. Tested in `tests/social.test.ts`.
- New job `carsales` (Car salesperson) at Prestige Motors: "Showroom floor" (match each customer's need and budget to the one car that fits; `carQuestion` is tested to have exactly one fit) and "Valeting" (sweep mode). Dealer panel has a WORK A SHIFT button.

## v0.27.0 — walkable vehicles and city plazas
- `src/watch/scape.ts`: a Scape is walkable data (floors, solids, spots, passengers, staff) plus a mesh builder. Four kinds: train (seating car, dining car with bar and waiter, sleeper car with bunks), ferry (cabins, lounge with snack bar, open deck with chairs, bow), aircraft (lie-flat suites, economy rows, galley, cockpit door), and a plaza for each of the 11 other cities (hotel, café, station, estate agent or your flat, three activity doors, benches, fountain).
- While a journey runs you walk about the vehicle in real time: sit (E), order food (menus, priced by city), lie in a bunk or suite to sleep (energy recovers), talk to the conductor/crew for the journey status, and watch the scenery scroll by the windows. Journeys are now longer (train 300, ferry 120, flight 1000 km per game hour), so they are real minutes.
- Arrival drops you in the destination's plaza; walking up to the hotel/estate agent/activity doors does what the old panel did.
- Tests: `tests/scape.test.ts` (18, includes a flood-fill check that every seat/bed/counter/door can be reached), `npm run e2e:travel` (39 checks).
- Honest limits: the vehicles are single connected rooms with no roof so the camera can follow you; scenery is looping countryside (no real route); other players cannot join you on a journey; staff and passengers are decoration and the only conversations are the conductor/crew/local status lines; plazas are one square each, the buildings are not enterable; menus apply their effect instantly (no waiter animation).

## v0.28.0 — a tiered world of 144 cities, shared vehicles and plazas
- `geo.ts`: 12 handcrafted cities plus 132 generated deterministically (4 continents, 12 countries). Every city has an economy tier 0–5 (Village … Elite enclave) that sets cost of living, job pay (`payMul`) and its plaza size/skyline.
- Progression: tier N cities unlock by net-worth peak (`TIERS[].worth`) and by visiting some tier N−1 cities (`accessError`). Locked cities show as 🔒 rows with the reason. Net worth (money + cars + shares) is sampled once a second into `travel.peak`.
- Station/airport/ferry lists are filtered by region and paged. Each city plaza has a job board (`start:<job>`); shifts there pay at the city's tier. The server gates tiers 3–5 behind lifetime job earnings (`TIER_TRACK`).
- Services leave on the game hour: you board and wait (scenery stands still, "Boarding" tag) so everyone on one service shares a place key `veh:<mode>:<from>-<to>:<depart>`; plazas share `city:<id>`. Players in the same vehicle or plaza see each other walk, sit and lie down (positions use the existing `pos` channel).
- Plazas scale with tier (size, building height, number of doors).
- Tests: `tests/travel.test.ts`, `tests/jobsServer.test.ts` (tier gate), updated `scripts/e2e-travel.mjs` (43 checks), presence e2e 9/9, unit 553.
- Honest limits: shared presence in vehicles/plazas is not covered by an automated two-client test (only the existing presence e2e); the tier on a city shift is client-reported (server only checks lifetime earnings); generated cities share one plaza layout with different activities and sizes, no enterable shops; the world's jobs, car showrooms and interior staff are still per-client; travel state is saved client-side.

## v0.28.1 — plaza shops, shared-presence e2e, grip-limited town car
- Plaza shops (`scape.ts` kind `shop`, `SHOPS`, `shopsFor`): every plaza has a diner and bakery café; tier 2+ adds a bistro, tier 3+ fine dining. Walk in, sit, order at the counter (city-priced menus), leave by the door. Shop interiors are shared places (`city:<id>:<shop>`).
- `scripts/e2e-shared.mjs` (`npm run e2e:shared`): two real clients share a flight and a plaza (7 checks). `e2e-travel` is 47 checks.
- Town car steering: racing-style keyboard steer smoothing, wheel lock limited by grip (~4.5 m/s² sideways) so the car turns on a firm radius at every speed instead of twitching like a walker.
- Honest limits: shops are menus only (no jobs/shopping inside); the car is a kinematic model, not the racing tyre model.

## v0.29.0 — hotels, more shops, ring roads
- Hotel interior (`scape.ts` `hotel()`): lobby sofas, a reception desk (opens the city panel: rooms, activities), and beds along the back wall that only work once you have booked a room during this visit. Plaza hotels are entered through a door like the shops.
- More shops: corner market (all tiers) and boutique (tier 3+) join the diner, café, bistro and fine dining. Each has its own menu.
- Roads: every plaza is ringed by pavement, a two-lane road with centre dashes and zebra crossings, which you can walk out to and cross. Decorative traffic (3 + 2×tier cars) drives round it and holds still if you stand in front of one.
- Tests: scape tests now cover hotels and shops of a sample of cities (the flood fill is slow on big plazas), `e2e-travel` is 52 checks.
- Honest limits: traffic is per-client decoration (not shared, no collisions, cars snap round corners); hotel rooms are one shared bed row, not private rooms; boutique goods are just mood boosts, nothing you keep; Harborview's own hotels/shops/roads are the older hand-built ones.

## v0.29.1 — all 144 cities tested, shops named and priced by tier
- `shopLabel(city, id)`: the same shops everywhere, named by tier ('the Pinecrest roadside diner' … 'the Linaford Gilded Diner', 'Atelier Rue Royale', guesthouse → Royal Resort). Menu prices already follow the city's cost (0.6x–4x).
- The reachability test now flood-fills every plaza, hotel and shop of all 143 other cities (typed-array fill, ~5 s): 850 checks.

## v0.30.0 — game-time phone clock and a day/night cycle
- The phone's status bar, home-screen clock/date and message timestamps now show game time (`PhoneUi.setClock`, 1 real minute = 1 game hour), with the weekday and part of the day.
- `daylight.ts` (pure): sun rises at 6, noon at 12, sets at 18; warm light at the horizon; moonlit nights. `Game.drawSky` draws the dome tinted by the hour (new `tint` draw option), stars, a sun disc and a moon disc moving across the sky. The town and the away plazas/vehicles apply it every frame (`WatchMode.applyDaylight`); shops/hotels and cabins keep a lamp-lit ambient floor. The racing game keeps its fixed daytime sky; indoor places keep their fixed indoor light.
- Tests: `tests/daylight.test.ts` (4), `npm run e2e:time` (7).
- Honest limits: no street lamps or lit windows at night yet (the world is just darker and bluer); the moon has no phases; Harborview's interiors don't show the sky.

## v0.31.0 — shop goods that do something
- `goods.ts`: effects. Hardware store (every city): fuel can (+⅓ tank), repair kit (+30 condition), focus tonic. Corner market: groceries, focus tonic (tire and hunger at half speed), cosy tea (beds rest you 60% faster). Boutique: perfume (mood boosts 50% bigger), scarf and watch (keepsakes that sell back at 70%). Timed effects last 3 game hours (3 real minutes) and stack to 12.
- Shelves put goods in the bag; the Bag app uses (fuel/repair work on the car you drive and refuse when there is no car, a full tank or a perfect car), sells keepsakes back, or drops them. Restaurants (diner, café, bistro, fine dining, train/boat/plane menus) have an "eat here / take away" switch; take-away goes in the bag and can be eaten later.
- Retail shops have shelves and standing shoppers instead of tables. East-side plaza shops are re-spaced so up to 8 fit in every plaza.
- Tests: `tests/goods.test.ts` (7), `e2e-travel` 57 checks (fuel/repair really change your car; take-away fills the bag).
- Honest limits: buffs run on real time, not paused while the game is closed (they expire); no clothes or accessories show on your avatar; goods can't be gifted or traded between players yet; Harborview's older shops keep their old goods.

## v0.32.0 — gifts between players
- Bag app: a **Gift** button on any shop good (anything from a catalog menu) takes a friend's phone number and sends it. The server (`Social.gift`) builds the present from the shop catalog (never from client stats), refuses yourself, bots, strangers and invented items, limits you to one gift every 2 s, caps a recipient's waiting list at 20, and caps resale value. Presents wait in the recipient's **Presents waiting** list (persisted with the account, delivered on sign-in) until they press **Accept**, which moves it into their bag (once only; refused if their bag is full). A refused gift goes back in your bag.
- Tests: two new `tests/social.test.ts` cases (catalog, limits, accept-once, cap, restart); `e2e-shared` now 12 checks including a gift between two real clients.
- Honest limits: the server cannot check that you really owned what you gave (bags are client-saved, same as the rest of your save), so a hacked client could mint gifts; only goods from shop catalogs can be given, not cars, money or furniture; no thank-you or notification beyond a toast and the Bag app list.

## v0.32.1 — lamps and lit windows at night
- `buildTownGlow()`: lamp heads with a pool of light on the pavement, and lit windows (about two thirds of them) on every building's street wall. Drawn unlit and tinted by how dark it is (`daylight.night`), so they fade in at dusk and out at dawn.
- Honest limits: the glow is separate from the baked windows (they don't line up exactly with the shop-front glass); lamps light nothing around them (just a pool on the pavement); plazas away from home and Harborview interiors don't have lit windows yet.

## v0.33.0 — Harborview's motor businesses and terminals are rooms
- The dealership, used-car office, garage, station, ferry terminal and airport terminal are now walkable interiors (`scape.ts` `BLDS`/`building()`): showroom cars on the floor, lifts in the garage, benches with waiting passengers, a kiosk at the terminals, a clerk, and a desk whose **E** opens the same panel as before (cars, jobs, journeys). The door leads back out to the street. Shared presence works in them (place key `city:harborview:bld:<id>`).
- Tests: all six rooms in the all-cities reachability test plus a content test; e2e-cars (27) and e2e-travel (57) updated to walk to the desk.
- Honest limits: the cars in the showroom are boxes you can only look at (you buy from the desk's panel); Harborview's job buildings and shops keep the older hand-built interiors; no night windows in these rooms.

## v0.33.1 — night lighting in plazas and rooms
- City plazas: lit windows on every building's plaza-facing wall, lit shop and door signs, and lamp posts (with pools of light) round the road. Shops, hotels and Harborview's terminals get wall lamps. All drawn from a new `glow` mesh from `scapeMesh`, unlit and tinted by `daylight.night`.
- Honest limits: the lamps light nothing around them; the window pattern is random per building (not tied to what is inside); the plaza pavement is still fairly bright at night.

## v0.34.0 — game consoles play the 3D battle royale
- Two consoles (Pixelbox S $300, Pixelbox X $650) are furniture. A console within 4 m of a TV in the same home hooks up: that TV gets a **Games** channel (`consoles.ts` `hookup`) showing a title card; Enter launches the battle royale in a full-screen frame (`consoleGame.ts`).
- The game is the attached project, unchanged except console mode: source in `games/br-game` (build with `node tools/build.js`, copy `index.html` to `public/br/index.html`). `?console=1` turns on `BR.Progress.consoleMode`: no Fake-Bucks from wins, placements, quests or pass tiers; multiplayer button hidden; "Back to the TV" buttons (postMessage `br-exit`).
- Fake-Bucks are bought with game cash in the phone Store (100 for $250, 500 for $1,100, 1,000 for $2,000). The balance is in your save (`data.fb`); the game gets it by postMessage and reports spends; the host only accepts a LOWER balance, so the game can't mint Fake-Bucks. XP, level, pass tiers and owned skins stay in the game's own localStorage.
- Tests: `tests/consoles.test.ts` (4), `scripts/e2e-console.mjs` (15 checks: channel appears only with a console, card, buying, frame loads, balance sync, no winnings, spending reported, can't raise, back to the TV).
- Honest limits: solo matches with bots only (the game's own multiplayer server isn't connected); the game's XP/skins are per browser, not in your Earth B&B save or visible to other players; `consoleMode` is client-side, so a hacked client could skip it; the screen is a full-screen overlay, not rendered onto the TV model; I didn't play a whole match in the test browser, only loaded the lobby and the progress code.

## v0.34.1 — the controller the character holds
- The console screen is smaller and at the top; under it is a Switch-2-Pro-style pad with two hands (`src/ui/controller.ts` `ControllerView`, SVG). Buttons light up and sink, sticks tilt, thumbs follow the sticks.
- One system for every console game: a game sends `{type:'pad', pad:{btn:[...], ls:[x,y], rs:[x,y]}}` by postMessage and the host draws it (`cleanPad` whitelists button names and clamps sticks). Buttons: A B X Y L R ZL ZR plus minus home capture up down left right lsc rsc.
- Battle royale mapping (`games/br-game/src/pad.js`): shoot ZR, aim ZL, jump B, chest/interact Y, reload X, ability/cancel A, sprint = left-stick click, crouch = right-stick click, build/edit R, material L, weapon wheel and number keys d-pad, inventory d-pad down, map minus, pause plus, WASD left stick, look (mouse or arrow keys) right stick.
- Tests: pad cleaning unit test; e2e-console now 22 checks (layout, ZR on shoot, B on jump, Y on E, left stick tilt) using real mouse and keyboard input in the running game.
- Honest limits: the pad is a drawing driven by the game's own actions (not a real gamepad: a physical controller isn't read); home/capture never light up for the battle royale; the triggers are partly hidden behind the body; the screen is a flat overlay, not on the TV model.

## v0.34.2 — touch the controller to play
- The drawn controller is interactive (pointer events, multi-touch): fingers on buttons press them, dragging inside a stick's circle tilts it. `ControllerView.onInput` -> `consoleGame.ts` posts `{type:'padin', pad}` to the game, whose `pad.js` `applyRemote` turns it into the same inputs as keys and mouse (ZR fire, ZL aim, B jump, Y interact, X reload, A ability, R build, L material, minus map, plus pause, d-pad cycle/inventory, stick clicks sprint/crouch, left stick walks with analog strength, right stick looks).
- e2e-console now 29 checks (touch ZR/B/sticks).
- Honest limits: a desktop mouse that has locked the pointer into the game can't touch the pad until you press Esc (touch screens never lock, so this only affects mouse users); I tested with simulated pointer events, not on a real touch device; the game's own menus (Play, Season) are still tapped directly on the screen.

## v0.35.0 — houses with more floors
- `Property.upper: Level[]` (plan + items per floor above ground). `Wallet.level` (not saved) makes `wallet.plan/items` the floor you are on, so the editor, furniture, TVs and consoles work on every floor. `maxFloors`: studio/flat 1, loft/cabin 2, house 3, mansion 4. `Wallet.addFloor()` costs 85 % of the ground floor's build price, copies the footprint (outside doors become windows) and places a `stairs` on both floors in the same spot. Edits keep upper floors standing on the floor below (`standsOn`).
- Stairs (`stairs` furniture, $1,200): E climbs when the floor above has stairs in the same place; on a middle floor E alternates up/down.
- Exterior: `buildHouse(…, floors)` stacks the walls per storey with a slab between and a higher roof; the server stores `floors` per published home (clamped by type) and sends it in the lot list.
- Tests: `tests/floors.test.ts` (7), `scripts/e2e-floors.mjs` (10 checks incl. the taller house in town).
- Honest limits: visitors see only the ground floor (upper floors are private; no stairs for guests); upper floors can't be bigger than the floor below; no balconies or roof terraces.

## v0.35.1 — console multiplayer, calmer F1 odds
- The battle royale's multiplayer works from the console. Its host (`games/br-game/mp_server.js`) runs as a child process (`mp_child.js`, started by `scripts/brmp.mjs`) so its simulation stays out of the town server's globals. `dev.mjs` forwards `GET /mp-status` and pipes websocket upgrades on `/brws` to it; the game in console mode connects to `/brws`. One shared lobby for everybody on the server. Fake-Bucks still can't be won (console mode).
- F1 betting: `SHARP = 0.08` in `odds.ts` makes the leader a much stronger favourite: with a 20 m gap the leader pays about 2–3×, 60 m ahead about 1.2–1.7× (it was 8–17×). A tight pack is still long odds (about 8×).
- Tests: `scripts/e2e-brmp.mjs` (5 checks: status, probe, two players see each other).
- Honest limits: multiplayer works with `npm start` (dev.mjs); the separate production relay in `src/server/index.ts` doesn't start the battle royale host yet.

## v0.35.2 — ready-built multi-floor properties, F1 odds retuned
- New properties sold with their floors already built: **Townhouse** (2 floors, $24,000, can grow to 3) and **Skyline penthouse tower** (3 floors, $95,000, can grow to 4). `PropertyType.floors`; `buyProperty` stacks the floors (same staircase logic as building one).
- F1 odds: `SHARP = 0.05`, long shots floor at 1e-6 instead of 0. Pole position pre-race pays about 4×; a car 20 m clear pays about 1.6–2×. Updated the old "close to even" test to the new design.

## v0.36.0: districts in every generated city
- `src/watch/district.ts`: one deterministic formula (from the city id and tier) for a district round every generated city's plaza: four avenues, an outer ring road, house lots (suburban) or apartment towers (urban: only tier 4 and 5 cities, about half of them), corner gardens or skyline filler.
- Homes are buyable in any city at list price x the city's cost of living (towers x1.25): suburban lots are cabin/townhouse/house/mansion weighted by tier; towers hold 8 flats, 4 lofts and 2 penthouses. A bought home is a normal Property with `city {id, lot, unit, paid}`; you enter it from its door and leave back onto the street at the door.
- Tests: `tests/district.test.ts`, `scripts/e2e-districts.mjs` (`npm run e2e:districts`).
- Honest limits: city homes are local to your save (not on the server), so others cannot visit them and nobody else can own a unit; a city home is not published as a Harborview address; Harborview itself keeps its handmade streets.
- Found: `geo.ts` `sort(() => r() - 0.5)` consumes the random stream differently between engines, so a browser's list of generated cities can differ from Node's (the browser used in the e2e had `radingstead`, Node had `wexamere`). Not changed here (it would rename cities in existing saves); worth fixing with a fixed shuffle.

## v0.36.1: typing in account fields
- Game keys (WASD, E, F...) no longer get swallowed in text boxes: `isTyping` in `input/keyboard.ts` is checked by the race keyboard and game key handlers, and the phone account inputs stop key events. `npm run e2e:typing` types every game letter into the user name and password. (Not re-run against the old code to confirm it failed before.)

## v0.37.0: every car drivable, garages
- You can get into **any** car you own that is parked near you (nearest wins), not only the last one bought. `npm run e2e:multicar`.
- `src/watch/garage.ts`: a garage (15,000) or a garage with a fuel pump (28,000) is built at the Realty office on a Harborview house that has about 6 m of room beside it (cabins on every lot, most houses on medium and large lots, mansions on large lots; flats never). It stands beside the house, shows from the street for everyone (server `garage` field on homes/lots), has two slots and a door.
- E at the door (outside) raises or lowers it (your own door state is saved; other players always see your door down). Drive in slowly and lined up with a slot: the car locks in, is parked and you are put out at the door. You must have driven in (3 m+). E at a locked car with the door up gets you back in. Door down: nobody can enter and the cars are shut in. A pump garage fills parked cars at 80% of the town pump price (charged to you). Selling the house puts the cars in the street.
- Tests: `tests/garage.test.ts`, `scripts/e2e-garage.mjs` (16 checks, screenshots `e2e-out/garage-*.png`).
- Honest limits: the garage must be built beside the house on its lot (it may reach into the gap between lots); only the owner's door animates, others see it closed; other players do not see your parked cars; no garage for flats or for homes in other cities.
