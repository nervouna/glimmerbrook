# Glimmerbrook — Technical Architecture & Implementation Plan

## 1. Technology Stack

- **Language**: TypeScript 5 (strict mode, `noUncheckedIndexedAccess`)
- **Build & Dev Server**: Vite (pure static SPA bundle, zero backend runtime)
- **3D Engine**: Three.js (WebGL2) with dedicated custom GLSL shaders and multi-pass offscreen render targets
- **UI Layer**: React 19 + Zustand (thin reactive bindings over simulation snapshots, crisp high-DPI pixel-styled CSS)
- **Persistence**: IndexedDB primary store (`idb` or lightweight typed wrapper) with automatic `localStorage` fallback + JSON backup export/import
- **Testing & Guardrails**: Vitest (simulation kernel, economy balance invariants, save migrations, i18n key parity) + ESLint (`no-restricted-imports` enforcing pure `src/sim/` boundaries)
- **Asset Pipeline**: Procedural 16x16 pixel atlas generator for 3D world tiles/props + build-time generated, master-palette-quantized static PNG character portraits in `public/assets/portraits/`
- **Visual QA**: Live Chromium verification (deterministic QA state harness, screenshots across seasons/times/weathers, interactive gameplay checks, draw-call/JS-budget/console audit) at every milestone gate

Local runtime baseline verified: `Node v24.22.3`, `npm 11.19.1`, `Python 3.14.10`.

---

## 2. Architectural Principles & Module Boundaries

Strict one-way dependency flow: `content/` -> `sim/` -> `game/` -> (`render/`, `audio/`, `ui/`).

```text
public/
  assets/
    portraits/   # Palette-locked crisp pixel portraits (4 villagers x 3 expressions)
src/
  sim/           # PURE TypeScript kernel — ZERO Three.js, React, DOM, or Web Audio imports
    state.ts     # Canonical WorldState, SaveData, schema version & migrations
    rng.ts       # Seeded deterministic PRNG for reproducible weather, quality & fishing
    grid.ts      # Tile layers, collision, auto-tiling bitmasks, zone portals & registry
    time.ts      # Clock, 14-day 4-season calendar, total-minute counter, weather forecast
    farming.ts   # Hoe, water, plant, daily growth tick, Star quality, sprinklers, windmill mill
    tools.ts     # Tool tiers, charged AOE footprints, stamina, resource nodes & drops
    fishing.ts   # Cast power, bite window, tension physics, 8 seasonal fish loot table
    npc.ts       # 14-day & weather-aware schedules, waypoint pathing, dialogue, gifting
    animals.ts   # Coop chickens, sunny grazing vs hay trough, petting, porch egg nest box
    crafting.ts  # 12 recipes, placeable machines (Furnace, Preserve Jar, Mayo Maker), timers
    economy.ts   # General Store, Blacksmith upgrades, shipping bin ledger, Star multipliers
    quests.ts    # Bulletin board daily requests, 4-stage Restoration tracker, Day 14 festivals
    save.ts      # Full mid-day + sleep serialization, migrations, integrity validation
  content/       # Declarative game data tables
    palette.ts   # Master 32-color albedo palette + seasonal/time-of-day lighting curves
    crops.ts     # 14 crops (days, regrow, carryover, seed/sell values, growth stages)
    fish.ts      # 8 fish species (season, time, weather, difficulty curves)
    items.ts     # Unified item registry (crops, seeds, ores, bars, artisan goods, gifts)
    npcs.ts      # Mina, Bram, Sora, Elder Oren metadata, schedules, gift preferences
    recipes.ts   # All 12 craftables + Windmill & Furnace processing recipes
    zones/       # Hand-crafted zone layouts (homestead, farmhouse, square, riverbank, quarry)
  render/        # Three.js WebGL2 3D pixel-art engine
    PixelPipeline.ts     # 320p + overscan multi-pass pipeline (color/depth, normal+ID, edge, water, glow)
    PixelToonMaterial.ts # Unified custom GLSL material (stepped toon, fwidth pixel filter, wind, dither cutout)
    CameraRig.ts         # Orthographic 45° rig, Q/E 90° smooth tween, texel snapping, micro-shake
    PixelTextures.ts     # Procedural 16x16 / 32x32 CanvasTexture atlas generator
    MeshFactory.ts       # Pixel-aligned 3D buildings, trees, 14x4-5 crop meshes, props, fences
    CharacterRig.ts      # Segmented 3D player/NPC/chicken rigs + procedural locomotion & tool anims
    WaterRenderer.ts     # Depth-aware animated pixel water, shoreline foam, sparkles, ripples
    WeatherFX.ts         # Pooled GPU-friendly particles (petals, rain, splashes, leaves, snow, fireflies)
    LightingController.ts# Sun arc, texel-snapped shadow map, top-8 pooled night point lights
    SceneManager.ts      # Syncs sim snapshots & SimEvent[] into scene graph + InstancedMeshes
  audio/         # Procedural Web Audio API DSP engine
    AudioEngine.ts       # Master bus, stereo convolution reverb IR, limiter, lazy gesture unlock
    FoleySynth.ts        # Surface footsteps + farming/chopping/mining/fishing/UI Foley (Phase 2+)
    MusicSequencer.ts    # Multi-stem adaptive seasonal/time/weather synth soundtrack
  ui/            # Crisp high-DPI React overlay
    HUD.tsx              # Clock/day/season/weather/gold dial, stamina, hotbar, objective pill
    TitleDiorama.tsx     # Minimalist title menu over live animated 3D homestead
    DialogueBox.tsx      # Studio pixel portrait, typewriter text, heart meter, gift feedback
    ShopModal.tsx        # General Store & Blacksmith upgrade/commission UI
    JournalModal.tsx     # Tabbed Inventory, Crafting, Almanac, Restoration Tracker
    WorldMapModal.tsx    # Interactive valley map with live player & villager pins
    FishingOverlay.tsx   # Cast bar, bite alert, vertical tension catch UI
    DayEndLedger.tsx     # Animated wooden earnings tally scroll
    PhotoModeOverlay.tsx # Framing hints, zoom/angle controls, PNG capture button
    PauseSaveModal.tsx   # Mid-day Save, 3-slot Load, Audio Mixer, Language, JSON Backup
  i18n/          # Strongly typed bilingual dictionary (zh-CN default, en toggle)
    index.ts
    zh.ts
    en.ts
  game/          # Top-level loop, input controller, persistence adapter, QA harness
    GameApp.ts
    InputController.ts
    Persistence.ts       # IndexedDB + localStorage fallback storage driver
    QAHarness.ts         # Deterministic ?qa=1 / window.__GLIMMER_QA__ inspection bridge
    store.ts             # Zustand UI state bridge
```

### Automated Architectural Enforcement

Configured in Phase 1 so engineering constraints are verified mechanically rather than relying on prose alone:
- **ESLint `no-restricted-imports`** on `src/sim/**`: bans `three`, `react`, `zustand`, `src/render/**`, `src/audio/**`, `src/ui/**`, and browser globals (`window`, `document`, `AudioContext`).
- **Vitest Invariant Tests**:
  - `i18n-parity.test.ts`: asserts `zh.ts` and `en.ts` have identical nested key structures and zero empty strings.
  - `economy-integrity.test.ts`: asserts every NPC loved gift, crafting ingredient, restoration requirement, and festival item is obtainable via gameplay; asserts every crop matures and yields positive profit when planted in its valid seasonal window.
  - `save-roundtrip.test.ts`: asserts mid-day and end-of-day saves serialize, migrate, and restore identically.

---

## 3. 3D Pixel Rendering Pipeline Specification

This pipeline is the visual signature of Glimmerbrook and is perfected in Phase 1 before layering gameplay systems.

### 3.1 Orthographic Camera, Overscan & Texel Snapping

- **Logical Pixel Resolution**: `H_low = 320`, `W_low = Math.round(H_low * aspect)`. Offscreen targets allocate `+2px` overscan padding on all sides (`W_buf = W_low + 4`, `H_buf = H_low + 4`).
- **Orientation**: Discrete azimuth targets `45°`, `135°`, `225°`, `315°` via `Q` / `E` (`~0.35s` cubic ease); fixed elevation tuned around `38°`.
- **Steady-State Texel Snapping**:
  1. Compute smooth damped target position `(x, y, z)` following the player.
  2. When camera azimuth is settled (not mid-rotation), project camera position onto camera-aligned `(right, up)` axes and snap to integer multiples of `texelWorldSize = V_world / H_low`.
  3. Pass the fractional sub-texel remainder `(remX, remY)` to the final full-screen present shader as a UV shift within the 2px overscan margin so scrolling stays silky at 60 FPS with zero geometry edge crawl.
  4. During the short `Q` / `E` rotation tween or micro-shake impulse, suspend texel snapping cleanly and re-lock on settle.

### 3.2 Clean Multi-Pass WebGL2 Pipeline (No Fragile `onBeforeCompile` MRT Hacks)

Instead of monkey-patching Three.js `MeshStandardMaterial` internals for MRT, all opaque world surfaces share our dedicated `PixelToonMaterial` (supporting `InstancedMesh`, skinless segmented transforms, vertex wind, shadows, and dither cutout) paired with a clean 5-pass graph:

1. **Pass 1 — Opaque Scene Color + Depth**: Render opaque world geometry into `colorRT (W_buf, H_buf, NearestFilter)` with attached `DepthTexture`.
2. **Pass 2 — Selective Normal + Object-ID Pass**: Render *outline-eligible* meshes (terrain, buildings, fences, stone, tree trunks, props, characters, animals — explicitly excluding grass blades, tiny flowers, particles, and water via layer bitmask) using a lightweight `NormalIdMaterial` into `normalIdRT (W_buf, H_buf)`. RGB stores view-space normal; Alpha stores a quantized object-group ID so adjacent distinct objects get clean crisp separations. At `< 120` draw calls and `~572x324`, this pass takes `< 0.3ms` and stays rock-solid across Three.js versions.
3. **Pass 3 — Edge Detection & Color Grade**: Fullscreen shader samples `colorRT`, `depthTex`, and `normalIdRT`:
   - Depth discontinuities and object-ID boundaries tint edges toward the scene's warm-dark shadow ink (never harsh `#000000`).
   - Convex normal creases add subtle sunlit highlights on roof ridges, crates, and masonry edges.
   - Applies smooth time-of-day and seasonal atmospheric color grading.
4. **Pass 4 — Depth-Aware Water, Transparent FX & Night Emissive Glow**:
   - Copy opaque depth/color as needed; render `WaterRenderer` so shoreline foam and shallow-to-deep color interpolation sample true underwater depth cleanly without triggering depth-outline artifacts.
   - Render weather particles, floating hearts, fishing line/bobber, and popups.
   - Extract strictly tagged emissive light sources (lantern glass, lit farmhouse windows, fireflies, shrine flame) into a half-res separable blur buffer and additively composite for warm nighttime atmosphere without softening daytime pixel art.
5. **Pass 5 — Overscan-Compensated Present**: Blit the final low-res buffer onto the full viewport canvas with nearest-neighbor sampling and sub-pixel UV remainder compensation.

### 3.3 `PixelToonMaterial` Surface Features

- **45°-Safe Sharp Pixel Filtering**: Custom fragment texture fetch using `fwidth(vUv * texSize)` clamps bilinear interpolation to a 1-screen-pixel transition zone across texel borders, eliminating Moire shimmer on 45-degree rotated ground tiles while keeping texels crisp.
- **Stepped Cel Lighting + 4x4 Bayer Dithering**: Quantizes sunlight into 4 tonal bands with subtle ordered dither across band edges and cool shadow-ambient fill.
- **Texel-Snapped Directional Shadows**: Orthographic shadow frustum snaps to shadow-map texel steps (`1024x1024` or `2048x2048`) to prevent shadow-edge swimming.
- **Dynamic Night Point Lights**: Shader accepts up to `8` nearest active warm point lights (lantern posts, windows, campfire, shrine) pooled per frame.
- **Vertex Wind Sway**: Weighted by vertex attribute / height for grass tufts, crops, and foliage canopies.
- **Player Occlusion Dither Cutout**: Tagged occluders (roofs, tall trees, cliff overhangs) test fragment distance to `uPlayerScreenPos` and compare against `uPlayerDepth`, discarding pixels smoothly through a 4x4 Bayer mask when blocking the player.

### 3.4 Performance & Batching Targets

- Static zone terrain merged per material; repeated props (grass tufts, flowers, tilled tiles, crop meshes per stage, fences, paths, particles) batched with `InstancedMesh`.
- Target `< 120` draw calls per frame, `< 6ms` JS update+render submission time, locked `60 FPS` on Apple Silicon integrated GPUs.

---

## 4. Key Data Models

```ts
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'sunny' | 'breezy' | 'rainy';
export type ZoneId = 'homestead' | 'farmhouse' | 'square' | 'riverbank' | 'quarry';
export type ToolTier = 0 | 1 | 2; // 0: Basic, 1: Copper, 2: Gold
export type Quality = 0 | 1; // 0: Normal, 1: Star (1.5x sell price)

export interface ItemStack {
  itemId: string;
  count: number;
  quality: Quality;
}

export interface TileState {
  ground: 'grass' | 'dirt' | 'stone' | 'water' | 'wood' | 'bridge';
  tilled: boolean;
  watered: boolean;
  crop?: {
    id: string;
    growthDays: number;
    harvestable: boolean;
    regrowCountdown: number;
  };
  obstacle?: {
    kind: 'weed' | 'twig' | 'stone' | 'coal_rock' | 'tree' | 'hardwood' | 'copper_ore' | 'gold_ore';
    hp: number;
  };
  placeable?: {
    id: string; // furnace, sprinkler_basic, sprinkler_quality, preserve_jar, mayo_maker, lantern, fence, path_stone, path_wood, chest, planter, scarecrow
    colorTag?: string;
    processing?: {
      inputItemId: string;
      inputQuality: Quality;
      outputItemId: string;
      outputCount: number;
      readyAtTotalMinutes: number; // Monotonic minute clock across days/seasons/years
    };
    inventory?: ItemStack[];
  };
}
```

- **Monotonic Time Counter**: `totalMinutes = (((year - 1) * 4 + seasonIndex) * 14 + (day - 1)) * 1440 + minuteOfDay`. Every machine timer, windmill milling job, tool upgrade completion, and save timestamp uses `totalMinutes` or `totalDay` so nothing ever wraps or glitches across midnight or season boundaries.
- **Event-Driven Presentation**: Every simulation mutation returns structured `SimEvent[]` (`TILE_TILLED`, `CROP_WATERED`, `CROP_HARVESTED`, `TREE_HIT`, `TREE_FELL`, `ROCK_MINED`, `ITEM_DROPPED`, `FISH_HOOKED`, `FISH_CAUGHT`, `MACHINE_DONE`, `CHICKEN_PETTED`, `NPC_GIFTED`, `RESTORATION_STAGE_COMPLETE`, `FESTIVAL_STARTED`, `DAY_ENDED`). `SceneManager` and `FoleySynth` subscribe cleanly to `SimEvent[]`.

---

## 5. Deterministic QA & Visual Verification Harness

Because automated browser environments may use software WebGL (SwiftShader) and cannot practically play through 56 real-time days during every milestone check, Phase 1 builds a clean dev/QA bridge (`window.__GLIMMER_QA__` and `?qa=1` URL parameters):

- Jump immediately to any `zone`, `season`, `day`, `minuteOfDay` (`06:30`, `12:00`, `17:30`, `22:00`), `weather`, `cameraYaw`, and `restorationStage`.
- Spawn deterministic showcase farm presets (mature multi-stage crops, glowing lantern avenues, running machines, wandering chickens, active fishing state) for repeatable screenshot diffs.
- Report structured runtime telemetry (`drawCalls`, `triangles`, `jsFrameMs`, `webglRenderer`, `heapMB`, `consoleErrors`) so visual audits verify both artistic quality and technical health accurately.

---

## 6. Seven-Phase Implementation & Verification Roadmap

Every phase ends with passing Vitest suites, ESLint boundary check, strict `tsc && vite build`, and live browser inspection with screenshots before moving forward.

### Phase 1 — Visual Benchmark Vertical Slice & Engine Foundation
- Scaffold Vite + TypeScript + React 19 + Three.js + Zustand + Vitest + ESLint import boundary guardrails.
- Build `PixelPipeline`, `PixelToonMaterial` (`fwidth` pixel filter, stepped cel lighting, Bayer dithering, wind sway, occlusion cutout), `NormalIdMaterial`, `CameraRig` (45° ortho, overscan texel snapping, `Q`/`E` smooth 90° spin), `WaterRenderer` (depth-aware), `LightingController`, and `PixelTextures`.
- Build Glimmer Homestead terrain, Farmhouse exterior, pond/well, trees, fences, player rig, screen-aligned `WASD` movement, 3D hover tile reticle, and `QAHarness`.
- **Visual Benchmark Gate**: Iterate on lighting, shadow warmth, edge ink, water foam, and proportions until Morning, Golden Hour, and Lantern Night screenshots in live Chromium genuinely hit award-bar visual craft.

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
- **Gate**: Verify zero-click audio unlock and stem transitions, title swoop, almanac tracking, photo capture, and JSON backup import/export in browser.

### Phase 7 — Full-System QA, Balance Tuning & Award-Bar Visual Audit
- Run full Vitest suite, ESLint boundary check, and zero-warning `tsc && vite build`.
- Conduct exhaustive live Chromium audit across all 5 zones, 4 seasons, weather/night lighting, both `zh-CN` and `en` layouts, draw calls, JS frame time, and heap stability across repeated zone transitions.
- Polish camera damping, UI micro-animations, economic pacing curves, and the critical first-10-minute player experience.
