import { useState, type KeyboardEvent } from 'react';
import { NPC_IDS, NPCS } from '../content/npcs';
import { type MapVillagerPin, useGameStore } from '../game/store';
import { t, translateKey, type Locale } from '../i18n';
import type { Season, Weather, ZoneId } from '../sim/state';
import { advanceToNextDay, createCalendarState, DAY_START_MINUTE } from '../sim/time';
import { atlasFocus, atlasRoute, exitLabel, type Selection } from './atlas/geography';
import { LocalMap } from './atlas/LocalMap';
import { atlasText } from './atlas/text';
import { Valley } from './atlas/Valley';
import './atlas/atlas.css';

export type { MapVillagerPin };

export interface WorldMapModalProps {
  open: boolean;
  locale: Locale;
  activeZone: ZoneId;
  playerTile: { x: number; y: number };
  season: Season;
  day: number;
  weather: Weather;
  tomorrowWeather: Weather;
  restorationStage: number;
  barnBuilt?: boolean;
  coopBuilt?: boolean;
  villagerPins?: readonly MapVillagerPin[];
  onClose: () => void;
}

function weatherTextKey(season: Season, weather: Weather) {
  if (season === 'winter' && weather === 'rainy') return 'weather.snowfall';
  return `weather.${weather}` as const;
}

function keepTabInMap(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab') return;
  event.stopPropagation();
  const buttons = event.currentTarget.querySelectorAll('button');
  const first = buttons[0];
  const last = buttons[buttons.length - 1];
  if (event.target === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

export function WorldMapModal(props: WorldMapModalProps) {
  if (!props.open) return null;
  return <Atlas {...props} />;
}

function Atlas({
  locale, activeZone, playerTile, season, day, weather, tomorrowWeather, restorationStage,
  barnBuilt = false, coopBuilt = false, villagerPins = [], onClose,
}: WorldMapModalProps) {
  const [selection, select] = useState<Selection>(null);
  const focus = atlasFocus(selection, activeZone, villagerPins);
  const route = atlasRoute(activeZone, focus.zone, restorationStage);
  const tomorrow = advanceToNextDay(createCalendarState(1, season, day, DAY_START_MINUTE));
  const showBridge = focus.zone === 'quarry' || focus.zone === 'cavern';

  return (
    <div className="glimmer-modal-backdrop atlas-backdrop" role="dialog" aria-modal="true"
      aria-labelledby="glimmer-map-title" data-testid="world-map-modal" onKeyDown={keepTabInMap}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <div className="glimmer-wood-frame atlas">
        <header className="glimmer-pause-header">
          <div>
            <h2 id="glimmer-map-title" className="glimmer-pause-title">{t(locale, 'map.title')}</h2>
            <span>{t(locale, `seasons.${season}`)} {translateKey(locale, 'hud.dayLabel', { day })}</span>
          </div>
          <div className="atlas-forecast">
            <span>{t(locale, 'map.weatherNow')} <strong>{t(locale, weatherTextKey(season, weather))}</strong></span>
            <span>{t(locale, 'map.forecastTomorrow')} <strong>{t(locale, weatherTextKey(tomorrow.season, tomorrowWeather))}</strong></span>
          </div>
          <button type="button" autoFocus className="glimmer-secondary-btn glimmer-btn-compact"
            data-testid="world-map-close" onClick={onClose}>
            {t(locale, 'map.closeHint')} (M / Esc)
          </button>
        </header>
        <div className="atlas-spread">
          <div>
            <Valley locale={locale} active={activeZone} selected={focus.zone} stage={restorationStage}
              player={playerTile} pins={villagerPins} route={route} onSelect={zone => select({ zone })} />
            <button type="button" className="atlas-location" onClick={() => select(null)}>
              <span className="atlas-you" aria-hidden="true" />
              {t(locale, 'map.playerHere')} <strong>{t(locale, `zones.${activeZone}`)}</strong>
              ({playerTile.x}, {playerTile.y})
            </button>
          </div>
          <section>
            <h3 aria-live="polite">{t(locale, `zones.${focus.zone}`)}</h3>
            {showBridge && <strong>{t(locale, restorationStage < 1 ? 'map.lockedQuarry' : 'map.unlockedQuarry')}</strong>}
            <LocalMap locale={locale} zoneId={focus.zone} stage={restorationStage}
              player={activeZone === focus.zone ? playerTile : undefined} villagers={villagerPins}
              focusedPin={focus.pin} landmark={focus.landmark} barn={barnBuilt} coop={coopBuilt} select={select} />
          </section>
        </div>
        {route?.length ? (
          <div className="atlas-route" aria-live="polite">
            <strong>{atlasText[locale].route}</strong>
            <ol>
              {route.map(exit => (
                <li key={exit.id}>{exitLabel(locale, exit)} ({exit.x}, {exit.y})</li>
              ))}
            </ol>
          </div>
        ) : null}
        {villagerPins.length > 0 && (
          <div className="atlas-legend" data-testid="map-villager-legend">
            <h4>{t(locale, 'map.villagersLegend')}</h4>
            {villagerPins.map(pin => {
              const id = NPC_IDS.find(npc => npc === pin.id);
              return (
                <button type="button" key={pin.id} aria-pressed={focus.pin?.id === pin.id}
                  onClick={() => select({ villager: pin.id })}>
                  {id && <img width="40" height="40" alt="" src={NPCS[id].portraits.neutral}
                    style={{ borderColor: pin.color }} />}
                  <span>
                    <strong>{translateKey(locale, pin.nameKey)}</strong>
                    {t(locale, `zones.${pin.zone}`)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function ConnectedWorldMapContent() {
  const locale = useGameStore((s) => s.locale);
  const activeZone = useGameStore((s) => s.zone);
  const playerTile = useGameStore((s) => s.playerTile);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const weather = useGameStore((s) => s.weather);
  const tomorrowWeather = useGameStore((s) => s.tomorrowWeather);
  const restorationStage = useGameStore((s) => s.restorationStage);
  const barnBuilt = useGameStore((s) => s.barnBuilt);
  const coopBuilt = useGameStore((s) => s.coopBuilt);
  const villagerPins = useGameStore((s) => s.villagerPins);
  const actions = useGameStore((s) => s.actions);

  return (
    <WorldMapModal
      open={true}
      locale={locale}
      activeZone={activeZone}
      playerTile={playerTile}
      season={season}
      day={day}
      weather={weather}
      tomorrowWeather={tomorrowWeather}
      restorationStage={restorationStage}
      barnBuilt={barnBuilt}
      coopBuilt={coopBuilt}
      villagerPins={villagerPins}
      onClose={() => actions?.closeWorldMap()}
    />
  );
}

export function ConnectedWorldMapModal() {
  const open = useGameStore((s) => s.worldMapOpen);
  const dayEndOpen = useGameStore((s) => s.dayEndLedgerOpen);
  const pauseOpen = useGameStore((s) => s.pauseModalOpen);

  if (!open || dayEndOpen || pauseOpen) {
    return null;
  }

  return <ConnectedWorldMapContent />;
}
