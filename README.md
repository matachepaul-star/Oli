# OLI

Oli is a small white unicorn with a pastel rainbow mane. She gallops through Robot City on a frontier planet, where round turquoise turbines keep the robots alive and a violet beetle swarm is choking them. Oli runs to stop the swarm and its queen: she knocks out bugs with her horn, shields herself in a rainbow bubble and fires the Raza curcubeu, a rainbow beam from her horn that clears a whole lane. Everything lands on the beat. The in-game language is Romanian.

**Play it online: https://matachepaul-star.github.io/Oli/** (published from `main` by `.github/workflows/pages.yml`).

This is a themed copy of [ROBOLT](https://github.com/VladRM/robolt). The levels, enemies and controls are the same; what changed:

- **The hero** is Oli (`public/models/hero.glb`), built by `python3 scripts/unicorn_glb.py` (numpy only, no Blender; add `--preview` for PNGs in `shots/`). Her gallop and moves are in `src/render/hero.ts`, her flowing tail and mane are rainbow ribbons drawn there too.
- **The Raza** fires from the tip of her horn (`hornTip`) in rainbow colours (`src/render/beam.ts`).
- **Colours**: every sky gets a pastel pink and lilac grade (`FAIRY` in `src/render/sky.ts`), and the menus are pearl pink (`src/ui/ui.css`).
- **Texts**: the game is called OLI and the hero Oli (`src/i18n.ts`).
- **The Swarm** is a band of shadow clouds: the gloomling (beetle), the puffer (spitter), the storm giant (brute), the cloud frog (hopper), the cloud bat (wasp), and the robots trapped in clouds (cocoon). Built by `python3 scripts/shadow_glb.py` on the same joints as the old models, so `src/render/actors.ts` animates them unchanged. The five bosses are still the old ones.

The design brief is in `docs/DESIGN.md`, the art direction in `docs/ART.md`.

## Run

Needs Node 22.12 or newer.

```sh
npm install
npm run dev      # http://127.0.0.1:5200
npm run build    # typecheck (tsc --noEmit) + vite build into dist/
npm test         # vitest
```

The dev server port is fixed. To run a second checkout beside the first, give it its own port and Vite cache:

```sh
PORT=5201 VITE_CACHE=/tmp/robolt-vite npm run dev
```

## Robot City

Five levels carry Bolt from the first jumps to the Guard.

1. **Getting Started** teaches lane changes, jumps and slides with orb trails.
2. **The Swarm** uses rows of beetles to teach bowling one enemy into the next.
3. **The Shield** introduces reflected shots, then mixes them with movement and punches.
4. **The Laser** introduces power cells, Colossi and walls that one beam can clear in succession.
5. **The Guard** combines the four routes' lessons, then ends with Straja at the hive.

Finish a level at any speed to unlock the next. The Ruins, Sky Harbor, the Foundry and the Hive follow, five levels each. Saved City scores still belong to the Guard stage. They include the original route for returning players. Run `node --experimental-transform-types scripts/city-study.mjs` on Node 24 to check timing across speeds, frame rates and input assist settings.

## The Ruins

1. **The Hops** adds enemies that jump lanes, building on the City's punches, jumps and shield.
2. **The Cocoons** gives Bolt chances to rescue trapped robots and earn hearts back.
3. **The Aqueduct** combines lane changes, hoppers and reflected shots along a ruined canal.
4. **The Silk** uses the laser to open woven barriers, with rescues between them.
5. **The Weaver** rehearses the boss's sweep before entering her lair. Winning opens Sky Harbor.

Previous scores from the full Ruins route still belong to the Weaver stage. Use `node --experimental-transform-types scripts/city-study.mjs ruins` to check the chapter and compare its opening to the City.

## Sky Harbor

1. **The Updrafts** introduces fans that throw Bolt into the air, first over an empty road, then as the only way past a closed wall.
2. **The Cranes** adds cargo that swings into Bolt's lane from the next one.
3. **The Wasps** adds wasps to punch while flying.
4. **The Lightning** brings the storm: a power cell and the laser for a Colossus, then fans to fly over closed walls.
5. **The Hornet** mixes the chapter's lessons on the way to the eye of the storm, where the Hornet is fought from the air. Winning opens the Foundry.

Previous scores from the full Sky Harbor route still belong to the Hornet stage. Use `node --experimental-transform-types scripts/city-study.mjs port` to check the chapter and compare its opening to the City and the Ruins.

## The Foundry

1. **The Press** introduces slabs that fall on a marked lane, the first one on an empty road.
2. **The Molds** drops two slabs at once and leaves one lane free, then sends Bolt from lane to lane.
3. **The Hunt** runs under the roof of the casting halls, where a slab's mark follows Bolt until three beats before it falls.
4. **The Blaze** mixes slabs with fans, reflected shots and walls for the laser.
5. **The Smith** quotes each lesson once, then ends with the Smith, whom only the laser can finish. Winning opens the Hive.

Use `node --experimental-transform-types scripts/city-study.mjs foundry` to check the chapter and compare its opening to Sky Harbor.

## The Hive

Each level teaches one of the Queen's own attacks as something the Hive does on the road.

1. **The Pulse** sends waves down the whole road, to jump over.
2. **The Eyes** aims at a lane, then burns it with a ray. Leave the lane and stay out until the ray ends.
3. **The Tentacles** sweeps the road at head height, to slide under. It runs under the ribs of the Hive, so it has no fans.
4. **The Heart** mixes all three with flights, walls for the laser and robots to free.
5. **The Queen** recalls each chapter on the way to her. Beating her ends the story.

Use `node --experimental-transform-types scripts/city-study.mjs hive` to check the chapter and compare its opening to the Foundry.

## Controls

| Action | Keys |
| --- | --- |
| Left / right lane | `←` `→` or `A` (left) |
| Jump | `↑` or `W` |
| Slide (duck) | `↓` or `S` |
| Strike | `Space`, `F` or `J` |
| Shield | `D`, `K` or `Shift` |
| Raza, the special laser (14 s cooldown, ready from the start) | `E` or `L` |
| Pause / resume | `Esc` or `P` |

The game also pauses when the tab is hidden or the window loses focus. The menu has one Play button and a selector beside it for camera (the default) or keyboard. Levels are picked from two rows of buttons, the chapters above and the levels of the chosen chapter below; with the focus on them, `←` `→` move along a row and `↑` `↓` change the row.

Three difficulties run every level at different speeds, music included (`src/game/difficulty.ts`): Hard is the written speed, Normal 87%, Easy 74%. Points are worth ×1 on Easy, ×1.5 on Normal and ×2 on Hard. Each level keeps a best score for each difficulty. Finishing a level at any difficulty opens the next one.

Up to six players can share a browser. Each keeps their own best score, standing position and way of doing the shield and the laser, which the game learns the first time they use the camera. This is stored as a few numbers in `localStorage` (`src/players.ts`); no pictures are kept.

## Folders

- `src/game/`: pure simulation with no rendering. `level.ts` lists the levels; `city.ts`, `ruins.ts`, `port.ts` and `foundry.ts` hold their roads as text rows (one row = one beat, three characters = left, middle, right lane). Legend: `.` nothing, `o` two orbs, `P` pillar (go around), `h` acid pool (jump), `H` the same with an orb arc, `g` Swarm maw (slide), `G` the same with low orbs, `K` a maw with Weaver claws, `b` beetle (punch), `s` spitter (its shot arrives on that beat), `T` = energy cell (Raza ready at once), `B` = Colossus (only the Raza breaks it), `j` = hopper (leaps into this lane shortly before it arrives), `c` = cocoon (punch it to free a robot), `w` = the boss dives down this lane, `vvv` = shock wave (jump), `VVV` = shock wave with a teaching orb arc, `xxx` = her sweep (slide), `r` = her ray burns this lane (leave it), all five in boss loops only, `n` = a slab falls on this lane (leave it), `N` = a slab that follows the hero and locks three beats before it falls, always alone in its row, `u` = fan (throws the hero up, he flies for 5.4 beats over the road), `m` = crane cargo (slides into this lane from the next one, go around). A row may have a second storey after a slash, met only while flying: `.../ob.` with `o` orbs, `b` wasp (punch), `w` the boss's charge, `W` the same but following the hero's lane (boss loops only). `tuning.ts` holds every feel number.
- `src/render/`: three.js scene, scenery themes (`themes.ts`), hero, actors, effects, world bending over the horizon (`bend.ts`).
- `src/audio/`: procedural music sequencer and sound effects.
- `src/ui/`: menu, HUD, pause and results screens (`ui.ts`, `ui.css`).
- `src/input/body/`: camera control. Pose estimation runs in `pose.worker.ts`, gestures are in `gestures.ts`.
- `blender/`: procedural asset scripts, run with `blender -b -P <script>`. `city.py` writes `public/models/city.glb` (level 1 scenery), `ruins.py` writes `ruins.glb` (level 2 scenery), `weaver.py` writes the Weaver, hopper and cocoon, `port.py` writes `port.glb` (level 3 scenery), `foundry.py` and `foundry_road.py` write the Foundry's scenery and obstacles, `smith.py` writes the Smith, `hornet.py` writes the Hornet and wasp, `play.py` writes `play.glb` (road, obstacles, collectibles), `characters.py` writes the hero, beetle, spitter, guard, queen and brute GLBs. `render_characters.py` makes preview renders.
- `public/models/`, `public/textures/`: the models and images shipped with the game.
- `docs/`: `DESIGN.md`, `ART.md` (colours, materials, budgets) and `concept/` (target pictures).
- `dev/`: standalone benches. Open `dev/audio.html`, `dev/ui.html` or `dev/body.html` through the dev server.
- `scripts/`: browser test and measurement helpers (`e2e.mjs`, `shot.mjs`, `players.mjs`, `body-latency.mjs`, and others).

## Adding a level

1. Write its sections in its chapter's file (`city.ts`, `ruins.ts`, `port.ts` or `foundry.ts` in `src/game/`) and add an entry to `LEVELS` in `level.ts`: `id`, `theme`, `sections` and `finale` (`guard`, `queen`, `weaver`, `hornet` or `smith` with `phases`: health and attack loops, repeated until that share of health is gone, or `gate` for a plain finish). Each section sets its music, light (`mood`), speed and rows, in whole bars (multiples of 4 rows).
2. Add its name as `level.<id>` in both languages in `src/i18n.ts`.
3. For new scenery, add a theme to `src/render/themes.ts`; otherwise reuse one.
4. Run `npx vitest run`: the bot must finish the level without a scratch at every difficulty.

Saved records use the level's `id`, so never rename one.

## Dev URL helpers

These work only in `npm run dev`:

- `?bot=1`: autoplays the level with the built-in bot. The value is the skill from 0 to 1, which adds reaction error. A value of 0 is treated as 1.
- `?level=city-tutorial`, `?level=city-roi`, `?level=city-shield`, `?level=city-raza`, `?level=city`, `?level=ruins-hops`, `?level=ruins-cocoons`, `?level=ruins-aqueduct`, `?level=ruins-silk`, `?level=ruins`, `?level=port-winds`, `?level=port-cranes`, `?level=port-wasps`, `?level=port-storm`, `?level=port`, `?level=foundry-press`, `?level=foundry-molds`, `?level=foundry-hunt`, `?level=foundry-blaze`, `?level=foundry`, `?level=hive-pulse`, `?level=hive-eyes`, `?level=hive-tentacles`, `?level=hive-heart`, `?level=hive` select a level, including locked ones.
- `?at=120`: starts the run at beat 120. Combine with `?bot=` to watch from there.

Example: `http://127.0.0.1:5200/?bot=0.8&at=120`

## Publishing

The game is a static site. Netlify builds it from the `main` branch using `netlify.toml` (`npm run build`, publishes `dist/`), so a push to `main` publishes. Keyboard play needs only the site itself; webcam control also needs HTTPS (or localhost) and downloads its pose model from `storage.googleapis.com` the first time.
