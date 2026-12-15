# Glimmerbrook 3.0.0 technical architecture

## 1. Runtime and distribution

Vite builds a static React 19 application with strict TypeScript 6, Three.js WebGL2, Zustand and Web Audio. The [build configuration](../vite.config.ts) uses a relative base. The Node 24 CI job installs from the lockfile, lints, runs Vitest and builds with `tsc --noEmit` followed by Vite. Pages deploys `dist/` from main. The same directory can be served from a static HTTP(S) host under a subpath.

The game generates world textures, geometry and sounds locally. The twelve 64 × 64 villager expression PNGs ship under `public/assets/portraits/`. React uses system fonts, CSS, inline artwork and palette-based portraits. The social card ships from `public/`. The banner and eight tour images stay in `docs/media/` outside the game bundle.

## 2. Boundaries and frame loop

| Owner | Responsibility |
| :--- | :--- |
| [content](../src/content/) | Typed tables for items, schedules, crops, habitats, calls, projects, palette, artwork and six zone layouts. |
| [sim](../src/sim/) | Pure TypeScript rules, seeded randomness, world state, action results, events and save validation. ESLint restricts imports from browser-facing layers and access to browser globals. |
| [game](../src/game/) | `GameApp` owns the live world and coordinates input, clock, actions, scene, sound, storage, QA and the Zustand view state. |
| [render](../src/render/) | `SceneManager` synchronizes geometry, camera, lighting, effects and the pixel pipeline with world state and events. |
| [audio](../src/audio/) | `AudioEngine` unlocks on a gesture, mixes synthesized sources and generates stereo reverb. `MusicSequencer` adapts to the scene. `FoleySynth` responds to actions. |
| [ui](../src/ui/) and [i18n](../src/i18n/) | React overlays select state and dispatch actions. Typed zh-CN and en dictionaries supply controls, status, field guidance and stories. |

[App.tsx](../src/App.tsx) routes postcard visits or mounts the valley. In the valley, `InputController` maps screen-relative movement and unprojects pointer positions using the same overscan and texel remainder as presentation. `GamepadController` polls field controls. Virtual controls dispatch movement and actions through the store. Garden and guest modes take over input and suppress field gamepad actions until neutral.

The frame loop separates simulation time from visual updates. Menus, guest calls and the garden pause play while the scene and score can still advance. [Simulation actions](../src/sim/events.ts) emit typed events such as `GARDEN_CHANGED`, `GUEST_ECHOED`, `PROJECT_BUILT` and `APPEARANCE_CHANGED`. The store exposes UI snapshots and commands. Camera state, playback pulses, fitting previews and pending confirmations stay outside the saved world.

## 3. Rendering

### Orthographic camera

[CameraRig](../src/render/CameraRig.ts) defaults to a 38° elevation and a 15-unit view height. **Q/E** turn through 45°, 135°, 225° and 315° azimuths in 0.35 seconds per quarter turn. Normal play uses a logical height of 320 and width `round(320 × aspect)`. Two pixels of overscan on every side add four to each buffer dimension.

The rig projects the smoothed focus onto right and up axes and snaps in units of world height divided by logical height. The present shader receives the fractional remainder. Rotation and shake use the unsnapped pose. [Garden framing](../src/render/gardenFraming.ts) accounts for the editor panel and the bounds of the performance.

### Five stages in PixelPipeline

1. Render opaque color and depth with the shared lighting uniforms. The directional shadow projection snaps to texels. Up to eight local lights contribute to the scene.
2. Draw the outline layer with `NormalIdMaterial` to encode normals and object groups. Fine vegetation, water and effects stay outside this layer.
3. Combine depth, normals and IDs for selective edges. Apply atmospheric and time-of-day grading.
4. Copy opaque depth and graded color into the composite. Water reads the original depth and scene color for shallows, foam, shore reflections and sun glints. Draw effects, then blur and composite tagged emissive surfaces at half resolution when glow is active.
5. Present the overscanned image using nearest sampling and the camera remainder. React renders at viewport resolution separately.

[PixelToonMaterial](../src/render/PixelToonMaterial.ts) handles stepped lighting, wind, dithered occlusion and `fwidth`-clamped sampling. [TerrainSplatMaterial](../src/render/TerrainSplatMaterial.ts) layers the terrain grid, meadow detail and weather over the 16-texel tile scale. Natural terrain, riparian geometry, tilled soil and seasonal trees meet the distant `ValleyHorizon` beyond the playable grid. Tree and scattered instance batches reduce repeated draws. `CharacterPoseBatch` collects posed rig geometry. The farmer’s palette and wardrobe choices feed both the pixel preview and the 3D model.

## 4. World state and persistence

### Time and overnight order

[WorldState](../src/sim/state.ts) holds the player, zones, calendar and progression. [time.ts](../src/sim/time.ts) uses 14 days per season and four seasons per year. `totalMinutes = (totalDay - 1) × 1440 + minuteOfDay`. A normal day runs from minute 360 to 1440 at 4.5 real seconds per ten game minutes. Bench rest advances the clock, schedules, buff expiry and timed discoveries up to 23:30.

[sleepAndAdvanceDay](../src/sim/economy.ts) settles shipping, advances the calendar and rolls the forecast. It evaluates guest habitats **before** growth clears yesterday’s watering and before sprinklers run. Animals, collectors, milling, upgrades, resources, requests, sketch prompts and completed projects update for the new day. In normal play, leaving the ledger triggers the morning checkpoint. QA skips this automatic write.

### Wildsong data flow

- [GardenEdits](../src/sim/garden.ts) changes homestead tile placeables. The simulation checks protected footprints, occupancy, crop layers and capacity on placement. Undo applies to the current editing session. [Guest selection](../src/sim/guests.ts) ranks eligible species by visit history, keeps at most three and tracks greetings by species and total day.
- On day one, GardenStudio suggests a free neighboring site and passes successful berry placements to inviteFirstHare. The ordinary visit record prevents repeat invitations across edits and saves. The introductory performance uses a transient score and exits to the field without overwriting the favorite.
- [composeGarden](../src/sim/gardenScore.ts) reads pieces in tile order. Design, tint, coordinates, orientation and nearby living crops tune a 16-step phrase. [ScoreStudio](../src/game/ScoreStudio.ts) opens a copy of the slot favorite or the generated score. The favorite holds notes or rests, BPM and an optional learned voice. Part selection, loop state and draft edits live in the editor.
- [ScoreBox](../src/ui/ScoreBox.tsx) switches at widths up to 959 px or heights up to 680 px. [ScoreRoll](../src/ui/ScoreRoll.tsx) maps each four-step bar to absolute columns. Page Up and Page Down retain pitch and column. The cursor selects the visible bar independently of the playhead. The placement palette uses its own [layout](../src/game/gardenLayout.ts).
- [Household projects](../src/sim/projects.ts) validate the chosen plan, stack, quality and amount at handover. Completed plans unlock concert parts overnight. [GardenPlayer](../src/audio/GardenPlayer.ts) synthesizes the phrase, guest replies and selected fills. Its pulse drives `ConcertRenderer`. Completing all four parts records the ensemble once. Early stop and tab hiding interrupt playback.
- [Postcards](../src/game/postcard.ts) encode a bounded `#wildsong=1.` fragment with season, minute, pieces, guests, score and parts. The decoder validates lengths, values, sites and perch matches. [PostcardSession](../src/game/PostcardSession.ts) stages a fresh sunny scene with seasonal display crops, its own renderer and audio. It has no save driver. Composer preview restores the source audio on disposal. The title example uses the same viewer. QA and wallpaper queries take precedence over postcard fragments.

### Saves and imports

[save.ts](../src/sim/save.ts) retains save schema **1** across the package release. It fills compatible missing fields from older worlds and validates garden layouts, visits, learned voices, projects and earned appearance choices. A JSON export serializes the live world, including the album thumbnails. It excludes editor drafts.

[PersistenceDriver](../src/game/Persistence.ts) snapshots writes and orders operations per slot. Reads reconcile valid IndexedDB and localStorage records by write order, including fallback writes made while the primary was unavailable. Continue compares the latest valid writes across three slots. Importing an old backup is a new write. Reading a slot does not repair it. Accessibility settings use separate local storage.

The [confirmation flow](../src/ui/saveSafety.ts) validates pasted text or a chosen file and binds review to the active slot and input. Changed input or destination invalidates that review. A confirmed import writes the slot before replacing the running world. Saving a favorite likewise checkpoints a mid-day world snapshot first. `GameApp` commits the favorite only on success for the same world and slot. Storage failures surface in the UI.

## 5. Verification and display modes

The [test suites](../src/__tests__/) exercise simulation rules, obtainability, dictionary parity, rendering math, save continuity, score editing, postcard lifecycle and release assets. Browser checks cover the rendered result, input, audio and reloading a real checkpoint. The [player guide](../README.md) lists commands and query options.

- **QA** exposes `window.__GLIMMER_QA__` under `?qa=1`. [Presets](../src/game/qaConfig.ts) include `wildsong_garden` for visitors, `wildsong_score` for a saved duet and `brookside_projects` for deliveries. Query overrides apply after the preset. [QAHarness](../src/game/QAHarness.ts) can step frames, change zones, inspect telemetry and explicitly operate on slots.
- **Wallpaper** uses `?wallpaper=1` to stage a separate homestead. [wallpaperConfig](../src/game/wallpaperConfig.ts) follows the local clock or a fixed time and scales logical resolution with the view height to preserve texel density. It supports season, weather, drift, zoom and frame-rate options.

---

## 6. Original seven-phase roadmap

These planning milestones preserve the original sequence and gates. Sections 1–5 describe the current implementation, including systems added after Phase 7.

### Phase 1 — Visual Benchmark Vertical Slice & Engine Foundation
- Scaffold Vite + TypeScript + React 19 + Three.js + Zustand + Vitest + ESLint import boundary guardrails.
- Build `PixelPipeline`, `PixelToonMaterial` (`fwidth` pixel filter, stepped cel lighting, Bayer dithering, wind sway, occlusion cutout), `NormalIdMaterial`, `CameraRig` (45° ortho, overscan texel snapping, `Q`/`E` smooth 90° spin), `WaterRenderer` (depth-aware), `LightingController`, and `PixelTextures`.
- Build Glimmer Homestead terrain, Farmhouse exterior, pond/well, trees, fences, player rig, screen-aligned `WASD` movement, 3D hover tile reticle, and `QAHarness`.
- **Visual Benchmark Gate**: Iterate on lighting, shadow warmth, edge ink, water foam, and proportions until Morning, Golden Hour, and Lantern Night screenshots in live Chromium meet the visual direction.

### Phase 2 — Core Farming Loop, Juice, Core Foley & Multi-Session Persistence
- Build pure `src/sim/` modules for farming, tools, stamina, obstacles, drops, inventory, hotbar, shipping bin, farmhouse interior + sleep cycle, and monotonic time.
- Build all 14 seasonal crops with 4–5 distinct 3D growth stages + Star-quality roll and harvest shimmer.
- Implement tactile game feel (hit-stop, micro-shake, dirt/water/wood/ore particles, tree topple, magnet item pickup) **paired immediately with `AudioEngine` + `FoleySynth`** (surface footsteps + tool/harvest/coin SFX).
- Implement IndexedDB + localStorage persistence supporting both automatic sleep checkpoints and full mid-day Save & Resume.
- Build crisp bilingual (`zh-CN`/`en`) React HUD, Day-End Shipping Ledger, and Pause/Save modal.
- **Gate**: Vitest covers farming, growth, carryover, Star quality, ledger, i18n parity, and mid-day/sleep save round-trips; live playthrough validates Day 1 through harvest, ship, reload, and mid-day resume.

### Phase 3 — Full 4-Zone Valley, 14-Day Seasons, Weather & Fishing
- Build Brookside Square, Breezy Riverbank, and Whispering Woods & Quarry with smooth iris transitions and interactive Valley Map (`M`).
- Implement 14-day 4-season visual & foliage palette transitions plus Sunny / Breezy / Rainy weather (rain auto-waters soil, puddle ripples, snow particles, morning Weathervane forecast).
- Implement full Fishing mini-game (power cast, bobber arc, bite alert, tension catch bar, Perfect Catch Star upgrade) and all 8 seasonal/weather fish species.
- **Gate**: QA harness screenshots verify all 4 seasons across Dawn/Golden Hour/Rainy Night; fishing mini-game verified end-to-end.

### Phase 4 — Townsfolk, Studio Portraits, Economy, Livestock & Crafting
- Produce and commit palette-quantized static PNG portraits (4 villagers × 3 expressions) in `public/assets/portraits/`.
- Implement Mina, Bram, Sora, and Elder Oren with 3D rigs, 14-day/weather schedules, reactive bilingual dialogues, explicit gifting (`G`), and 5 friendship hearts.
- Implement Mina's General Store, Bram's Smithy (Copper & Gold charged `1x3` / `3x3` AOE tool upgrades with live tile preview), and Bulletin Board requests.
- Implement all 12 craftables (Stone Furnace, Basic/Quality Sprinklers, Preserve Jar, Mayo Maker, Lantern Post, auto-connecting Fences/Paths, Chest, Planter, Star-boosting Scarecrow) and Chicken Coop (porch nest box, hay trough, sunny grazing chickens, petting hearts, eggs/Golden eggs).
- **Gate**: Vitest economy-integrity suite proves every item/gift/recipe chain is obtainable and balanced; browser walkthrough tests shop, furnace, tool upgrade AOE, crafting, chickens, and NPC dialogues/portraits.

### Phase 5 — 4-Stage Valley Restoration Arc, Windmill Milling & Seasonal Festivals
- Implement Stage 1 (Southern Stone Bridge repair + Quarry unlock), Stage 2 (Coop construction), Stage 3 (spinning Hilltop Windmill + Wheat -> Flour & Hay milling + town bunting), and Stage 4 (Glimmer Lantern Shrine offerings + animated floating Sky-Lantern Celebration + Farmhouse Trophy Shelf).
- Implement all four Day 14 seasonal festivals (Blossom Picnic, Firefly Fishing Derby, Autumn Harvest Tasting, Glimmer Lantern Night) with custom plaza props and dialogues.
- **Gate**: Verify all 4 Restoration transformations, Windmill milling loop, and Day 14 festival scenes via tests and browser screenshots.

### Phase 6 — Adaptive Multi-Stem Soundtrack, Live Title Diorama, Almanac & Photo Mode
- Build full Web Audio `MusicSequencer` with stereo convolution reverb IR, Karplus-Strong plucked strings, detuned Rhodes, soft flute, and smooth seasonal/day/night/rain/indoor stem crossfades.
- Build the live 3D Title Diorama entry with smooth camera swoop directly into active gameplay.
- Complete Collection Almanac (with Star stamps), 3 save slots + JSON export/import backup, Photo Mode (`P`) with PNG download, and diegetic Day 1 arrival letter + corner guidance.
- **Gate**: Verify gesture-based audio unlock and stem transitions, title swoop, almanac tracking, photo capture, and JSON backup import/export in browser.

### Phase 7 — Full-System QA, Balance Tuning & Visual Audit
- Run full Vitest suite, ESLint boundary check, and zero-warning `tsc && vite build`.
- Conduct exhaustive live Chromium audit across all 5 zones, 4 seasons, weather/night lighting, both `zh-CN` and `en` layouts, draw calls, JS frame time, and heap stability across repeated zone transitions.
- Polish camera damping, UI micro-animations, economic pacing curves, and the critical first-10-minute player experience.
