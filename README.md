<p align="center">
  <a href="https://nervouna.github.io/glimmerbrook/">
    <img src="docs/media/banner.png" alt="Glimmerbrook (微光溪谷): Play Live in Browser" width="100%" />
  </a>
</p>

<p align="center">
  <strong>Glimmerbrook v2.0.0 — A browser-playable 45° orthographic 3D pixel-art farming RPG with a 320p WebGL2 renderer, 6 interconnected zones, livestock ranching, Heart Events, playable festivals, procedural Web Audio soundtrack, gamepad/touch controls, accessibility suite, and Year 2+ Valley Mastery.</strong>
</p>

<p align="center">
  <a href="https://nervouna.github.io/glimmerbrook/"><img src="https://img.shields.io/badge/Play%20Live-GitHub%20Pages-f2a84b?labelColor=2c243b" alt="Play Live" /></a>
  <a href="https://github.com/nervouna/glimmerbrook/actions/workflows/ci.yml"><img src="https://github.com/nervouna/glimmerbrook/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/nervouna/glimmerbrook/actions/workflows/deploy-pages.yml"><img src="https://github.com/nervouna/glimmerbrook/actions/workflows/deploy-pages.yml/badge.svg" alt="Deploy to GitHub Pages" /></a>
  <a href="https://github.com/nervouna/glimmerbrook/releases"><img src="https://img.shields.io/github/v/release/nervouna/glimmerbrook" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-f2a84b" alt="License: MIT" /></a>
</p>

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/media/shot-golden-farming.png" alt="Golden-Hour Homestead farming in Spring" width="100%" />
      <br />
      <sub><strong>Golden-Hour Homestead</strong> (Spring): 320p texel-snapped plots, multi-stage 3D crops, and crisp HUD</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/media/shot-rainy-night.png" alt="Rainy lantern night at Glimmer Homestead" width="100%" />
      <br />
      <sub><strong>Rainy Lantern Night</strong>: pooled nighttime point lights, half-res emissive glow, rain streaks, and ripples</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/media/shot-windmill-autumn.png" alt="Restored Hilltop Windmill and Chicken Coop in Autumn" width="100%" />
      <br />
      <sub><strong>Autumn Windmill &amp; Coop</strong>: restored Hilltop Windmill milling grain, grazing hens, and crisp autumn palette</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/media/shot-winter-festival.png" alt="Glimmer Lantern Night festival in snowy Brookside Square" width="100%" />
      <br />
      <sub><strong>Glimmer Lantern Night</strong> (Winter Day 14): festival stalls, townsfolk gathering, snowfall, and wish lanterns</sub>
    </td>
  </tr>
</table>

## What's Inside (v2.0.0)

- **5-Pass 320p WebGL2 Pixel Renderer**: Logical `320p` height with `2px` overscan padding and texel-snapped 45° orthographic camera motion, `fwidth`-clamped anti-Moire pixel filtering, selective normal/object-ID warm-ink outlines, depth-aware animated pixel water with shoreline foam, stepped cel lighting and shadows, pooled nighttime point lights with half-res emissive glow, 4×4 Bayer player occlusion cutout, and vertex wind sway.
- **6-Zone Valley & Seasonal Farming RPG Loop**: Four outdoor zones (Glimmer Homestead, Brookside Square, Breezy Riverbank, Whispering Woods & Quarry), an enterable firelit Farmhouse interior, and the 10-floor **Glimmer Cavern** with 3 mineral strata, geode cracking at Bram's Smithy, and a shaft elevator; a 14-day 4-season calendar (56 days/year) with 14 crops, Star `★` quality, Summer→Autumn carryover, and Copper `1×3` / Gold `3×3` charged AOE tools; plus timing-and-tension fishing across 8 seasonal species.
- **Townsfolk, Heart Events & Farmhouse Kitchen**: Four townsfolk (Mina, Bram, Sora, Elder Oren) with build-time palette-quantized portraits, daily schedules, Bulletin Board requests, gifting, and **8 interactive 2♥ & 4♥ Heart Events** with memory replay; plus **12 Farmhouse Kitchen recipes** granting timed Speed, Luck, Fishing, Stamina Saver, and Blessing buffs.
- **Livestock Ranching, Farm Automation & Playable Festivals**: Chicken Coop, **Livestock Barn** with Sheep & Goats, Cheese Press & Loom artisan processing, restored Hilltop Windmill, **Glimmer Sprinklers, Auto-Collectors, Winter Braziers, and Rich Compost** for all-season farming, a 4-stage Valley Restoration arc, and **4 playable Day 14 seasonal mini-game festivals** (Blossom Petal Catch, Firefly Fishing Derby, Harvest Platter Tasting, and Wish Lantern Rhythm).
- **Year 2+ Valley Mastery Hall & Golden Crown**: Six permanent **Mastery Pillars** (Master Cultivator, Master Angler, Heart of the Valley, Hearth Master Chef, Deep Lantern Delver, Pastoral Master) in the Journal Mastery Hall — each granting `+10` permanent Max Stamina (up to `160`), `+3%` Valley sell multiplier (up to `+18%`), and a celebratory Valley Grant, culminating in the **Grand Master of Glimmerbrook** 3D Golden Crown atop the Farmhouse Trophy Shelf and a Year 2+ Spring Dawn welcome.
- **Mastered Acoustic Web Audio, Controls & Accessibility**: Adaptive multi-stem Karplus-Strong acoustic soundtrack with surface-aware Foley, stereo convolution reverb, and celebratory fanfares; full **Gamepad** support (standard mapping + stick/d-pad navigation) and responsive **Virtual Touch Controls**; plus an **Accessibility Suite** (Normal/Large HUD text scale, High Contrast mode, Fishing Assist, Reduced Motion, and Touch Controls toggle) alongside 3-slot IndexedDB persistence, 75-entry Collection Almanac, Photo Mode (`P`), and instant `zh-CN` / `en` switching.

## Play Now & Local Development

Play directly in your browser with zero installation:

> **[Play Glimmerbrook Live on GitHub Pages](https://nervouna.github.io/glimmerbrook/)**

Works in any modern desktop or mobile WebGL2 browser (Chrome, Safari, Firefox, or Edge).

### Run Locally

Requires **Node.js 20+** (tested on Node 24) and **npm**:

```bash
npm install
npm run dev
```

Open the local Vite URL printed in the terminal to play.

### Build, Test & Lint Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the local Vite development server |
| `npm run build` | Run strict TypeScript check (`tsc --noEmit`) and production Vite bundle |
| `npm run preview` | Serve the production `dist/` bundle locally |
| `npm test` | Run the full Vitest simulation, economy, i18n, audio, render-math, and save test suites |
| `npm run lint` | Run ESLint across the repository (including pure `src/sim/` import boundary rules) |

<details>
<summary><strong>Desktop, Gamepad &amp; Touch Controls</strong></summary>

| Input | Action |
| :--- | :--- |
| `WASD` / Arrow Keys / Left Stick | Move along current camera screen axes (hold `Shift` to stroll) |
| `Space` / Left-Click / Gamepad `A` | Primary action (use tool, charge Copper/Gold AOE, plant seed, eat food, place item, cast/reel fishing rod) |
| `F` / Right-Click / Gamepad `X` | Contextual interact (harvest crops, forage, talk to villagers, tend Coop/Barn, use machines/kitchen/trophy shelf) |
| `Q` / `E` / Bumpers `LB` / `RB` | Smooth 90° counter-clockwise / clockwise camera rotation |
| `1`–`9` / Mouse Wheel / D-Pad | Select hotbar slot |
| `Tab` / `I` / Gamepad `Y` | Open Valley Journal (Inventory, Crafting, Almanac, Restoration, Villagers, Mastery) |
| `C` | Open Journal directly on the Crafting tab |
| `M` | Open interactive Valley Map with live player and villager positions |
| `G` | Gift held item to an adjacent villager |
| `P` | Toggle Photo Mode (zoom, `Q`/`E` rotate, postcard frame toggle, PNG capture) |
| `N` | Toggle audio mute |
| `Esc` / Gamepad `Start` | Open Pause Menu (Save/Load, Audio Mixer, Accessibility, `中文`/`EN`, JSON Export/Import) or close active overlay |

</details>

<details>
<summary><strong>Deterministic QA Harness (<code>?qa=1</code>)</strong></summary>

Append `?qa=1` to the URL to enable the deterministic inspection bridge (`window.__GLIMMER_QA__`) and jump directly to specific zones, seasons, lighting states, or showcase presets:

```text
/?qa=1&preset=mastery_showcase&telemetry=1&lang=en
/?qa=1&preset=golden&season=autumn&day=8&weather=breezy&telemetry=1
/?qa=1&zone=cavern&minute=20:00&hud=0&a11y=1
```

| Parameter | Values |
| :--- | :--- |
| `qa` | `1` or `true` (enables query overrides and `window.__GLIMMER_QA__`) |
| `preset` | `dawn`, `noon`, `golden`, `rainy_night`, `lantern_night`, `winter_snow`, `occlusion_test`, `farming_showcase`, `farmhouse_interior`, `ledger_preview`, `square_dusk`, `riverbank_golden`, `quarry_shrine`, `summer_homestead`, `autumn_homestead`, `fishing_demo`, `fishing_caught`, `townsfolk_dialogue`, `heart_event_preview`, `craft_coop_showcase`, `shop_preview`, `journal_crafting_preview`, `restoration_windmill`, `restoration_finale`, `festival_spring`, `festival_summer`, `festival_autumn`, `festival_winter`, `title_diorama`, `almanac_preview`, `photo_mode_preview`, `kitchen_preview`, `cavern_strata`, `ranch_barn_showcase`, `winter_automation`, `mastery_showcase` |
| `zone` | `homestead`, `farmhouse`, `square`, `riverbank`, `quarry`, `cavern` |
| `season` | `spring`, `summer`, `autumn`, `winter` |
| `day` | `1`–`14` |
| `minute` | `0`–`1440` or `HH:MM` (e.g. `17:30`) |
| `weather` | `sunny`, `breezy`, `rainy` (renders as snowfall in Winter) |
| `yaw` | `0`, `1`, `2`, `3` (45°, 135°, 225°, 315° azimuth steps) |
| `hud` | `0` / `1` or `false` / `true` |
| `lang` | `zh-CN` (`zh`) or `en` |
| `touch` | `0` / `1` or `false` / `true` (force virtual touch controls overlay) |
| `a11y` | `0` / `1` or `false` / `true` (enable Large text, High Contrast, and Fishing Assist) |
| `telemetry` | `1` or `true` (shows live draw-call, triangle, frame-time, renderer, and state overlay) |

</details>

## Architecture & Specifications

The codebase enforces a strict one-way dependency boundary (`content/` → `sim/` → `game/` → `render/` / `audio/` / `ui/`), keeping `src/sim/` 100% pure TypeScript with zero Three.js, React, DOM, or Web Audio imports (verified mechanically by ESLint and Vitest).

- [Product Requirements & Game Design Document](docs/PRD.md)
- [Technical Architecture & 7-Phase Delivery Plan](docs/ARCHITECTURE.md)
- [Repository Guide & Engineering Rules](AGENTS.md)

## License

Released under the [MIT License](LICENSE) (`Copyright (c) 2026 Xiaoyu Guan`).
