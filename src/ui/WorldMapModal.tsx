import { useState } from 'react';
import { CAVERN_HEIGHT, CAVERN_WIDTH } from '../content/zones/cavern';
import { FARMHOUSE_HEIGHT, FARMHOUSE_WIDTH } from '../content/zones/farmhouse';
import { HOMESTEAD_HEIGHT, HOMESTEAD_WIDTH } from '../content/zones/homestead';
import { QUARRY_HEIGHT, QUARRY_WIDTH } from '../content/zones/quarry';
import { RIVERBANK_HEIGHT, RIVERBANK_WIDTH } from '../content/zones/riverbank';
import { SQUARE_HEIGHT, SQUARE_WIDTH } from '../content/zones/square';
import { type MapVillagerPin, useGameStore } from '../game/store';
import { t, translateKey, type Locale } from '../i18n';
import type { Season, Weather, ZoneId } from '../sim/state';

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
  villagerPins?: readonly MapVillagerPin[];
  onClose: () => void;
}

interface ZoneCardLayout {
  id: ZoneId;
  width: number;
  height: number;
  leftPct: number;
  topPct: number;
  accent: string;
  badgeColor: string;
}

const ZONE_LAYOUTS: readonly ZoneCardLayout[] = [
  {
    id: 'square',
    width: SQUARE_WIDTH,
    height: SQUARE_HEIGHT,
    leftPct: 50,
    topPct: 18,
    accent: '#d9c5a2',
    badgeColor: '#c44d34',
  },
  {
    id: 'farmhouse',
    width: FARMHOUSE_WIDTH,
    height: FARMHOUSE_HEIGHT,
    leftPct: 18,
    topPct: 50,
    accent: '#f0dec2',
    badgeColor: '#a86a3d',
  },
  {
    id: 'homestead',
    width: HOMESTEAD_WIDTH,
    height: HOMESTEAD_HEIGHT,
    leftPct: 50,
    topPct: 50,
    accent: '#cce2aa',
    badgeColor: '#629c44',
  },
  {
    id: 'riverbank',
    width: RIVERBANK_WIDTH,
    height: RIVERBANK_HEIGHT,
    leftPct: 82,
    topPct: 50,
    accent: '#b7e3e4',
    badgeColor: '#368ba8',
  },
  {
    id: 'quarry',
    width: QUARRY_WIDTH,
    height: QUARRY_HEIGHT,
    leftPct: 40,
    topPct: 83,
    accent: '#c8d6c2',
    badgeColor: '#566474',
  },
  {
    id: 'cavern',
    width: CAVERN_WIDTH,
    height: CAVERN_HEIGHT,
    leftPct: 78,
    topPct: 83,
    accent: '#b9d8e0',
    badgeColor: '#368ba8',
  },
];

const ZONE_DIMENSIONS: Record<ZoneId, { w: number; h: number }> = {
  square: { w: SQUARE_WIDTH, h: SQUARE_HEIGHT },
  farmhouse: { w: FARMHOUSE_WIDTH, h: FARMHOUSE_HEIGHT },
  homestead: { w: HOMESTEAD_WIDTH, h: HOMESTEAD_HEIGHT },
  riverbank: { w: RIVERBANK_WIDTH, h: RIVERBANK_HEIGHT },
  quarry: { w: QUARRY_WIDTH, h: QUARRY_HEIGHT },
  cavern: { w: CAVERN_WIDTH, h: CAVERN_HEIGHT },
};

function clampPinPct(coord: number, span: number, minPct = 12, maxPct = 88): number {
  if (span <= 0) return 50;
  return Math.max(minPct, Math.min(maxPct, ((coord + 0.5) / span) * 100));
}

function weatherTextKey(season: Season, weather: Weather) {
  if (season === 'winter' && weather === 'rainy') {
    return 'weather.snowfall' as const;
  }
  return `weather.${weather}` as const;
}

export function WorldMapModal({
  open,
  locale,
  activeZone,
  playerTile,
  season,
  day,
  weather,
  tomorrowWeather,
  restorationStage,
  villagerPins = [],
  onClose,
}: WorldMapModalProps) {
  const [selectedZone, setSelectedZone] = useState<ZoneId>(activeZone);

  if (!open) {
    return null;
  }

  const inspectedZone = ZONE_LAYOUTS.some((z) => z.id === selectedZone)
    ? selectedZone
    : activeZone;
  const quarryLocked = restorationStage < 1;

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-map-title"
      data-testid="world-map-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-map-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-map-title" className="glimmer-pause-title">
              {t(locale, 'map.title')}
            </h2>
            <span className="glimmer-ledger-subtitle">
              {t(locale, `seasons.${season}`)} {translateKey(locale, 'hud.dayLabel', { day })} ({t(locale, 'map.subtitle')})
            </span>
          </div>
          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-compact"
            data-testid="world-map-close"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
          >
            {t(locale, 'map.closeHint')} (M / Esc)
          </button>
        </header>

        <div className="glimmer-map-parchment">
          <svg
            className="glimmer-map-links-svg"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {/* Scenic turquoise stream flowing along the eastern valley */}
            <path
              d="M 65 0 C 73 20, 88 30, 84 52 C 80 70, 56 68, 22 72"
              fill="none"
              stroke="#5ec2c6"
              strokeOpacity="0.45"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M 65 0 C 73 20, 88 30, 84 52 C 80 70, 56 68, 22 72"
              fill="none"
              stroke="#368ba8"
              strokeOpacity="0.6"
              strokeWidth="1.4"
              strokeDasharray="2 2"
            />

            {/* Connecting valley footpaths */}
            <line
              x1="50"
              y1="24"
              x2="50"
              y2="44"
              stroke="#a86a3d"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <line
              x1="26"
              y1="50"
              x2="40"
              y2="50"
              stroke="#a86a3d"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="58"
              y1="50"
              x2="74"
              y2="50"
              stroke="#a86a3d"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M 61 21 Q 78 27 81 42"
              fill="none"
              stroke="#a86a3d"
              strokeWidth="1.8"
              strokeDasharray="2 1.5"
              strokeLinecap="round"
            />
            <line
              x1="50"
              y1="58"
              x2="40"
              y2="76"
              stroke={quarryLocked ? '#b84a39' : '#a86a3d'}
              strokeWidth="2.2"
              strokeDasharray={quarryLocked ? '2.2 1.8' : undefined}
              strokeLinecap="round"
            />
            <line
              x1="50"
              y1="83"
              x2="68"
              y2="83"
              stroke={quarryLocked ? '#b84a39' : '#368ba8'}
              strokeWidth="2.2"
              strokeDasharray={quarryLocked ? '2.2 1.8' : '2.2 1.4'}
              strokeLinecap="round"
            />
          </svg>

          {ZONE_LAYOUTS.map((node) => {
            const isActive = activeZone === node.id;
            const isSelected = inspectedZone === node.id;
            const isLocked = (node.id === 'quarry' || node.id === 'cavern') && quarryLocked;
            const dims = ZONE_DIMENSIONS[node.id];
            const zonePins = villagerPins.filter((p) => p.zone === node.id);

            return (
              <button
                key={node.id}
                type="button"
                className={`glimmer-map-node${isActive ? ' is-active' : ''}${
                  isSelected ? ' is-selected' : ''
                }${isLocked ? ' is-locked' : ''}`}
                data-testid={`map-zone-${node.id}`}
                style={{
                  left: `${node.leftPct}%`,
                  top: `${node.topPct}%`,
                  backgroundColor: node.accent,
                }}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSelectedZone(node.id);
                }}
              >
                <span className="glimmer-map-node-header">
                  <span
                    className="glimmer-map-node-dot"
                    style={{ backgroundColor: node.badgeColor }}
                    aria-hidden="true"
                  />
                  <span className="glimmer-map-node-name">{t(locale, `zones.${node.id}`)}</span>
                </span>

                <span className="glimmer-map-node-stage">
                  {isLocked && (
                    <span
                      className="glimmer-map-lock-badge"
                      data-testid="map-quarry-lock"
                      title={t(locale, 'map.lockedQuarry')}
                    >
                      🔒 Stage 1
                    </span>
                  )}

                  {zonePins.map((pin) => (
                    <span
                      key={pin.id}
                      className="glimmer-map-villager-pin"
                      data-testid={`map-villager-pin-${pin.id}`}
                      style={{
                        left: `${clampPinPct(pin.x, dims.w, 12, 88)}%`,
                        top: `${clampPinPct(pin.y, dims.h, 24, 76)}%`,
                        backgroundColor: pin.color,
                      }}
                      title={translateKey(locale, pin.nameKey)}
                    />
                  ))}

                  {isActive && (
                    <span
                      className="glimmer-map-player-pin"
                      data-testid="map-player-pin"
                      style={{
                        left: `${clampPinPct(playerTile.x, dims.w, 12, 88)}%`,
                        top: `${clampPinPct(playerTile.y, dims.h, 28, 72)}%`,
                      }}
                      title={t(locale, 'map.playerHere')}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <footer className="glimmer-map-footer">
          <div className="glimmer-map-inspector">
            <div className="glimmer-map-inspector-title">
              <span>{t(locale, `zones.${inspectedZone}`)}</span>
              {activeZone === inspectedZone && (
                <span className="glimmer-tag-gold">
                  {t(locale, 'map.playerHere')} ({playerTile.x}, {playerTile.y})
                </span>
              )}
              {(inspectedZone === 'quarry' || (inspectedZone === 'cavern' && quarryLocked)) && (
                <span className={quarryLocked ? 'glimmer-badge-alert' : 'glimmer-tag-neutral'}>
                  {t(locale, quarryLocked ? 'map.lockedQuarry' : 'map.unlockedQuarry')}
                </span>
              )}
            </div>
            <p className="glimmer-map-inspector-desc">
              {t(locale, `map.descriptions.${inspectedZone}`)}
            </p>
          </div>

          <div className="glimmer-map-forecast">
            <div className="glimmer-map-forecast-item">
              <span className="glimmer-muted-ink">{t(locale, 'map.weatherNow')}</span>
              <strong>{t(locale, weatherTextKey(season, weather))}</strong>
            </div>
            <div className="glimmer-map-forecast-item">
              <span className="glimmer-muted-ink">{t(locale, 'map.forecastTomorrow')}</span>
              <strong>{t(locale, weatherTextKey(season, tomorrowWeather))}</strong>
            </div>
          </div>
        </footer>

        {villagerPins.length > 0 && (
          <div className="glimmer-map-villager-legend" data-testid="map-villager-legend">
            <span className="glimmer-muted-ink">{t(locale, 'map.villagersLegend')}:</span>
            <div className="glimmer-map-villager-chips">
              {villagerPins.map((pin) => (
                <span key={pin.id} className="glimmer-map-villager-chip">
                  <span
                    className="glimmer-map-node-dot"
                    style={{ backgroundColor: pin.color }}
                    aria-hidden="true"
                  />
                  <strong>{translateKey(locale, pin.nameKey)}</strong>
                  <span className="glimmer-muted-ink">· {t(locale, `zones.${pin.zone}`)}</span>
                </span>
              ))}
            </div>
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
