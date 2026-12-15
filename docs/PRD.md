# Glimmerbrook (微光溪谷) 3.0.0

## 1. Wildsong Gardens

Glimmerbrook is a single-player farming RPG in a 45° orthographic pixel-art valley. A turnip can feed the farmer, help Mina build a planter and change the tune of a nearby garden. Players can answer a Root Hare and perform with the guiding wren on their first morning.

The static game runs in a WebGL2 browser with keyboard and mouse, field gamepad controls and touch layouts. Simplified Chinese is the default. The title and pause menu switch between Chinese and English. The [illustrated guide](../README.md) includes four playable postcards.

## 2. Visual direction and art bible

### Camera and surfaces

Use four azimuths (45°, 135°, 225°, 315°), 38° elevation and a short quarter turn on **Q/E**. Keep the farmer and target readable through foreground trees and roofs with a dithered cutout. Snap the settled camera to texels. The normal play view uses 320 logical pixels vertically plus two pixels of overscan on each side.

Aim for 16 × 16 surface texels per tile. Clamp filtering with shader derivatives so diagonal paths and tilled rows stay distinct. Break up grass with low-contrast meadow patches, seasonal groves and irregular banks. Continue the terrain into the distance beyond playable borders. Reserve warm ink for selected silhouettes and creases. Keep fine grass, water and airborne effects out of the outline pass.

### Master albedo palette

[Palette source](../src/content/palette.ts) defines base colors. Sunlight, cool shadows, weather and emissive surfaces modulate them through the day.

- **Spring Foliage & Grass**: `#8ec05a`, `#629c44`, `#3e7338`, `#264c30`, blossom `#f4a8b8`, `#ffd8e2`
- **Summer Shift**: deep emerald `#4e9644`, `#2d6b34`, sunflower gold `#f2c144`, firefly glow `#e8ff7a`
- **Autumn Shift**: ochre `#d8943a`, maple crimson `#c44d34`, warm bark `#6e442c`, golden grass `#c9a44c`
- **Winter Shift**: snow highlight `#eef5fa`, snow shadow `#bfd3e6`, pine `#2e5c4a`, ice `#8cc6dc`
- **Earth & Soil**: dry tilled `#8c5d3c`, wet tilled `#4f3222`, stone `#8c8f96`, dark stone `#545863`, sand `#dec28c`
- **Architecture**: cream plaster `#efe4cf`, warm cedar `#a86a3d`, roof terracotta `#b84a39`, slate `#485468`
- **Water**: shallow `#5ec2c6`, mid `#368ba8`, deep `#215375`, foam `#e8f8fa`
- **Lighting & Emissives**: warm lantern `#ffb84d`, hearth `#ff7b3b`, dusk violet `#56487a`, night ambient `#1f2747`

### Lighting, characters and interface

Let light travel across fields from dawn through long afternoon shadows to lantern light. Show wet ground in rain, winter snow, foam at shallow banks and motion in leaves and water. The farmhouse, river easel, square planters, quarry falls and cavern strata provide landmarks in any rotation.

Keep HUD text, focus rings, the atlas and note buttons at browser resolution above the world. Use system fonts, warm wooden frames and high-contrast cues. Each villager has neutral, happy and surprised local pixel portraits. The farmer’s wardrobe preview and world model share the applied skin, hair, tint, headwear and outfit.

## 3. A day in the valley

A year has four 14-day seasons. Normal play starts at 06:00. Ten game minutes take 4.5 active seconds, or 8 minutes 6 seconds to midnight. Dialogue, shops, the Journal, garden editing, guest calls, performances and catch results pause time. A bench can trade up to two hours for up to 20 stamina, stopping at 23:30. Warnings appear at 22:00 and 23:30. Exhaustion or midnight ends the day with 70% stamina on waking. Bed rest restores full stamina.

| Place | Activities |
| :--- | :--- |
| Glimmer Homestead, 36 × 32 | Plant and ship crops, refill at the pond or well, use the workbench, tend livestock, mill wheat and plant a musical garden. |
| Farmhouse, 12 × 10 | Use **F** near the kitchen to cook, the desk for the letter or album, the trophy shelf for Mastery and the bed to sleep. Confirm bed rest before noon. |
| Brookside Square, 32 × 28 | Buy seeds or sell to Mina, commission upgrades from Bram, take bulletin requests, display curios and inspect four household projects. |
| Breezy Riverbank, 28 × 24 | Fish, forage and frame Sora’s easel in a photograph. |
| Whispering Woods & Quarry, 30 × 26 | Cross the repaired bridge to gather timber and ore, fish by the falls and reach the Lantern Shrine. |
| Glimmer Cavern | Descend ten floors through three strata. Unlock elevator stops at floors 1, 4, 7 and 10. Bring geodes to Bram. |

### First crop and planting calendar

Start with seven tools and ten turnip seeds. On Spring 1, face empty grass or dirt and use the hoe (**1**), seed (**8**) and watering can (**2**) in that order. Use **Space** or left-click for each. Keep the crop watered for three nights and harvest with **F** on Spring 4. The planting planner estimates last sowing, harvests and fixed yields with daily watering. Weather, missed watering, bonus drops and quality affect actual results.

| Planting season | Crop and watered nights to first harvest |
| :--- | :--- |
| Spring | Turnip 3, Potato 4, Tulip 4, Strawberry 5 |
| Summer | Sunburst Melon 6, Blueberry 6 |
| Summer and Autumn | Sweet Corn 6, Golden Wheat 3 |
| Autumn | Sweet Yam 4, Cranberry 5, Golden Pumpkin 6 |
| Winter | Frost Radish 3, Snowdrop Herb 4, Starlight Root 6 |

Strawberry, Blueberry, Sweet Corn and Cranberry regrow in three watered nights. Blueberries yield three per pick and cranberries two. Cut wheat with the sickle. Corn and wheat carry into autumn. Other out-of-season plants wither unless protected by a Winter Brazier. Rain waters soil and appears as snow in winter. The shipping bin settles overnight.

### Tools, food and animals

- Clear weeds with the sickle, chop wood with the axe and break stone with the pickaxe. Bram’s upgrades arrive next morning. Hold the upgraded hoe or can for a Copper 1 × 3 line or Gold 3 × 3 area.
- The [19 crafting recipes](../src/content/recipes.ts) include furnaces, three sprinklers, jars, mayonnaise machines, cheese presses, looms, collectors, braziers, compost, two lights, fences, paths, chests, planters and scarecrows. Use Quick Stack in a chest to move matching items.
- Raise up to four chickens in the coop and sheep and goats in the barn. Stock hay for wet days and winter. Pet animals and collect eggs, wool and milk. A hen at four hearts can lay golden eggs. Mill each Golden Wheat overnight into one Artisan Flour and one Hay.
- Cook 15 dishes at the hearth kitchen. Start with Turnip Broth. Eight recipes come from villagers’ two- and four-heart events. Food can restore stamina or grant timed effects.

### Exploring and meeting people

Hold and release the rod to cast at the pond, river or quarry pool. Press again at the bite, then hold to raise the catch bar and release to lower it. The [eight species](../src/content/fish.ts) depend on season, place, weather and hour. Try summer daylight for Sun Perch, rain for Raindrop Koi, or 19:00 onward for Moonlit Catfish. Fishing Assist gives a two-second bite window, a larger bar and gentler movement.

Hold **Shift** to approach insects with the net. Look for new dig spots at 11:00 and night forage at 19:00. **P** opens Photo Mode with Sora’s daily sketch checklist, framing controls, album capture and PNG download. The album holds 18 entries and removes the oldest non-commission first when full.

Track four villagers on the map. Talk with **F**, offer a held gift with **G**, and replay Heart Events from the Journal. From 16:30 through 20:30 each villager offers a daily shared activity with friendship, stamina and a timed benefit. Bram can preview tomorrow’s weather and Sora can give a sketch hint.

### Restoration and festivals

Repair the southern bridge, rebuild the coop, restore the mill and relight the shrine in order. The four shrine offerings are jam or pickles, a rare or Star fish, a golden egg or gold bar, and a Star crop. Play continues after the lantern celebration. The six Mastery pillars track farming, fishing, community, cooking, cavern exploration and ranching across years.

Day 14 festivals run from 10:00 through 18:00. Play the Blossom Picnic petal catch, Autumn Harvest Tasting or winter lantern rhythm game in the square. The summer Firefly Fishing Derby takes place at the riverbank.

## 4. From habitat to performance

### Garden and guests

Open **B** outdoors on the homestead. All eight designs, three tints and four rotations are available immediately without crafting. Start with six spaces. Each milestone adds three, up to 24. Milestones are 1 and 12 crops harvested, 5 and 20 distinct items discovered, and restoration stages 1 and 3. Leave fields, water, stairs, buildings and access routes clear.

On the first day, watering a seed enables a shortcut to set out berries beside it. The first qualifying basket placed in the studio brings a Root Hare immediately, once per valley. Its call offers a short optional concert, then returns to the field. Dismiss the hints or choose **Arrange freely** for the full palette.

**H** opens the Field guide. Count horizontal and vertical steps from the perch. At bedtime up to three eligible species are chosen for the next morning, with new faces first. The guide shows the forecast and waiting habitats. Turning or recoloring a perch keeps its guest. Removing it or changing its design sends the guest home.

| Guest | Perch and bedtime conditions |
| :--- | :--- |
| Scarf-tailed Wren | A Finch Bath alone is enough. |
| Root Hare | A Berry Basket sharing an edge with a watered crop, including a newly sown seed. |
| Lilycup Frog | A Reed Harp within two steps of water and three of a Moss Lantern. |
| Moonring Owl | A Bell Arch within two steps of a Cedar Fence and three of a Moss Lantern. |
| Toffee Curl | A Padded Log Seat within two steps of a Flower Trellis and three of a ripe crop. |
| Thimble Dormouse | A Picnic Quilt within two steps of a Berry Basket and three of a Padded Log Seat. |
| Wicktail Gecko | A Moss Lantern within two steps of a Cobblestone Path and three of a Reed Harp. |
| Sunset Bat | A Flower Trellis within two steps of a Seasonal Flower Planter and one of a watered crop. |

Choose **Locate**, leave the editor and use **F** nearby. Echo the visible sequence with **1–5**, replay with **R**, undo a note with **Backspace** or use **J** to sing along. Both routes teach the call and give the same daily benefit once per species. A wrong note preserves the matched prefix. Singing on three separate days with one guest unlocks the Songbird cap. The first harvest unlocks the Sheaf coat. Preview four angles in **Journal → Inventory → Wardrobe** and choose **Apply** or **Cancel**.

### Music Box and favorite

Press **L** in the garden. A piece generates a pentatonic phrase using design, position, tint, rotation and nearby living crops. Set a pitch on each of 16 steps or repeat it to rest. Use arrows and **Space** or **Enter** on the grid. Pick a tempo from 60 to 144 BPM and an optional learned guest voice. Diamonds show its replies.

With a favorite, the editor opens on that song even after the garden changes. **Use live garden** and **Recall favorite** change only the draft. Save or replace to checkpoint the whole active world and its one favorite. On failure the previous favorite survives. Closing loses an unsaved draft. Concert parts and loop state belong to the editing session.

### Household projects and concert

Check **Journal → Villagers**. Talk to a household member and choose **Ask about**. Pick either design, select an eligible stack, adjust the amount and confirm **Hand over**. Mixed deliveries and partial progress count. Fully supplied projects appear the next morning. Revisit the opening or remodel for free without losing progress.

| Household | Hearts / learned calls | Contribution | Square site and concert part |
| :--- | :--- | :--- | :--- |
| Mina | 0 / 0 | 3 crops or forage | Northwest seed shop, clay pots |
| Bram | 1 / 0 | 4 wood or stone | Northeast smithy, bronze |
| Sora | 1 / 1 | 2 fish | Southwest cottage, glass |
| Oren | 2 / 2 | 2 snacks, dishes or edible artisan goods | Southeast curio cabinet, woodwind |

**Play** previews with optional looping. Each built project enables its part by default when opening the editor. Toggle parts before **Farm concert** to perform once on the farm. Keep at least one garden piece. Completing the four-part ending records the **Four Corners Finale** and opens new dialogue. Stopping with **Esc** or hiding the tab interrupts playback.

### Postcards

Use **Make postcard** with a garden and at least one note, guest voice or part. **Copy link** includes the season, time, pieces, current visitors, score and parts. The recipient presses **Play** in a separate scene. Crops, possessions, farmer appearance and save progress stay out of the link. Invalid links show a return to the title. A photo PNG is a still image.

## 5. Input, access and audio

- Walk with **WASD** or arrows. Rotate with **Q/E**. Select with **1–9** or the wheel and cycle rows with **R** or **Shift+R**. **Tab/I**, **C** and **M** open the Journal, Crafting and map. See the [player guide](../README.md) for the standard gamepad mapping.
- Use the virtual stick, hotbar, **Use**, **Act** and **Gift** in the field. On the garden panel tap to preview, nudge one tile and confirm placement. Compact **Music** shows four steps at a time. Switch bars with the four numbered ranges or **Page Up/Down**. Switch between **Notes** and **Arrange** for editing and part selection. **Perform** starts a concert.
- Support 100%, 115% and 130% UI text, High-Contrast Cues, Reduced Motion, Fishing Assist and automatic or explicit touch controls. Guest sequences and the score remain visible while muted.
- Synthesize seasonal music, weather, footsteps, tools, calls and concert instruments locally with Web Audio. Unlock sound on interaction. **N** toggles mute during field play and performances. **Esc** in the field opens master, music and effects levels.

## 6. Save and resume

New Valley prefers an empty slot. If all three slots are occupied, select a destination and confirm. Starting a valley takes effect in memory. Save Now, saving a favorite or beginning a new day writes a checkpoint. Saving to a different slot makes it active. Continue uses the latest valid write across slots.

Storage belongs to the browser profile and site. IndexedDB has a localStorage fallback. A failed manual or overnight save needs a visible warning. Export JSON includes current world progress. Import accepts a file or pasted JSON, validates it and requires a destination review even for an empty slot. Confirming replaces the active slot and current world, including unsaved changes. Invalid input leaves existing progress intact.

## 7. Acceptance criteria

1. A new player can plant on Spring 1, greet a guest on Spring 2, harvest on Spring 4 and see seasonal deadlines.
2. The valley supports all six zones, restoration, festivals, collections, relationships, animal care and continued play across years.
3. Editing, saving a favorite, performing and opening a postcard preserve the boundaries above across keyboard, pointer and compact layouts.
4. Mid-day and morning saves resume after reload. Backups round-trip and failures preserve recoverable progress.
5. Verify readable bilingual layouts, camera motion, water, wet ground, snow, dusk lighting, guest cues and audio in the browser alongside the automated checks in the [architecture guide](ARCHITECTURE.md).
