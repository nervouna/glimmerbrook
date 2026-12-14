import type { CSSProperties } from 'react';
import type { MapVillagerPin } from '../../game/store';
import { t, translateKey, type Locale } from '../../i18n';
import type { ZoneId, ZonePortal } from '../../sim/state';
import { atlasRoute, geography } from './geography';

const sites: Record<ZoneId, [number, number]> = {
  square: [148, 38], farmhouse: [49, 104], homestead: [148, 104],
  riverbank: [263, 104], quarry: [99, 190], cavern: [245, 190],
};

const trails: [ZoneId, ZoneId, string][] = [
  ['farmhouse', 'homestead', 'M48 111Q69 113 81 105T118 103L151 111'],
  ['square', 'homestead', 'M149 44Q165 58 150 73T151 111'],
  ['square', 'riverbank', 'M170 42Q210 37 219 65T263 109'],
  ['homestead', 'riverbank', 'M151 111Q172 111 193 102T234 102L263 109'],
  ['homestead', 'quarry', 'M151 111Q141 122 141 144V165Q138 175 123 177T99 194'],
  ['quarry', 'cavern', 'M99 194Q129 204 153 190T193 188T245 194'],
];

function Scenery() {
  return (
    <defs>
      <pattern id="trail-grass" width="29" height="23" patternUnits="userSpaceOnUse">
        <path fill="#629c44" d="M3 4h1v2h2v-3h1v4H3zM17 17h3v1h-3zM24 8h1v2h-1zM7 19h1v1H7z" />
        <path fill="#efe4cf" d="M17 14h2v2h-2zM21 15h1v1h-1z" />
        <path fill="#f2c144" d="M12 4h2v2h-2z" />
      </pattern>
      <g id="peak">
        <path fill="#485468" d="M0 0l27-37h5L58 0z" />
        <path fill="#8c8f96" d="M0 0l27-37h3l-4 15 3 4-7 14-4-6-7 10z" />
        <path fill="#bfd3e6" d="M12-16l15-21h5l14 20-9-5-1 5-7-7-7 9-1-6z" />
        <path fill="#eef5fa" d="M16-22l11-15h4l-3 8-5 5v-3z" />
      </g>
      <g id="fir">
        <path fill="#264c30" d="M-6 0v-3h2v-3h-1v-2h2v-3h-1v-1h2v-3h1v-3h2v3h1v3h2v1H3v3h2v2H4v3h2v3z" />
        <path fill="#3e7338" d="M-5-2v-1l3-4h-2l3-5v-3h2v5l2 3H1l2 4H0v1z" />
        <path fill="#8ec05a" d="M-2-11h2v2h-2zM-3-6h2v1h-2z" />
        <path fill="#6e442c" d="M-1 0h2v2h-2z" />
      </g>
      <g id="grove">
        <use href="#fir" x="2" y="-6" />
        <use href="#fir" x="13" y="-11" />
        <use href="#fir" x="22" y="-4" />
        <use href="#fir" x="9" />
        <use href="#fir" x="30" y="1" />
      </g>
      <g id="cabin">
        <path fill="#4f3222" d="M-15 0v-13h-3v-3l9-9H7v-4h5v8l6 6v2h-3V0z" />
        <path fill="#efe4cf" d="M-13-13h26v11h-26z" />
        <path fill="#a86a3d" d="M-13-12h26v2h-26zM-4-10h8v9h-8zM8-27h3v7H8z" />
        <path fill="#6e442c" d="M-12-9h6v6h-6zM6-9h6v6H6zM-2-8h4v7h-4z" />
        <path fill="#ffb84d" d="M-11-8h4v4h-4zM7-8h4v4H7z" />
        <path fill="currentColor" d="M-16-15l8-9H7l9 9z" />
        <path fill="#efe4cf" d="M-8-23H7v1H-8zM-12-18h4v1h-4zM2-20h3v1H2z" />
        <path fill="#4f3222" d="M-6-14l6-6 6 6z" />
        <path fill="#f2c144" d="M-1-17h2v2h-2z" />
      </g>
      <g id="crystal">
        <path fill="#215375" d="M-4 0v-9l4-6 4 6v9z" />
        <path fill="#5ec2c6" d="M-3-1v-8l3-4 3 4v8z" />
        <path fill="#e8f8fa" d="M-3-4v-5l3-4v7z" />
      </g>
      <path id="brook" d="M247-6C239 34 300 42 288 79S281 133 229 140S190 130 158 148S90 143 63 152S26 177-8 164" />
    </defs>
  );
}

function Hinterland() {
  return (
    <>
      <rect width="320" height="240" fill="#8ec05a" />
      <path fill="#629c44" d="M0 87V0H320V96Q276 52 244 55T181 19Q99 7 102 45T0 87M0 158Q68 174 64 212T172 216T320 128V240H0Z" />
      <rect width="320" height="240" fill="url(#trail-grass)" />
      {[[-23, 46], [18, 51], [56, 38], [88, 26], [156, 17], [181, 29], [258, 32], [288, 47],
        [-23, 215], [6, 227], [155, 238], [261, 203], [288, 195]].map(([x, y]) =>
        <use key={x} href="#peak" x={x} y={y} />)}
      {[[-6, 51], [22, 59], [51, 50], [78, 42], [97, 26], [165, 17], [195, 28], [268, 31],
        [293, 53], [-5, 73], [75, 83], [172, 82], [190, 91], [303, 109], [13, 150],
        [69, 143], [181, 135], [-4, 194], [27, 201], [57, 188], [147, 181], [287, 178],
        [-7, 229], [21, 242], [53, 237], [126, 245], [180, 241], [252, 241], [287, 221]].map(([x, y]) =>
        <use key={x} href="#grove" x={x} y={y} />)}
      <g fill="none">
        <use href="#brook" stroke="#3e7338" strokeWidth="21" />
        <use href="#brook" stroke="#dec28c" strokeWidth="18" />
        <use href="#brook" stroke="#5ec2c6" strokeWidth="15" />
        <use href="#brook" stroke="#368ba8" strokeWidth="9" />
        <use href="#brook" stroke="#e8f8fa" strokeWidth="1" strokeDasharray="6 23 3 2 1 12" />
      </g>
      <path fill="#e8f8fa" d="M262 34h6v1h-6zM283 102h8v1h-8zM208 142h9v1h-9zM48 158h5v1h-5zM116 154h5v1h-5z" />
    </>
  );
}

function Vignettes({ repaired }: { repaired: boolean }) {
  return (
    <>
      <g transform="translate(148 43)">
        <path fill="#8c8f96" d="M-39-4h78v7h-78zM-21 3h42v4h-42z" />
        <use href="#cabin" x="-21" color="#b84a39" />
        <use href="#cabin" x="21" color="#485468" />
        <path fill="#c44d34" d="M-35-12h28v4h-28z" />
        <path fill="#efe4cf" d="M-32-12h4v4h-4zM-24-12h4v4h-4zM-16-12h4v4h-4z" />
        <path fill="#485468" d="M-11-1h22v5h-22zM-3-12h6V0h-6zM-6-13H6v3H-6z" />
        <path fill="#5ec2c6" d="M-10-3h20v4h-20zM-5-14H5v3H-5zM-1-19h2v17h-2z" />
        <path fill="#e8f8fa" d="M-7-17h5v1h-5zM4-18h3v2H4zM-8-4h4v1h-4z" />
      </g>
      <g transform="translate(49 110)">
        <use href="#cabin" color="#b84a39" transform="scale(1.35)" />
        <path fill="#efe4cf" d="M12-42h5v3h-5zM15-46h7v3h-7zM21-51h8v3h-8z" />
        <path fill="#6e442c" d="M-31-2h18v2h-18zM-29-6h2v10h-2zM-19-6h2v10h-2z" />
        <path fill="#f4a8b8" d="M-24-7h4v3h-4zM20-4h4v4h-4zM25-7h2v3h-2z" />
      </g>
      <g transform="translate(148 107)">
        <path fill="#8c5d3c" d="M-38-14h76V5h-76z" />
        {[-11, -5, 1].map(y => <path key={y} stroke="#f2c144" strokeDasharray="3 2" strokeWidth="3" d={`M-36 ${y}h72`} />)}
        <use href="#cabin" x="13" y="-4" color="#3e7338" />
        <path fill="#6e442c" d="M-24 0l4-24h10l4 24z" />
        <path fill="#efe4cf" d="M-22-2l3-20h7l3 20z" />
        <path fill="#b84a39" d="M-25-20l10-10 10 10z" />
        <path stroke="#4f3222" strokeWidth="4" d="M-27-31l24 24m0-24-24 24" />
        <path stroke="#dec28c" strokeWidth="2" d="M-27-31l24 24m0-24-24 24" />
        <rect x="-17" y="-21" width="4" height="4" fill="#6e442c" />
      </g>
      <g transform="translate(263 104)">
        <path fill="#6e442c" d="M-12-4h39v11h-39zM-34-4l12-22 12 22z" />
        <path fill="#efe4cf" d="M-31-8l9-16 9 16z" />
        <path fill="#368ba8" d="M-29-10l5-7 3 3 2-2 4 6z" />
        <path stroke="#dec28c" strokeWidth="9" strokeDasharray="3 1" d="M-11 0h38" />
        <path fill="#4f3222" d="M-8-8h3v6h-3zM22-8h3v6h-3zM22 3h3v6h-3z" />
      </g>
      <g transform="translate(99 196)">
        <path fill="#545863" d="M-22 0v-5h4v-4h28v4h4v5zM-14-8v-15h4v15zM2-8v-15h4v15z" />
        <path fill="#b84a39" d="M-23-21l9-4 10-6 12 6 9 4z" />
        <path fill="#4f3222" d="M-22-21h37v3h-37zM-8-17h8v7h-8z" />
        <path fill="#ffb84d" d="M-7-16h6v5h-6z" />
        <path fill="#8c8f96" d="M18-4v-28h20v28z" />
        <path fill="#5ec2c6" d="M23-33h10v26h6v5H18v-5h5z" />
        <path fill="#e8f8fa" d="M24-33h2v22h-2zM30-28h1v13h-1zM18-8h9v3h-9z" />
      </g>
      <g transform="translate(245 195)">
        <path fill="#485468" d="M-35 0l14-29 14 4 12-13 15 9L35 0z" />
        <path fill="#8c8f96" d="M-35 0l14-29 14 4-9 3-9 22zM-7-25l12-13 15 9-14-3z" />
        <path fill="#1f2747" d="M-14 0v-12l7-9H7l7 9V0z" />
        <path fill="#a86a3d" d="M-15-17h30v3h-30zM-12-14h3V0h-3zM9-14h3V0H9z" />
        <use href="#crystal" x="-20" />
        <use href="#crystal" x="20" y="-5" />
        <use href="#crystal" x="26" y="2" />
      </g>
      <g transform="translate(141 154)" data-testid={repaired ? 'atlas-bridge' : 'map-quarry-lock'}>
        <path fill="#485468" d="M-8-13h16v27H-8z" />
        <path fill="#bfd3e6" d="M-6-13H6v27H-6z" />
        <path stroke="#8c8f96" strokeWidth="11" strokeDasharray="1 3" d="M0-13v27" />
        <path fill="#6e442c" d="M-10-15h5v5h-5zM5-15h5v5H5zM-10 10h5v5h-5zM5 10h5v5H5z" />
        {repaired ? (
          <path fill="#f2c144" d="M-9-16h3v3h-3zM6-16h3v3H6zM-9 9h3v3h-3zM6 9h3v3H6z" />
        ) : (
          <g>
            <path fill="#368ba8" d="M-10-5h6v2h6v-4h8V6H5V3h-6v4h-9z" />
            <path stroke="#4f3222" strokeWidth="5" d="M-6-6L6 6M6-6L-6 6" />
            <path stroke="#ffb84d" strokeWidth="2" d="M-6-6L6 6M6-6L-6 6" />
          </g>
        )}
      </g>
      <g transform="translate(27 34)">
        <circle r="14" fill="#dec28c" stroke="#6e442c" />
        <path fill="#4f3222" d="M-19 0l15-4 4-16 4 16 15 4-15 4-4 16-4-16z" />
        <path fill="#b84a39" d="M0-17L4 0h-8z" />
        <path fill="#efe4cf" d="M0 17L4 0h-8z" />
        <path fill="#4f3222" d="M-3-30h2l2 4v-4h2v8H1l-2-4v4h-2z" />
      </g>
    </>
  );
}

interface ValleyProps {
  locale: Locale;
  active: ZoneId;
  selected: ZoneId;
  stage: number;
  player: { x: number; y: number };
  pins: readonly MapVillagerPin[];
  route: ZonePortal[] | null;
  onSelect: (zone: ZoneId) => void;
}

export function Valley({ locale, active, selected, stage, player, pins, route, onSelect }: ValleyProps) {
  return (
    <div className="atlas-valley">
      <svg viewBox="0 0 320 240" shapeRendering="crispEdges" aria-hidden="true">
        <Scenery />
        <Hinterland />
        {trails.map(([from, to, d]) => {
          const used = route?.some((exit, index) => {
            const start = route[index - 1]?.targetZone ?? active;
            return (start === from && exit.targetZone === to) || (start === to && exit.targetZone === from);
          });
          return (
            <g key={from + to} fill="none">
              <path d={d} stroke={used ? '#4f3222' : '#a86a3d'} strokeWidth="6" />
              <path d={d} stroke={used ? '#ffb84d' : '#dec28c'} strokeWidth="4" />
              <path d={d} stroke={used ? '#4f3222' : '#a86a3d'} strokeDasharray={used ? '2 3' : '1 4 2 7'} />
            </g>
          );
        })}
        <Vignettes repaired={stage >= 1} />
      </svg>
      {Object.values(geography).map((zone, index) => {
        const [x, y] = sites[zone.id];
        const number = <span className="atlas-index" aria-hidden="true">{index + 1}</span>;
        const locked = atlasRoute(active, zone.id, stage) === null;
        const position = (tile: { x: number; y: number }) => ({
          left: `${100 * (tile.x + 0.5) / zone.width}%`,
          top: `${100 * (tile.y + 0.5) / zone.height}%`,
        });
        return (
          <button key={zone.id} type="button" data-testid={`map-zone-${zone.id}`} className={`atlas-${zone.id}`}
            style={{ '--site-x': x, '--site-y': y } as CSSProperties}
            aria-pressed={selected === zone.id} aria-current={active === zone.id ? 'location' : undefined}
            onClick={() => onSelect(zone.id)}>
            <span className="atlas-site">
              <span className="atlas-pins">
                {pins.filter(pin => pin.zone === zone.id).map(pin => (
                  <span key={pin.id} data-testid={`map-villager-pin-${pin.id}`}
                    style={{ ...position(pin), background: pin.color }} title={translateKey(locale, pin.nameKey)} />
                ))}
                {active === zone.id && (
                  <span data-testid="map-player-pin" className="atlas-you" style={position(player)}
                    title={t(locale, 'map.playerHere')} />
                )}
              </span>
              {number}
            </span>
            <span className="atlas-sign">
              {number}
              <span>
                {locked && <span className="atlas-lock" aria-label={t(locale, 'map.lockedQuarry')} role="img" />}
                {t(locale, `zones.${zone.id}`)}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
