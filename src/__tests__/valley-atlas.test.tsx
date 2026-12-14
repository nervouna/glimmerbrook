import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NPCS } from '../content/npcs';
import { buildCavernFloorZone } from '../content/zones/cavern';
import { buildFarmhouseZone } from '../content/zones/farmhouse';
import { buildHomesteadZone } from '../content/zones/homestead';
import { buildQuarryZone } from '../content/zones/quarry';
import { buildRiverbankZone } from '../content/zones/riverbank';
import { buildSquareZone } from '../content/zones/square';
import { t, translateKey, type Locale } from '../i18n';
import type { ZoneId } from '../sim/state';
import { WorldMapModal, type WorldMapModalProps } from '../ui/WorldMapModal';
import { atlasRoute, atlasFocus } from '../ui/atlas/geography';
import { atlasText } from '../ui/atlas/text';

const zones = [
  buildFarmhouseZone(), buildHomesteadZone(), buildSquareZone(),
  buildRiverbankZone(), buildQuarryZone(), buildCavernFloorZone(1),
];

function renderMap(locale: Locale, props: Partial<WorldMapModalProps> = {}) {
  const html = renderToStaticMarkup(
    <WorldMapModal
      open
      locale={locale}
      activeZone="homestead"
      playerTile={{ x: 17, y: 7 }}
      season="autumn"
      day={14}
      weather="rainy"
      tomorrowWeather="rainy"
      restorationStage={0}
      onClose={() => {}}
      {...props}
    />,
  );
  return html.replaceAll('&amp;', '&').replaceAll('&#x27;', "'");
}

describe('valley atlas routes', () => {
  it('uses every real exit in its own direction and respects its stage gate', () => {
    for (const zone of zones) {
      for (const portal of zone.portals) {
        expect(atlasRoute(zone.id, portal.targetZone, 1)).toEqual([portal]);
        const locked = (portal.gatedByRestorationStage ?? 0) > 0;
        expect(atlasRoute(zone.id, portal.targetZone, 0)).toEqual(locked ? null : [portal]);
      }
    }
  });

  it('blocks downstream travel until repair and traces both directions across the valley', () => {
    for (const from of ['square', 'riverbank', 'homestead', 'farmhouse'] as const) {
      expect(atlasRoute(from, 'cavern', 0)).toBeNull();
      expect(atlasRoute(from, 'quarry', 0)).toBeNull();
    }
    expect(atlasRoute('square', 'cavern', 1)?.map(exit => exit.id)).toEqual([
      'portal_square_to_homestead', 'portal_homestead_to_quarry', 'portal_quarry_to_cavern',
    ]);
    expect(atlasRoute('cavern', 'farmhouse', 1)?.map(exit => exit.id)).toEqual([
      'portal_cavern_to_quarry', 'portal_quarry_to_homestead', 'portal_homestead_to_farmhouse',
    ]);
    expect(atlasRoute('square', 'square', 0)).toEqual([]);
  });

  it('follows the selected person by identity and falls back to the live player zone', () => {
    const selection = { villager: 'sora' };
    for (const zone of ['square', 'riverbank'] as const) {
      const pin = { id: 'sora', zone, nameKey: NPCS.sora.nameKey, color: NPCS.sora.mapPinColor, x: 11, y: 8 };
      expect(atlasFocus(selection, 'homestead', [pin])).toEqual({ zone, pin });
    }
    expect(atlasFocus(selection, 'farmhouse', [])).toEqual({ zone: 'farmhouse' });
    expect(atlasFocus(null, 'quarry', [])).toEqual({ zone: 'quarry' });
  });
});

it('keeps atlas vocabulary bilingual', () => {
  expect(Object.keys(atlasText.en).sort()).toEqual(Object.keys(atlasText['zh-CN']).sort());
  for (const dictionary of Object.values(atlasText)) {
    for (const value of Object.values(dictionary)) expect(value.trim()).not.toBe('');
  }
});

for (const locale of ['zh-CN', 'en'] as const) {
  describe(locale, () => {
    it('pairs each illustrated site with one numbered, localized zone control', () => {
      const html = renderMap(locale, { activeZone: 'riverbank' });
      const controls = html.match(/<button [^>]*data-testid="map-zone-[^"]+"[^>]*>.*?<\/button>/gs) ?? [];
      expect(controls).toHaveLength(6);
      const numbers = new Set<string>();
      for (const zone of zones) {
        const control = controls.find(button => button.includes(`map-zone-${zone.id}"`));
        expect(control).toContain(t(locale, `zones.${zone.id}`));
        expect(control).toContain(`aria-pressed="${zone.id === 'riverbank'}"`);
        expect(control?.includes('aria-current="location"')).toBe(zone.id === 'riverbank');
        expect(control?.includes(t(locale, 'map.lockedQuarry'))).toBe(['quarry', 'cavern'].includes(zone.id));
        const badges = control?.match(/aria-hidden="true">[1-6]<\/span>/g) ?? [];
        const [site, label] = badges;
        expect(badges).toHaveLength(2);
        expect(site).toBe(label);
        if (site) numbers.add(site);
      }
      expect(numbers.size).toBe(6);
    });

    it('maps fixed landmarks, exits and exact edge tiles in every local view', () => {
      for (const zone of zones) {
        const other: ZoneId = zone.id === 'square' ? 'riverbank' : 'square';
        const sora = { id: 'sora', nameKey: NPCS.sora.nameKey, color: NPCS.sora.mapPinColor };
        const html = renderMap(locale, {
          activeZone: zone.id,
          playerTile: { x: 0, y: zone.height - 1 },
          villagerPins: [
            { ...sora, zone: zone.id, x: zone.width - 1, y: 0 },
            { id: 'mina', nameKey: NPCS.mina.nameKey, color: NPCS.mina.mapPinColor, zone: other, x: 8, y: 7 },
          ],
        });
        expect(html).toContain(`data-testid="atlas-local-${zone.id}"`);
        for (const prop of zone.props) {
          if (prop.labelKey) expect(html).toContain(translateKey(locale, prop.labelKey));
        }
        for (const exit of zone.portals) {
          expect(html).toContain(`data-testid="${exit.id}"`);
        }
        expect(html).toContain(`data-testid="atlas-player" cx="0.5" cy="${zone.height - 0.5}"`);
        expect(html).toContain(`data-testid="atlas-sora" cx="${zone.width - 0.5}" cy="0.5"`);
        expect(html).not.toContain('data-testid="atlas-mina"');
        expect(html).toContain('data-testid="map-villager-pin-mina"');
        expect(html).toContain('data-testid="map-player-pin"');
        expect(html).toContain(NPCS.sora.portraits.neutral);
        expect(html).toContain(t(locale, 'npcs.names.sora'));
      }
    });

    it('replaces broken bridge art and labels after repair without showing temporary cave features', () => {
      const locked = renderMap(locale);
      expect(locked).toContain('data-testid="map-quarry-lock"');
      expect(locked).toContain(t(locale, 'map.lockedQuarry'));
      const repaired = renderMap(locale, { restorationStage: 1 });
      expect(repaired).not.toContain('data-testid="map-quarry-lock"');
      expect(repaired).not.toContain(t(locale, 'landmarks.brokenBridge'));
      expect(repaired).toContain(t(locale, 'map.unlockedQuarry'));
      const cave = renderMap(locale, { activeZone: 'cavern', restorationStage: 1 });
      expect(cave).not.toContain(t(locale, 'cavern.ladderDown'));
    });

    it('uses the season of tomorrow for snow at both ends of winter', () => {
      const rain = t(locale, 'weather.rainy');
      const snow = t(locale, 'weather.snowfall');
      expect(renderMap(locale)).toContain(`${t(locale, 'map.forecastTomorrow')} <strong>${snow}</strong>`);
      expect(renderMap(locale, { day: 13 })).not.toContain(snow);
      const springEve = renderMap(locale, { season: 'winter' });
      expect(springEve).toContain(`${t(locale, 'map.weatherNow')} <strong>${snow}</strong>`);
      expect(springEve).toContain(`${t(locale, 'map.forecastTomorrow')} <strong>${rain}</strong>`);
    });
  });
}
