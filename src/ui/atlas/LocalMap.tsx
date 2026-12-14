import { useRef } from 'react';
import type { MapVillagerPin } from '../../game/store';
import { t, translateKey, type Locale } from '../../i18n';
import type { TileGround, ZoneDefinition, ZoneId, ZoneLayoutProp } from '../../sim/state';
import { exitLabel, geography, landmarkLabel, type Selection } from './geography';
import { atlasText } from './text';

const ground: Record<TileGround, string> = {
  grass: '#8ec05a', dirt: '#dec28c', water: '#5ec2c6',
  stone: '#bfd3e6', wood: '#a86a3d', bridge: '#efe4cf',
};

function terrain(zone: ZoneDefinition) {
  const paths = new Map<string, string>();
  zone.tiles.forEach((tile, index) => {
    const x = index % zone.width;
    const y = Math.floor(index / zone.width);
    let fill = ground[tile.ground];
    if (tile.ground === 'grass' && tile.elevation) fill = '#629c44';
    if (tile.ground === 'water' && (tile.waterDepth ?? 0) > 0.5) fill = '#368ba8';
    if (tile.ground === 'stone' && zone.id === 'cavern') fill = '#545863';
    paths.set(fill, (paths.get(fill) ?? '') + `M${x} ${y}h1v1h-1z`);
  });
  return Array.from(paths, ([fill, d]) => <path key={fill} fill={fill} d={d} />);
}

function footprint(prop: ZoneLayoutProp) {
  switch (prop.kind) {
    case 'interior_wall': return '#4f3222';
    case 'stone_fountain':
    case 'waterfall': return '#368ba8';
    case 'farmhouse_bed': return '#f4a8b8';
    case 'stepping_stones': return '#8c8f96';
    case 'bram_smithy': return '#485468';
    case 'lantern_post':
    case 'cavern_lantern_pillar': return '#ffb84d';
    case 'flower_cluster':
    case 'flower_planter': return '#ffd8e2';
    case 'farmhouse':
    case 'mina_store':
    case 'villager_cottage': return '#b84a39';
    default: return '#a86a3d';
  }
}

function Landscape({ zone, stage }: { zone: ZoneDefinition; stage: number }) {
  return (
    <g shapeRendering="crispEdges">
      {terrain(zone)}
      <pattern id="atlas-grain" width="2" height="2" patternUnits="userSpaceOnUse">
        <path d="M.25 .4h.4v.15h-.4zM1.5 1.3h.2v.2h-.2z" fill="#efe4cf" opacity=".55" />
      </pattern>
      <rect width={zone.width} height={zone.height} fill="url(#atlas-grain)" />
      {zone.props.map(prop => {
        if (prop.kind === 'broken_bridge' && stage >= 1) return null;
        const { x, y, width, height } = prop;
        return (
          <g key={prop.id}>
            <rect x={x} y={y} width={width} height={height} fill={footprint(prop)}
              stroke="#6e442c" strokeWidth=".1" />
            {height > 1 && width > 1 && (
              <path fill="#4f3222" opacity=".45" d={`M${x} ${y + height}h${width}v-.5h-${width}z`} />
            )}
          </g>
        );
      })}
      {zone.portals.map(exit => (
        <rect key={exit.id} data-testid={exit.id} x={exit.x} y={exit.y}
          width={exit.width} height={exit.height}
          fill={stage < (exit.gatedByRestorationStage ?? 0) ? '#b84a39' : '#f2c144'} />
      ))}
    </g>
  );
}

interface LocalMapProps {
  locale: Locale;
  zoneId: ZoneId;
  player?: { x: number; y: number };
  villagers: readonly MapVillagerPin[];
  focusedPin?: MapVillagerPin;
  landmark?: string;
  stage: number;
  barn: boolean;
  coop: boolean;
  select: (selection: Selection) => void;
}

export function LocalMap({
  locale, zoneId, player, villagers, focusedPin, landmark, stage, barn, coop, select,
}: LocalMapProps) {
  const zone = geography[zoneId];
  const width = zone.width + 2;
  const height = zone.height + 2;
  const text = atlasText[locale];
  const detail = useRef<HTMLDivElement>(null);
  const exits = zone.portals.map((exit, index) => ({
    ...exit,
    symbol: String.fromCharCode(65 + index),
    label: exitLabel(locale, exit),
    locked: stage < (exit.gatedByRestorationStage ?? 0),
  }));
  const places = zone.props
    .filter(prop => prop.labelKey && prop.kind !== 'cavern_ladder_up')
    .map((prop, index) => ({
      ...prop,
      symbol: String(index + 1),
      label: landmarkLabel(locale, prop, stage, barn, coop),
    }));
  const focused = focusedPin ?? places.find(place => place.id === landmark);
  const scale = width / 32;
  const viewBox = `-1 -1 ${width} ${height}`;

  function inspectExit(target: ZoneId) {
    detail.current?.focus({ preventScroll: true });
    select({ zone: target });
  }

  return (
    <div className="atlas-detail" ref={detail} tabIndex={-1}>
      <div className="atlas-survey">
        <div className="atlas-plan" style={{ aspectRatio: `${width}/${height}` }}>
          <svg viewBox={viewBox} data-testid={`atlas-local-${zoneId}`}
            role="img" aria-label={t(locale, `zones.${zoneId}`)}>
            <Landscape zone={zone} stage={stage} />
          </svg>
          {[...exits, ...places].map(point => (
            <button key={point.id} type="button" tabIndex={-1} title={point.label}
              className="atlas-point" aria-label={point.label}
              onClick={() => {
                if ('targetZone' in point) inspectExit(point.targetZone);
                else select({ zone: zoneId, landmark: point.id });
              }}
              style={{
                left: `${100 * (1 + point.x + point.width / 2) / width}%`,
                top: `${100 * (1 + point.y + point.height / 2) / height}%`,
              }}>
              <span className="atlas-index" data-exit={'targetZone' in point}
                data-locked={'locked' in point && point.locked} data-focused={point.id === landmark}>
                {point.symbol}
              </span>
            </button>
          ))}
          <svg className="atlas-people" viewBox={viewBox}>
            {villagers.filter(pin => pin.zone === zoneId).map(pin => (
              <circle key={pin.id} data-testid={`atlas-${pin.id}`} cx={pin.x + 0.5} cy={pin.y + 0.5}
                r={scale * 0.6} fill={pin.color} stroke="#1f2747" strokeWidth={scale * 0.2}>
                <title>{translateKey(locale, pin.nameKey)}</title>
              </circle>
            ))}
            {player && (
              <circle data-testid="atlas-player" cx={player.x + 0.5} cy={player.y + 0.5}
                r={scale * 0.68} fill="#f2c144" stroke="#4f3222" strokeWidth={scale * 0.25}>
                <title>{t(locale, 'map.playerHere')}</title>
              </circle>
            )}
          </svg>
          {focusedPin && (
            <span className="atlas-locator" aria-hidden="true" style={{
              left: `${100 * (1.5 + focusedPin.x) / width}%`,
              top: `${100 * (1.5 + focusedPin.y) / height}%`,
              background: focusedPin.color,
            }} />
          )}
        </div>
        <strong className="atlas-caption" aria-live="polite">
          {focused && (
            <>{'label' in focused ? focused.label : translateKey(locale, focused.nameKey)} ({focused.x}, {focused.y})</>
          )}
        </strong>
      </div>
      <div className="atlas-directory" key={zoneId}>
        <h4>{text.exits}</h4>
        {exits.map(exit => (
          <button type="button" key={exit.id} onClick={() => inspectExit(exit.targetZone)}>
            <span className="atlas-index" data-exit="true" data-locked={exit.locked}>{exit.symbol}</span>
            <span>{exit.label}{exit.locked && ` (${t(locale, 'cavern.elevatorLocked')})`}</span>
          </button>
        ))}
        <h4>{text.landmarks}</h4>
        {places.map(place => (
          <button type="button" key={place.id} aria-pressed={place.id === landmark}
            onClick={() => select({ zone: zoneId, landmark: place.id })}>
            <span className="atlas-index">{place.symbol}</span>
            <span>{place.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
