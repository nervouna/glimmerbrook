# Glimmerbrook (微光溪谷)

A browser-playable, 45° orthographic 3D pixel-art farming RPG built with TypeScript, Three.js (WebGL2), React 19, Zustand, and Vitest. Everything runs locally in a static frontend bundle with zero external runtime assets or backend dependencies.

## Highlights

- **5-Pass 320p WebGL2 Pixel Renderer**: Renders at a logical `320p` height with `2px` overscan padding and texel-snapped orthographic camera motion, `fwidth`-clamped anti-Moire pixel filtering, selective normal/object-ID warm-ink outlines, depth-aware animated pixel water with shoreline foam, stepped cel lighting and shadows, pooled nighttime point lights with half-res emissive glow, 4×4 Bayer player occlusion cutout, and vertex wind sway.
- **Living Valley & Full Farming RPG Loop**:
  - **5 Handcrafted Spaces**: Four interconnected outdoor zones (Glimmer Homestead, Brookside Square, Breezy Riverbank, and Whispering Woods & Quarry) plus an enterable firelit Farmhouse interior with Bed, Fireplace, Weathervane Desk, and Valley Trophy Shelf.
  - **14-Day 4-Season Calendar & Weather**: Spring, Summer, Autumn, and Winter (56 days/year) with Sunny, Breezy, and Rainy/Snowfall forecasts, automatic rain watering, and continuous Dawn-to-Night lighting.
  - **14 Crops & Fishing**: Multi-stage 3D crops (including Summer→Autumn `Sweet Corn` and `Golden Wheat` carryover, Star `★` 1.5× quality, and Copper `1×3` / Gold `3×3` charged AOE tools) plus a timing-and-tension fishing mini-game with 8 seasonal/weather fish species.
  - **Townsfolk, Livestock & Crafting**: Four villagers (Mina, Bram, Sora, Elder Oren) with build-time palette-quantized studio pixel portraits (`public/assets/portraits/`, 3 expressions each), schedules, Bulletin Board requests, and gifting; Chicken Coop with sunny outdoor grazing, hay trough, and porch nest box; restored Hilltop Windmill milling Wheat into Artisan Flour and Hay; and 12 craftable machines and homestead placeables.
  - **4-Stage Valley Restoration & Seasonal Festivals**: Repair the Southern Stone Bridge, build the Homestead Coop, restore the Hilltop Windmill, and relight the Glimmer Lantern Shrine for the Sky-Lantern finale, alongside 4 Day 14 Seasonal Festivals (Blossom Picnic, Firefly Fishing Derby, Autumn Harvest Tasting, and Glimmer Lantern Night).
- **Procedural Web Audio Soundscape**: Real-time surface-aware Foley synthesis and an adaptive multi-stem Web Audio soundtrack featuring Karplus-Strong plucked acoustic guitar/kalimba, detuned Rhodes chords, breathy flute melody, warm upright bass, and a synthetic stereo convolution reverb IR that smoothly crossfades across seasons, nightfall, rain/snow, interiors, and festivals.
- **Presentation, Collection & Persistence**: Live 3D Title Diorama with seamless camera swoop into play, 4-category Collection Almanac (51 collectibles with `★` Star Stamps), Photo Mode (`P`) with optional postcard frame and PNG export, 3-slot IndexedDB persistence (`localStorage` fallback) supporting automatic sleep checkpoints, on-demand mid-day Save & Resume, JSON Backup export/import, and instant `zh-CN` / `en` bilingual switching.

## Quick Start

Requires **Node.js 20+** and **npm**.

```bash
npm install
npm run dev
```

Open the local Vite URL printed in the terminal in a modern desktop browser (Chrome, Safari, Firefox, or Edge).

### Build & Verification Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the local Vite development server |
| `npm run build` | Run strict TypeScript check (`tsc --noEmit`) and production Vite bundle |
| `npm run preview` | Serve the production `dist/` bundle locally |
| `npm test` | Run the full Vitest simulation, economy, i18n, audio, render-math, and save test suites |
| `npm run lint` | Run ESLint across the repository (including pure `src/sim/` import boundary rules) |

## Desktop Controls

| Input | Action |
| :--- | :--- |
| `WASD` / Arrow Keys | Move along current camera screen axes (hold `Shift` to stroll) |
| `Space` / Left-Click | Primary action (use tool, charge Copper/Gold AOE, plant seed, eat food, place item, cast/reel fishing rod) |
| `F` / Right-Click | Contextual interact (harvest crops, forage, talk to villagers, pet chickens, collect eggs, use machines/shipping bin/doors) |
| `Q` / `E` | Smooth 90° counter-clockwise / clockwise camera rotation |
| `1`–`9` / Mouse Wheel | Select hotbar slot |
| `Tab` / `I` | Open Valley Journal (Inventory, Crafting, Almanac, Restoration) |
| `C` | Open Journal directly on the Crafting tab |
| `M` | Open interactive Valley Map with live player and villager positions |
| `G` | Gift held item to an adjacent villager |
| `P` | Toggle Photo Mode (zoom, `Q`/`E` rotate, postcard frame toggle, PNG capture) |
| `N` | Toggle audio mute |
| `Esc` | Open Pause Menu (Save Now, 3-slot Load, Audio Mixer, `中文`/`EN`, JSON Export/Import) or close active overlay |

## Deterministic QA Harness

Append `?qa=1` to the URL to enable the deterministic inspection bridge (`window.__GLIMMER_QA__`) and jump directly to specific zones, seasons, lighting states, or showcase presets:

```text
/?qa=1&preset=almanac_preview&telemetry=1&lang=en
/?qa=1&preset=golden&season=autumn&day=8&weather=breezy&telemetry=1
/?qa=1&zone=quarry&season=winter&minute=20:00&yaw=1&hud=0
```

| Parameter | Values |
| :--- | :--- |
| `qa` | `1` or `true` (enables query overrides and `window.__GLIMMER_QA__`) |
| `preset` | `dawn`, `noon`, `golden`, `rainy_night`, `lantern_night`, `winter_snow`, `occlusion_test`, `farming_showcase`, `farmhouse_interior`, `ledger_preview`, `square_dusk`, `riverbank_golden`, `quarry_shrine`, `summer_homestead`, `autumn_homestead`, `fishing_demo`, `fishing_caught`, `townsfolk_dialogue`, `craft_coop_showcase`, `shop_preview`, `journal_crafting_preview`, `restoration_windmill`, `restoration_finale`, `festival_spring`, `festival_summer`, `festival_autumn`, `festival_winter`, `title_diorama`, `almanac_preview`, `photo_mode_preview` |
| `zone` | `homestead`, `farmhouse`, `square`, `riverbank`, `quarry` |
| `season` | `spring`, `summer`, `autumn`, `winter` |
| `day` | `1`–`14` |
| `minute` | `0`–`1440` or `HH:MM` (e.g. `17:30`) |
| `weather` | `sunny`, `breezy`, `rainy` (renders as snowfall in Winter) |
| `yaw` | `0`, `1`, `2`, `3` (45°, 135°, 225°, 315° azimuth steps) |
| `hud` | `0` / `1` or `false` / `true` |
| `lang` | `zh-CN` (`zh`) or `en` |
| `telemetry` | `1` or `true` (shows live draw-call, triangle, frame-time, renderer, and state overlay) |

## Architecture & Specifications

The codebase enforces a strict one-way dependency boundary (`content/` → `sim/` → `game/` → `render/` | `audio/` | `ui/`), keeping `src/sim/` 100% pure TypeScript with zero Three.js, React, DOM, or Web Audio imports (verified mechanically by ESLint and Vitest).

- [Product Requirements & Game Design Document](docs/PRD.md)
- [Technical Architecture & 7-Phase Delivery Plan](docs/ARCHITECTURE.md)
- [Repository Guide & Engineering Rules](AGENTS.md)
