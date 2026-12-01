# Glimmerbrook (微光溪谷) — Product Requirements & Game Design Document

## 1. Vision & Quality Bar

**Glimmerbrook** is a browser-playable, 45-degree orthographic 3D pixel-art farming life-sim inspired by *Stardew Valley*, *A Short Hike*, and *Tunic*.

The project targets an **App Store Game of the Year** standard of craft in the browser:

- **Immediate visual awe**: Crisp, stable 3D pixel art with real-time day/night lighting, warm-ink depth/normal outlines, stepped shadows, wind-swaying foliage, depth-aware pixel water, and glowing nighttime lanterns.
- **Authentic cozy farming rhythm**: Designed for relaxed, multi-session play in the browser with reliable persistence (auto-save on sleep plus on-demand mid-day save/resume across 3 slots). Seasons unfold at a generous **14 days per season (56 days per year)** so crop planning, weather, friendships, upgrades, and homestead decorating feel unhurried and deeply rewarding.
- **Tactile game feel (Juice)**: Every hoe strike, watering arc, tree chop, ore spark, fish bite, harvest pop, and coin cascade is tuned with animation timing, particles, hit-stop, micro-shake, and responsive audio from early development.
- **Self-contained craft with zero external runtime dependencies**: All 3D textures, palette-locked portraits, audio synthesis, and localization ship cleanly inside the static frontend bundle with zero backend or external CDN dependencies.

### Scope & Constraints

- **Platform**: Modern desktop web browsers (Chrome, Safari, Firefox, Edge). Static frontend build; no backend server required.
- **Input**: Desktop keyboard and mouse only. No touch controls, virtual joysticks, or mobile layout compromises.
- **Distribution**: Browser-playable web application only. No app store packaging, monetization, telemetry, or online multiplayer.
- **Localization**: First-class bilingual UI (`zh-CN` default with instant `en` toggle) backed by a strongly typed i18n dictionary verified for 100% key parity.

---

## 2. Visual Direction & Art Bible

### 2.1 Camera & Perspective

- **Projection**: True `OrthographicCamera` at a 45-degree isometric azimuth (`45°`, `135°`, `225°`, `315°`) and visually tuned elevation (`36°`–`40°`) so crop rows, fences, roofs, and rivers read cleanly without hiding tiles behind structures.
- **Four-Way 90° Rotation**: Players press `Q` / `E` for a brisk, smoothly eased 90° camera spin (`~0.35s`) around the player, turning true 3D depth into an active joy for discovering paths, decorating, and framing shots.
- **Texel-Snapped Stability**: During normal camera movement, camera coordinates snap to screen-space texel increments with overscan-backed sub-pixel presentation so world geometry has zero edge crawl. Snapping suspends cleanly during the short `Q` / `E` rotation tween and re-locks immediately on settle.
- **Occlusion Dither Cutout**: When roofs, cliff walls, or tree canopies come between the camera and the player, a soft 4x4 Bayer dither mask opens cleanly around the player silhouette and active target tile.

### 2.2 Resolution, Texel Density & Filtering

- **Unified Texel Density**: `1.0` world unit (1 farm tile) maps strictly to `16x16` surface texels across terrain, buildings, props, crops, and furniture. Avoid mixed pixel scales ("mixels").
- **Internal 3D Pixel Buffer**: Fixed logical vertical resolution `H_low = 320` (aspect-matched horizontally, plus 2px overscan margin on each side), upscaled crisply to the desktop viewport.
- **45°-Safe Texture Sampling**: Ground and architectural atlases use `fwidth`-clamped sharp pixel-art filtering inside the surface shader rather than raw `NearestFilter`, eliminating diagonal Moire shimmer on 45-degree rotated ground tiles while preserving razor-sharp texel edges. Ground textures favor low-contrast painterly grain, letting 3D grass tufts, elevation ledges, shadows, and props carry detail.
- **Crisp High-DPI UI Overlay**: All HUD elements, Chinese/Latin typography, inventory grids, ledgers, maps, and character portraits render in an independent React overlay above the 3D canvas so text and icons stay tack-sharp at any desktop DPI.

### 2.3 Master Albedo Palette (Warm Pastoral 32-Color Set)

The 32-color palette governs **surface albedos, portraits, and UI styling** to enforce color harmony across the entire game. Real-time stepped directional lighting, tinted shadows, atmospheric fog, and warm emissive point lights modulate these albedos dynamically so dusk, rain, and lantern-lit nights feel lush without harsh color banding.

- **Spring Foliage & Grass**: `#8ec05a`, `#629c44`, `#3e7338`, `#264c30`, blossom `#f4a8b8`, `#ffd8e2`
- **Summer Shift**: deep emerald `#4e9644`, `#2d6b34`, sunflower gold `#f2c144`, firefly glow `#e8ff7a`
- **Autumn Shift**: ochre `#d8943a`, maple crimson `#c44d34`, warm bark `#6e442c`, golden grass `#c9a44c`
- **Winter Shift**: snow highlight `#eef5fa`, snow shadow `#bfd3e6`, pine `#2e5c4a`, ice `#8cc6dc`
- **Earth & Soil**: dry tilled `#8c5d3c`, wet tilled `#4f3222`, stone `#8c8f96`, dark stone `#545863`, sand `#dec28c`
- **Architecture**: cream plaster `#efe4cf`, warm cedar `#a86a3d`, roof terracotta `#b84a39`, slate `#485468`
- **Water**: shallow `#5ec2c6`, mid `#368ba8`, deep `#215375`, foam `#e8f8fa`
- **Lighting & Emissives**: warm lantern `#ffb84d`, hearth `#ff7b3b`, dusk violet `#56487a`, night ambient `#1f2747`

### 2.4 Stylized Lighting, Outlines & Atmosphere

- **Stepped Cel Shading**: Quantize `N dot L` into 4 crisp brightness bands with subtle 4x4 Bayer dithering across band boundaries and warm-cool shadow tinting (cool indigo-violet shadows, warm golden sunlight).
- **Selective Depth & Normal Outlines**: Outer silhouettes darken gently toward the scene's warm-dark shadow ink (never pure `#000000`) and convex architectural/stone creases pick up crisp highlights. Thin foliage (grass tufts, flowers), particles, and water are explicitly excluded from the edge-detection mask so vegetation stays clean and noiseless.
- **Dynamic Day/Night Arc**: Continuous sun trajectory, shadow length, sky ambient color, and color grade across Dawn (`06:00`), Morning (`09:00`), Noon (`12:00`), Golden Hour (`17:00`), Dusk (`19:30`), and Night (`21:00–24:00`).
- **Nighttime Warmth**: Farmhouse windows, village street lamps, player-placed lanterns, fireflies, and the Lantern Shrine cast warm dynamic point lights with a subtle half-res emissive glow restricted strictly to nighttime light sources.
- **Living World Motion**: Vertex wind sway on grass, crops, and tree crowns; depth-aware shoreline foam, animated caustics, and pixel specular glints on water; drifting cloud shadows; rising chimney smoke.

### 2.5 Portraits & Visual Asset Craft

- **Studio-Grade Pixel Portraits**: All 4 townsfolk (plus optional player avatar) have dedicated palette-quantized pixel portraits (neutral, happy, surprised expressions) produced offline during development and committed as crisp static PNG assets under `public/assets/portraits/`. This keeps the build 100% self-contained with zero runtime external calls while achieving authentic studio portrait craft rather than procedural geometric faces.

---

## 3. World Design

The valley comprises **four handcrafted outdoor zones** plus the **enterable Farmhouse interior**, connected via brisk cozy iris/cross-fade transitions that preserve continuous time, weather, and adaptive music:

### 3.1 Glimmer Homestead (微光农庄) — 36 x 32 tiles
- **Farmhouse (Exterior & Enterable Interior)**: Interior includes Bed (sleep & morning checkpoint save), crackling Fireplace, Valley Trophy Shelf (visibly populates as Restoration stages and collections complete), and Weathervane/Almanac desk.
- **Fertile Terraces**: Generous central farmable field initially dotted with weeds, twigs, pebbles, and wildflowers so clearing and shaping your farm feels personal and satisfying.
- **Pond & Stone Well**: Animated watering-can refill points and tranquil homestead reflections.
- **Shipping Bin & Workbench**: Placed beside the farmhouse porch for smooth morning/evening loops.
- **Homestead Restoration Sites**:
  - **Chicken Coop Pad** (west meadow) — rebuilt in Restoration Stage 2 with a fenced yard and an accessible sheltered **Porch Egg Nest Box** and **Hay Trough** (so collecting eggs and feeding chickens stays fluid without an unnecessary indoor transition).
  - **Hilltop Windmill Ruin** (northwest bluff) — restored in Restoration Stage 3 into a functional spinning windmill that mills Golden Wheat into Artisan Flour and Chicken Hay.
- **Exits**: North road to Brookside Square; East path to Breezy Riverbank; South broken stone bridge to Whispering Woods & Quarry.

### 3.2 Brookside Square (溪畔广场) — 32 x 28 tiles
- **Mina's Seed & General Store**: Seasonal seeds, snacks, chicken purchases, hay, and fishing rod upgrade; also accepts direct item sales for same-day liquidity.
- **Bram's Smithy**: Tool upgrades (Copper and Gold tiers using ore/bars + coins) and farm construction commissions.
- **Community Bulletin Board**: Posts 1–2 rotating villager requests with coin and friendship rewards.
- **Central Fountain & Festival Plaza**: Social hub and venue for Day 14 seasonal festivals.
- **Villager Cottages & Cobblestone Lanes**: Warm lantern-lit townscape at dusk.

### 3.3 Breezy Riverbank (微风河岸) — 28 x 24 tiles
- **Wooden Fishing Pier & Stepping Stones**: Scenic river bends with rushing water shader, lily pads, and deep-pool hotspots.
- **Foraging Meadow**: Spawns seasonal berries, herbs, wild flowers, and mushrooms daily.
- **Sora's Easel Overlook**: Riverbend painting spot where Sora sets up on sunny afternoons.

### 3.4 Whispering Woods & Quarry (幽林采石场) — 30 x 26 tiles
- **Gated Progression**: Unlocks upon repairing the Southern Stone Bridge (Restoration Stage 1).
- **Resource Nodes**: Tall hardwood pines, regenerating stone, coal, copper ore, and gold ore boulders, plus rare forest forageables.
- **Glimmer Lantern Shrine (微光灯龛)**: Ancient stone sanctuary overlooking a waterfall; centerpiece of Restoration Stage 4 and the Lantern Night Festival.

---

## 4. Core Gameplay Systems

### 4.1 Controls & Desktop Ergonomics

Every binding is conflict-free and designed for desktop keyboard + mouse:

- `WASD` / Arrow Keys: Move aligned to current screen axes (automatically remapped after `Q` / `E` camera rotation). Hold `Shift` to stroll slowly.
- `Mouse Cursor`: Projects onto the 3D tile grid with a clear pixel tile reticle (warm green highlight in range, subtle outline out of range).
- `Left Click` / `Space`: Primary action — swing tool, plant seed, eat food, place craftable, or charge Copper (`1x3`) / Gold (`3x3`) Hoe and Watering Can AOE with live tile-footprint preview.
- `Right Click` / `F`: Contextual interact — harvest ripe crops, pick up forage, talk to NPCs, pet chickens, collect eggs, use machines/shipping bin/workbench, open doors/shops/chests.
- `G`: Gift currently held item to an adjacent villager (explicit key prevents accidental gifting when trying to talk).
- `1–9` / Mouse Wheel: Select hotbar slot.
- `Q` / `E`: Smooth 90° CCW / CW camera rotation.
- `Tab` / `I`: Open Journal (Inventory, Crafting, Almanac, Restoration Tracker).
- `C`: Open Crafting tab directly.
- `M`: Open Valley Map (shows zones, player marker, and live villager positions).
- `P`: Photo Mode (hides HUD, enables smooth zoom/framing and PNG screenshot download).
- `N` (or HUD speaker icon): Instant audio mute toggle.
- `Esc`: Pause menu (Save Now, Load Slot, Audio Mixer, Language `中文`/`EN`, JSON Backup).

### 4.2 Time, 14-Day Four-Season Calendar & Weather

- **Clock**: Day runs `06:00` to `24:00` (18 in-game hours). `10` in-game minutes = `6.5` real seconds (~11.7 real minutes for a full unhurried day; players can sleep at any hour to advance). Time pauses in dialogue, shops, journal/crafting menus, fishing catch celebrations, and pause screen.
- **Gentle Pass-Out**: Reaching `24:00` or `0` stamina fades gently to sleep; the player wakes at `06:00` in bed with `70%` stamina and a warm note from Elder Oren (never deletes items or soft-locks).
- **14-Day Four-Season Calendar (2 Weeks per Season, 56 Days per Year)**:
  - **Spring (Days 1–14)**: Cherry Blossom Breeze. Day 14: **Blossom Picnic** in Brookside Square.
  - **Summer (Days 1–14)**: Lush Sun & Firefly Nights. Day 14: **Firefly Fishing Derby** at Breezy Riverbank.
  - **Autumn (Days 1–14)**: Amber Maple & Harvest Gold. Day 14: **Autumn Harvest Tasting** in Brookside Square.
  - **Winter (Days 1–14)**: Quiet Snow & Hearth Glow. Day 14: **Glimmer Lantern Night Festival** at the Shrine / Square.
- **Deterministic Weather Forecast**: Announced via the Farmhouse Weathervane each morning (including next-day forecast so players can plan tool upgrades and watering!):
  - **Sunny**: Crisp golden shadows, butterflies/bees; outdoor chickens graze automatically without consuming hay.
  - **Breezy**: Seasonal petals, falling maple leaves, or drifting snow flurries; swelling wind ambience.
  - **Rainy (Spring–Autumn) / Snowfall (Winter)**: Rain automatically waters all outdoor tilled soil, triggers puddle ripples and gentle rain music, and keeps villagers under roofs or indoors.

### 4.3 Tools, Stamina & Upgrades

Base stamina: `100`. Restored by eating crops, artisan goods, shop snacks, or sleeping.

| Tool | Function | Basic (Rusty) | Copper Upgrade (5 Copper Bars + 500g) | Gold Upgrade (5 Gold Bars + 1,200g) |
| :--- | :--- | :--- | :--- | :--- |
| **Hoe** | Till soil / dig forage spots | 1x1 tile, 2 stamina | Hold to charge `1x3` line | Hold to charge `3x3` square |
| **Watering Can** | Water soil (cap: `24 / 40 / 64`) | 1x1 tile, 2 stamina | Hold to charge `1x3` line | Hold to charge `3x3` square |
| **Axe** | Chop twigs, trees, hardwood | 4 hits/tree | 2 hits/tree; chops hardwood | 1 hit/tree; fast hardwood |
| **Pickaxe** | Mine rocks, coal, ore, untill | 3 hits/rock | 2 hits; breaks copper veins fast | 1 hit; breaks gold veins fast |
| **Sickle** | Clear weeds; sweep-harvest wheat & ripe crops | 0 stamina, 1x1 sweep | — | — |
| **Fishing Rod** | Cast into river, pond, or waterfall | Standard reel zone | **Artisan Rod** (shop, 600g): +30% wider catch zone & higher Star-fish odds | — |

Tool upgrades commissioned at Bram's Smithy complete **next morning** (1-day turnaround, announced by Bram) so upgrading feels meaningful without stalling the player for half a season.

### 4.4 Crops (14 Seasonal Varieties — Balanced for 14-Day Seasons)

Every crop has **4–5 handcrafted 3D growth stages** (seeded mound, sprout, leafy growth, budding, ripe with gentle harvest shimmer). Harvested crops, eggs, and fish can roll **Star Quality (`★`, 1.5x sell price)** boosted by fertilizer/scarecrow aura and high friendship/skill.

Out-of-season outdoor crops wither cleanly on Day 1 of the new season **except** cross-season varieties (`Sweet Corn` and `Golden Wheat` carry cleanly from Summer into Autumn). Every crop can complete at least two full harvests (or multiple regrow cycles) when planted early in its 14-day season, and remains profitable even when planted mid-season.

- **Spring (4 Varieties)**
  1. **Turnip (白萝卜)**: 20g seed, **3 days**, sells 50g (`+30g`, 10g/day) — brisk Day 1 hook; first harvest arrives Day 4 with 10 days left in Spring.
  2. **Potato (土豆)**: 35g seed, **4 days**, sells 70g (25% chance to yield a bonus Potato).
  3. **Tulip (郁金香)**: 35g seed, **4 days**, sells 95g (beloved gift by Mina & Sora; boosts farm charm).
  4. **Strawberry (草莓)**: 80g seed, **5 days** (regrows every **3 days**), sells 65g — yields 3 harvests from Day 1 (195g) or 2 harvests from Day 4 (130g).
- **Summer (4 Varieties)**
  5. **Sunburst Melon (日光甜瓜)**: 80g seed, **6 days**, sells 240g (`+160g`) — two full harvests possible in a 14-day summer.
  6. **Blueberry (蓝莓)**: 80g seed, **6 days** (regrows every **3 days**, yields 3 berries), sells 30g each (90g/harvest).
  7. **Sweet Corn (甜玉米)**: 100g seed, **6 days** (regrows every **3 days**, **survives into Autumn**), sells 55g — long-horizon workhorse across 28 days.
  8. **Golden Wheat (金麦)**: 30g seed, **3 days** (harvested with Sickle, **survives into Autumn**), sells 55g raw OR mills in the restored Windmill into **Artisan Flour (130g)** + **1 Hay**.
- **Autumn (3 New Varieties + Corn & Wheat Carryover)**
  9. **Sweet Yam (红薯)**: 40g seed, **4 days**, sells 110g (`+70g`).
  10. **Cranberry (蔓越莓)**: 90g seed, **5 days** (regrows every **3 days**, yields 2 berries), sells 45g each (90g/harvest).
  11. **Golden Pumpkin (金南瓜)**: 100g seed, **6 days**, sells 290g (`+190g`) — Autumn's crowning crop; two harvests possible per season.
- **Winter (3 Frost-Adapted Varieties — Active, Cozy Winter Farming)**
  12. **Frost Radish (霜雪萝卜)**: 30g seed, **3 days**, sells 80g (`+50g`).
  13. **Snowdrop Herb (雪铃草)**: 50g seed, **4 days**, sells 135g (`+85g`, loved gift & artisan ingredient).
  14. **Starlight Root (星光根)**: 90g seed, **6 days**, sells 270g (`+180g`, prized preserve & Shrine offering).

### 4.5 Fishing Mini-Game

Available at Breezy Riverbank pier, homestead pond, and Quarry waterfall pool:

1. **Cast**: Hold `Left Click` / `Space` to fill a smooth power bar; release to arc the bobber into the water with concentric pixel splash rings. Deeper casts boost rare and Star-quality fish odds.
2. **Bite**: After a 2–5s suspense pause, ripples pulse, a crisp `!` pops above the player with a chime, and the bobber plunges. Press within 1.2s to hook.
3. **Tension Catch**: A crisp vertical pixel bar appears beside the player. Hold `Left Click` / `Space` to accelerate the catch zone upward; release to let it sink with tactile bounce. Keeping the fish inside fills the capture meter; a "Perfect Catch" (never losing meter) upgrades the fish to **Star Quality (`★`)**.
4. **8 Seasonal & Weather-Reactive Fish**:
   - *Brook Minnow* (All seasons, gentle)
   - *Silver Carp* (Spring/Summer, steady)
   - *Rainbow Trout* (Spring/Autumn sunny, brisk)
   - *Sun Perch* (Summer daytime, darting)
   - *Autumn Salmon* (Autumn river, strong surges)
   - *Moonlit Catfish* (Any season after `19:00`, heavy sinker)
   - *Raindrop Koi* (Rainy days, graceful curves)
   - *Glimmer Sturgeon* (Quarry waterfall or Winter, thrilling flagship catch)

### 4.6 Livestock, Milling & Artisan Crafting

- **Chicken Coop (Unlocked in Restoration Stage 2)**:
  - Houses up to 4 3D pixel chickens (Cream, Chestnut, Charcoal Silkie, Golden).
  - On sunny/breezy mornings (Spring–Autumn), chickens waddle out into the fenced yard, peck grass (self-fed), and hop with a floating heart when petted (`Right Click`).
  - On rainy or winter days, chickens stay snug inside the warm-lit coop window and eat Hay placed in the outdoor Coop Trough (1 Hay/chicken/day, bought from Mina or produced by milling Wheat).
  - Fed chickens lay an **Egg** (or **Golden Egg** at 4+ hearts) in the covered **Porch Egg Nest Box** each morning.
- **Restored Hilltop Windmill (Unlocked in Restoration Stage 3)**:
  - Drop `Golden Wheat` into the Windmill hopper; next morning collect `Artisan Flour` (130g, edible stamina restore, loved gift) and `1 Hay` per Wheat milled.
  - Visually restores rotating 3D windmill sails overlooking the homestead.
- **12 Cohesive Craftables & Placeables** (every recipe uses real gathered/smelted materials with zero orphan mechanics):
  1. **Stone Furnace (石制熔炉)**: Smelts `3 Copper Ore + 1 Coal` -> `Copper Bar`, or `3 Gold Ore + 1 Coal` -> `Gold Bar` (4 in-game hours).
  2. **Basic Sprinkler (基础洒水器)**: Waters 4 cardinal neighbors every morning (`10 Wood + 1 Copper Bar`).
  3. **Quality Sprinkler (高级洒水器)**: Waters all 8 surrounding tiles every morning (`1 Copper Bar + 1 Gold Bar`).
  4. **Preserve Jar (果酱发酵桶)**: Turns any crop or forage fruit into Artisan Jam / Pickles (`~2.2x` base value, 18 in-game hours).
  5. **Mayonnaise Machine (蛋黄酱机)**: Turns Egg / Golden Egg into Artisan Mayo / Gold Mayo (`~2.4x` value, 6 in-game hours).
  6. **Warm Lantern Post (暖光木灯柱)**: Emits real warm dynamic point light at dusk/night (`8 Wood + 1 Coal`).
  7. **Cedar Fence (雪松木篱笆)**: Auto-connects cleanly to adjacent fences in 3D (`2 Wood`).
  8. **Cobblestone Path (鹅卵石小径)**: Auto-tiling path with stone footsteps and `+12%` walk speed (`2 Stone`).
  9. **Wooden Deck Path (木质栈道)**: Auto-tiling warm timber path with hollow wood footsteps and `+12%` speed (`2 Wood`).
  10. **Storage Chest (储物木箱)**: 24-slot farm storage with customizable color tag (`25 Wood`).
  11. **Seasonal Flower Planter (四季花箱)**: Decorative planter whose blooms change automatically each season (`8 Wood + 2 Stone`).
  12. **Garden Scarecrow (田园稻草人)**: Cozy charm landmark that boosts **Star-Quality (`★`) harvest odds by +15%** within a 5-tile radius and attracts ambient songbirds (no punitive random crop theft!).

### 4.7 Townsfolk, Schedules & Narrative

Four memorable villagers with studio-grade pixel portraits (3 expressions each), daily/weather schedules, 5 friendship hearts, loved gifts (all 100% obtainable in-game), and dialogue adapting to season, weather, friendship tier, and Restoration progress:

1. **Mina (米娜) — Botanist & Seed Shopkeeper**
   - Warm, enthusiastic about heirloom seeds and valley ecology.
   - *Schedule*: Opens General Store (`08:00–17:00`), tends plaza flowerbeds at dusk (`17:00–20:00`, or reads indoors in rain), rests at cottage at night.
   - *Loved Gifts*: Tulip, Strawberry Jam, Snowdrop Herb.
2. **Bram (布拉姆) — Blacksmith & Master Mason**
   - Gruff voice, soft heart; built the southern stone bridge in his youth and dreams of hearing the quarry ring again.
   - *Schedule*: Works forge (`08:00–16:00`), stands by the southern bridge overlook at sunset (`16:30–19:30`), rests by hearth at night.
   - *Loved Gifts*: Copper Bar, Golden Pumpkin, Artisan Pickles.
3. **Sora (索拉) — Wandering Painter & Master Angler**
   - Dry wit, deeply observant; settled in Glimmerbrook chasing the exact hue of twilight on river water.
   - *Schedule*: Slow morning (`09:30`), paints at Breezy Riverbank on sunny afternoons (or shelters under the store awning in rain), fishes at dusk (`18:00–21:00`).
   - *Loved Gifts*: Raindrop Koi, Blueberry, Tulip.
4. **Elder Oren (奥伦爷爷) — Retired Millwright & Historian**
   - Gentle mentor who welcomes the player on Day 1 and remembers when the valley's Windmill and Lantern Shrine shone bright.
   - *Schedule*: Strolls Brookside fountain in morning (`07:30–12:00`), visits the Hilltop Windmill in afternoon (`13:00–17:30`), lights square lanterns at dusk (`18:00–20:30`).
   - *Loved Gifts*: Artisan Flour, Golden Egg, Starlight Jam.

### 4.8 The 4-Stage Valley Restoration Arc & Seasonal Festivals

Provides satisfying medium- and long-term milestones while preserving open-ended sandbox play afterward:

1. **Stage 1 — Repair the Southern Stone Bridge**: Deliver `35 Wood`, `25 Stone`, and `400g` at the broken bridge post. Cutscene repairs the 3D lantern-lined stone bridge, unlocking Whispering Woods & Quarry.
2. **Stage 2 — Rebuild the Homestead Coop**: Commission at Bram's Smithy with `50 Wood`, `25 Stone`, `5 Copper Bars`, and `800g`. Builds the 3D Coop with 1 starter chick (additional chicks purchasable from Mina).
3. **Stage 3 — Restore the Hilltop Windmill**: Commission with `60 Wood`, `30 Stone`, `6 Copper Bars`, `4 Gold Bars`, and `1,500g`. Restores spinning 3D windmill sails, unlocks the Wheat -> Flour + Hay hopper, and hangs festive bunting across Brookside Square.
4. **Stage 4 — Relight the Glimmer Lantern Shrine**: Offer 1 valley masterpiece from each pillar at the Quarry Shrine (1 Artisan Jam/Pickles, 1 Rare or Star-Quality Fish, 1 Golden Egg or Gold Bar, 1 Star-Quality Seasonal Crop). Triggers the animated **Glimmer Lantern Celebration** with floating paper sky lanterns, gathered townsfolk, a permanent glowing Valley Trophy in the farmhouse, and seamless continuation into endless cozy sandbox play.

- **Day 14 Seasonal Festivals**: Each season culminates on Day 14 (`10:00–18:00`) with a festive town gathering, unique plaza decorations, special villager dialogues, and a cozy seasonal activity (Spring Blossom Picnic, Summer Firefly Fishing Derby, Autumn Harvest Tasting with crop showcase, Winter Glimmer Lantern Night).

### 4.9 Game Feel ("Juice") Requirements

- **Hit-Stop & Micro-Shake**: 30–45ms animation hold plus crisp 1–2px directional camera impulse on tree chops, rock breaks, and fish hooks.
- **Pop & Magnet Pickup**: Harvested crops, logs, and ores burst in a parabolic arc with bounce, then curve magnetically into the player with rising pentatonic chime pitches.
- **Squash, Stretch & Silhouette Life**: Watered crops squash gently; petted chickens hop with pixel hearts; player leans subtly into acceleration and bobs on footstep cadence; trees wobble on each axe hit before toppling into split logs.
- **Ambient Micro-Fauna**: Butterflies (Spring/Summer), river dragonflies, shy hopping rabbits near wood edges, and songbirds perched on fences and scarecrows that flutter away when approached.
- **Day-End Shipping Ledger**: Warm wooden tally scroll animating each shipped category and total gold with cascading coin chimes before saving cleanly to sunrise.
- **Diegetic Day 1 Onboarding**: Starts Spring Day 1 with an arrival letter from Elder Oren on the table (`10 Turnip Seeds` + starter tools) and a subtle dismissible corner objective pill (`Clear & Till -> Plant -> Water -> Sleep`), never locking control behind modal tutorial popups.

---

## 5. Audio & Dynamic Soundscape Requirements

All audio is synthesized and sequenced in real time via the **Web Audio API** (zero external MP3 dependencies, instant load, crisp headroom limiting):

- **Core Foley (Delivered from Phase 2 onward)**:
  - Surface-aware footsteps (Grass, Dirt, Cobblestone, Wooden Deck/Bridge, Snow).
  - Tactile layered SFX: Hoe soil crunch, Watering splash, Axe wood thwack (pitch climbs slightly across hits into a satisfying timber crack + thud), Pickaxe metallic clink, Sickle grass swish, Bobber plop, Reel ratchet, Rising harvest pickup chime, Coin cascade, Door creak, Chicken soft cluck, UI wood click.
- **Adaptive Multi-Stem Soundtrack (Full DSP Craft)**:
  - Warm acoustic-meets-cozy-indie palette: Karplus-Strong plucked nylon guitar/kalimba, mellow detuned Rhodes electric piano, soft breathy flute lead, warm upright-style bass, all routed through a **procedurally generated stereo convolution reverb IR** and gentle master glue compressor so synthesis sounds lush and organic rather than dry or beepy.
  - Distinct melodic themes and harmonic modes for **Spring, Summer, Autumn, and Winter**.
  - **Time/Weather/Space Adaptation**: Strips back to gentle Rhodes + crickets/owl ambience at **Night**; engages a warm low-pass filter + layered pink-noise rain patter during **Rain** or **Indoors**; triggers joyful short fanfares on Star harvests, rare fish, tool upgrades, and Restoration milestones.
- **Audio Controls**: Master, Music, and SFX sliders in settings plus instant mute (`N` or HUD icon).

---

## 6. Persistence, UX & Performance Targets

- **Multi-Session Save System**:
  - Backed by **IndexedDB** (with automatic `localStorage` fallback), schema versioning, migrations, and corruption recovery.
  - **3 Named Save Slots** plus automatic morning checkpoint save on sleeping **and** on-demand **mid-day Save & Resume** (serializes exact player tile/position, clock minute, stamina, active machines, NPC states, and world tiles so players can close the browser anytime without losing progress).
  - Manual **JSON Export / Import** backup in settings.
- **Collection Almanac**: Tracks discovered Crops, Fish, Forage/Minerals, and Artisan Goods (including Star-quality stamps) with silhouette reveals and completion stats.
- **Live 3D Title Diorama**: Launches directly into a living, sun-dappled 3D homestead scene with slow drifting cloud shadows and minimalist floating menu (`Continue`, `New Valley`, `Load Slot`, `中文 / EN`); pressing Play smoothly transitions the camera directly onto the player with no jarring cut.
- **Performance Target**: Locked `60 FPS` on Apple Silicon integrated GPUs and mid-range desktop GPUs, `< 120` draw calls per frame, `< 6ms` JS frame budget, and zero memory leaks across extended sessions and zone transitions.

---

## 7. Award-Bar Acceptance Criteria

The build is complete only when all of the following pass via automated tests, production build, and live browser inspection:

1. Opening the app presents a breathtaking, rock-solid 3D pixel farm diorama with warm-ink outlines, zero edge shimmer during motion, silky `Q`/`E` camera rotation, depth-aware pixel water, and razor-sharp bilingual UI (`zh-CN` & `en`).
2. Full cozy multi-season loop works end-to-end with zero soft-locks and verified economic balance: clear, hoe, plant, water, sleep, harvest 14 crops (including Star quality and Summer->Autumn carryover), smelt ore, upgrade tools, craft sprinklers/lanterns/machines, fish 8 species, raise chickens, mill wheat, befriend all 4 villagers (with studio-grade pixel portraits), celebrate Day 14 festivals, and complete all 4 Restoration stages.
3. Mid-day save/resume, morning sleep auto-save, 3 slots, and JSON export/import round-trip losslessly across browser reloads.
4. All 4 seasons and weather states look unmistakably atmospheric, especially Dawn mist, Golden Hour long shadows, Rainy nights with glowing lanterns, and Winter snowfall.
5. Adaptive Web Audio soundtrack and Foley sound warm, musical, and free of clicks or clipping.
6. All Vitest suites (simulation, economy invariants, i18n parity, save migrations), ESLint architectural boundaries, strict `tsc && vite build`, and live browser visual audits pass with zero console errors.
