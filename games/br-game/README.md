# 3D Battle Royale (playable foundation)

## Run locally (offline, nothing to install but Node 14+)
    npm start          # or: node server.js   -> http://localhost:8080/ (opens your browser)
You can also just open `index.html` directly (everything is inlined, no server needed).
Rebuild after editing `src/`: `npm run build` (writes index.html and index.dev.html).

## Tests
    npm test           # terrain, world/physics, and a full 30-combatant headless bot match
    NODE_PATH=$(npm root -g) node tools/t_browser.js   # needs `playwright`: loads the game in headless Chromium
    NODE_PATH=$(npm root -g) node tools/t_play.js      # plays Play->bus->jump->glide->land through the real UI

## Google Apps Script deployment
1. `npm run gas` generates `apps-script/` (Code.gs, appsscript.json, Index.html, js_*.html modules).
2. script.google.com -> New project. Enable "Show appsscript.json" (Project Settings) and paste appsscript.json.
3. Add Code.gs content, then create one HTML file per file in `apps-script/` with the SAME names (without .html in the dialog), e.g. `Index`, `js_three`, `js_util`...
4. Deploy -> New deployment -> Web app -> Execute as: Me, Access: Anyone -> Deploy; open the URL.
Pointer lock can be blocked inside Apps Script's iframe; the game then falls back to "cursor steering" automatically (Settings > Mouse mode).

## Controls
WASD move, Shift sprint, Space jump/glide, Ctrl or C crouch, Sprint+Crouch slide, LMB fire, RMB aim, R reload, E pick up/open,
1-9 hotbar (weapons equip, heals/mobility items use), Q pickaxe, wheel cycles weapons, Tab or I inventory (drag to rearrange, right-click/G drop), +/- camera zoom, V swap shoulder, M map, Esc pause, arrows look.

Building: B toggles build mode (1 Wall, 2 Floor, 3 Ramp, T cycles Wood/Brick/Metal, LMB places, 10 mats each). Harvest mats with the pickaxe on trees, rocks, crates, barrels and building walls (also on the practice island). Pieces have material health (wood 150, brick 300, metal 500) and **build up** from 10% to full over a few seconds (they show pale blue while building and look charred as they take damage). Aim at a piece to see its health bar. Weapons do different structure damage (shotgun/sniper best, SMG worst); the pickaxe does 50. Placement reach is 6 m and **snaps to connect**: if the spot you aim at would float or be too far, the game picks the nearest valid connecting cell, so ramp-up skybases work without aiming at the ground. Pieces that lose their link to a ground-level piece collapse. **G** edits the piece you aim at: click the 3x3 tiles to carve, R resets, Enter/LMB confirms (presets for door, window, arch). Mobility items have several charges. Bots adapt to your win record behind the scenes (no numbers are shown).
Mantle: press Space while moving into a window sill, low wall, crate or ledge (up to ~1.7 m) to vault/climb it.
Glider: Space opens it in freefall, Space again closes it (when high enough) so you can dive; in a match, Space while falling off a cliff/launch opens it again.
Practice island: you start with 5 guns and unlimited ammo; damage works but health is infinite (nobody can be eliminated); guns are removed when the bus leaves.

Mobility items (found as floor loot and in chests): Dash Drink (+35% speed 25s), Moon Potion (low gravity, no fall damage 20s), Launch Pad (placed; launches whoever steps on it), Grapple Hook (6 charges, pulls you to where you aim; Space cancels).

## Layout
src/ (util, config, terrain, physics, world, pois = engine; inventory, loot, weapons, player, storm, bots, game = simulation;
input, camera, audio, render, hud, main = browser), vendor/three.min.js (r149), tools/ (build, tests).

## Known limits
All weapons are hitscan with visual tracers. Building is architecture-only (collision/structure add-remove API and hooks exist).
The `treeDensity` graphics setting is unused. Anti-aliasing changes apply on reload.


## Multiplayer (same network)

Run `node server.js --lan` (or `npm run lan`) on one computer. It prints addresses like `http://192.168.1.20:8080/`; everyone on the same Wi-Fi/LAN opens that address (the host can use `http://localhost:8080/`), presses **Multiplayer**, enters a name and joins. The first person in the room is the host and presses **Start match**. Humans take the first fighters, bots fill the rest of the 30 slots, and the match is the normal staging island -> bus -> drop -> storm flow.

- The server (`mp_server.js`, a dependency-free WebSocket implementation) runs the full simulation at 60 Hz; browsers only send input (~30 Hz) and render the snapshots (~30 Hz) they get back, interpolating other players.
- Everything is server-authoritative: weapons, damage, building, loot, chests, inventory moves and pickups.
- If a player disconnects mid-match their fighter keeps playing as a bot. Joining a match that is already running is not possible; wait for the lobby.
- The Multiplayer button only appears when the page is served by `server.js` over http. It is hidden for `index.html` opened from disk and for the Apps Script deployment, which cannot hold a WebSocket open.
- There is no client-side prediction: on a LAN the added input delay is a few tens of milliseconds, but over a slow connection controls will feel laggy. Internet play needs the server reachable from outside (port forwarding or a host you control).

### Duos, Trios, Squads, reboot cards and vans

In the lobby the host picks Solo / Duos / Trios / Squads (Squads = 4 players, so 32 fighters; the rest are 30). Click a team box to join it; empty slots are filled with bots. No friendly fire. When a teammate is eliminated they drop a **reboot card** (90 s). Walk over it to pick it up, then stand near a **Reboot Van** (9 are placed around the island, shown on the map, 8 s cooldown) for 4 s. They return with 100 health, a pistol and some ammo. While waiting you spectate your team. If the whole team dies, or the card expires, you are out. Team modes are multiplayer only. Bots are real teammates: they stick with a human partner, land near them, back them up when they're hit, pick up reboot cards (human or bot) and drive them to a van. Humans can reboot downed bot teammates the same way.

Tests: `npm test` includes `t_mp.js` (real server and WebSocket clients) and `t_window.js` (mantling through generated windows). `tools/t_teamui.js` plays a Duos match in two browsers (lobby, down, card, van reboot, team wipe); `tools/t_mpui.js` drives two headless browsers through lobby -> match.


## Season: TITAN RISING (battle pass, XP, quests, fake-bucks, skins)

Press **Season** in the lobby. Everything is free and stored in your browser (localStorage); there is no real-money anything.

- **XP** comes from survival time, eliminations, chests, building, harvesting, damage, rebooting teammates and placement (top 20 / top 10 / top 5 / Victory Royale). 600 XP = 1 of 40 tiers.
- **Fake-Bucks (FB)** are earned by winning (200), placing top 5/10/20, finishing quests and some pass tiers. The premium pass costs 950 FB; skins can be bought with FB in the Shop.
- **Quests:** 3 daily and 2 weekly quests, each with XP and FB rewards.
- **Skins (original characters):** Tempest Warden, Weaver, Aegis Pilot and Lord Vexar are on the premium track; Ranger and Ember are free. Equip them in the Locker. Your skin is visible to you; in multiplayer other players currently see default colours.
- Progress is per browser; clearing site data resets it.


### Power items (season)

All original designs. Controls: **E** calls the maul, **F** is the ability key, LMB/RMB fire the wielded power. Number keys or Q put a power away.

- **Tempest Maul** - win 3 matches in a row and you are *Worthy*. Press **E** in a match and the maul flies to you for the rest of the game. LMB lightning (40 dmg, chains to 2 nearby enemies), RMB ground smash (area damage, 450 to buildings), F surge (fast flight dash). No fall damage while you hold it. Press E again to recall it.
- **Web Gloves** - floor and chest pickup (30 charges). Select them, then: on the ground LMB zips you up to the nearest high point and vaults you onto it; in the air LMB swings from a web (hold to swing, release to let go); hold RMB in a fall to attach two webs to surfaces on both sides and slowly glide down, landing without damage. Each attach costs a charge.
- **Despot Gauntlet** - 1% chest drop (24 charges). LMB doom bolt (55 area damage), RMB ward (3 s of full protection, 2 charges), F quake (4 charges).
- **Aegis Rig** - 1% chest drop. Use it to wear it: 200 armour that absorbs damage first, a jetpack (hold Space in the air) and an F repulsor blast. Gone when the armour breaks.
- Streak and worthiness come from your browser's saved win streak; in multiplayer the client reports it to the host (unverified). Other players don't see your power visuals yet.


### Holding items

Every item in your 9 slots can now be **held**: press its number key (or click the slot) and it sits in your hand. **LMB uses a held consumable** (bandages, medkits, shields, mobility items, the Aegis Rig). Press LMB again while using to cancel. The Web Gloves and Despot Gauntlet are held too, but keep their own abilities on LMB/RMB/F. Q returns to the pickaxe. The mouse wheel cycles through everything you carry.
