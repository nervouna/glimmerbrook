<p align="center">
  <a href="https://nervouna.github.io/glimmerbrook/">
    <img src="docs/media/banner.png" alt="Glimmerbrook (微光溪谷): Play Live in Browser" width="100%" />
  </a>
</p>

<p align="center">
  <strong>A browser-playable 45° orthographic 3D pixel-art farming RPG with a 320p WebGL2 renderer, four seasons, townsfolk, procedural Web Audio soundtrack, and zero external runtime assets.</strong>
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

## What's Inside

- **5-Pass 320p WebGL2 Pixel Renderer**: Renders at a logical `320p` height with `2px` overscan padding and texel-snapped 45° orthographic camera motion, `fwidth`-clamped anti-Moire pixel filtering, selective normal/object-ID warm-ink outlines, depth-aware animated pixel water with shoreline foam, stepped cel lighting and shadows, pooled nighttime point lights with half-res emissive glow, 4×4 Bayer player occlusion cutout, and vertex wind sway.
- **5-Zone Living Valley & Full Farming RPG Loop**: Four interconnected outdoor zones (Glimmer Homestead, Brookside Square, Breezy Riverbank, and Whispering Woods & Quarry) plus an enterable firelit Farmhouse interior; a 14-day 4-season calendar (56 days/year) with Sunny, Breezy, and Rainy/Snowfall forecasts; 14 crops with Star `★` quality, Summer→Autumn carryover (`Sweet Corn`, `Golden Wheat`), and Copper `1×3` / Gold `3×3` charged AOE tools; a timing-and-tension fishing mini-game with 8 seasonal species; 4 townsfolk (Mina, Bram, Sora, Elder Oren) with build-time palette-quantized studio pixel portraits, schedules, Bulletin Board requests, and gifting; Chicken Coop, restored Hilltop Windmill, 12 craftables, 4-stage Valley Restoration arc, and 4 Day 14 Seasonal Festivals.
- **Procedural Karplus-Strong Web Audio Soundtrack**: Real-time surface-aware Foley synthesis and an adaptive multi-stem Web Audio score featuring Karplus-Strong plucked acoustic guitar and kalimba, detuned Rhodes chords, breathy flute melody, warm upright bass, and synthetic stereo convolution reverb that smoothly crossfades across seasons, nightfall, rain/snow, interiors, and festivals.
- **Zero External Runtime Assets**: Every 3D mesh, procedural tile texture, palette-quantized portrait (`public/assets/portraits/`), and Web Audio instrument ships inside the self-contained static frontend bundle with no backend or CDN required.
- **Saves, Collection & Bilingual UI**: Live 3D Title Diorama with seamless camera swoop into play, 4-category Collection Almanac (51 collectibles with `★` Star Stamps), Photo Mode (`P`) with optional postcard framing and PNG export, 3-slot IndexedDB persistence (`localStorage` fallback) supporting automatic sleep checkpoints, mid-day Save & Resume, JSON Backup export/import, and instant `zh-CN` / `en` switching.

## Play Now & Local Development

Play directly in your browser with zero installation:

> **[Play Glimmerbrook Live on GitHub Pages](https://nervouna.github.io/glimmerbrook/)**

Works in any modern desktop WebGL2 browser (Chrome, Safari, Firefox, or Edge).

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
<summary><strong>Desktop Controls</strong></summary>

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

</details>

<details>
<summary><strong>Deterministic QA Harness (<code>?qa=1</code>)</strong></summary>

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

</details>

## Architecture & Specifications

The codebase enforces a strict one-way dependency boundary (`content/` → `sim/` → `game/` → `render/` / `audio/` / `ui/`), keeping `src/sim/` 100% pure TypeScript with zero Three.js, React, DOM, or Web Audio imports (verified mechanically by ESLint and Vitest).

- [Product Requirements & Game Design Document](docs/PRD.md)
- [Technical Architecture & 7-Phase Delivery Plan](docs/ARCHITECTURE.md)
- [Repository Guide & Engineering Rules](AGENTS.md)

## License

Released under the [MIT License](LICENSE) (`Copyright (c) 2026 Xiaoyu Guan`).
