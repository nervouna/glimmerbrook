import { PALETTE as p, SEASONAL_PRESETS } from '../content/palette';
import type { Season } from '../sim/state';

const seals = {
  spring: 'M-2-7h4v4h-4z M3-3h4v4H3z M1 2h4v4H1z M-5 2h4v4h-4z M-7-3h4v4h-4z M-1-1h2v2h-2z',
  summer: 'M-3-3h6v6h-6z M-1-8h2v3h-2z M-1 5h2v3h-2z M5-1h3v2H5z M-8-1h3v2h-3z M4 4h2v2H4z M4-6h2v2H4z M-6-6h2v2h-2z M-6 4h2v2h-2z',
  autumn: 'M-1-8h2v3h2v4h2v-2h3v4H6v2H4v2H1v3h-2V5h-3V3h-2V1h-2v-4h3v2h2v-4h2z',
  winter: 'M-1-8h2v3h2v2H1v2h2v-2h2v2h3v2H5v2H3V1H1v2h2v2H1v3h-2V5h-2V3h2V1h-2v2h-2V1h-3v-2h3v-2h2v2h2v-2h-2v-2h2z',
};

const ink = { spring: p.roofTerracotta, summer: p.winterPine, autumn: p.mapleCrimson, winter: p.waterDeep };

export function PostcardStamp({ season }: { season: Season }) {
  const colors = SEASONAL_PRESETS[season];
  return (
    <svg viewBox="0 0 76 40" className="postcard-stamp" aria-hidden="true">
      <g shapeRendering="crispEdges" transform="translate(42 4) rotate(5 14 16)">
        <path d="M0 0h29v32H0z" fill={p.snowHighlight} stroke={p.warmCedar} strokeDasharray="2 1" />
        <path fill={p.iceBlue} d="M3 3h23v26H3z" />
        <path fill={p.sunflowerGold} d="M6 6h5v5H6z" />
        <path fill={p.waterFoam} d="M16 8h2V6h4v2h3v2h-9z" />
        <path fill={colors.foliageDark} d="M3 15h3v-2h6v2h5v-3h5v-1h4v16H3z" />
        <path fill={colors.grassLight} d="M3 19h23v10H3z" />
        <path fill={p.waterMid} d="M3 23h10v2h6v2h7v2H12v-2H8v-2H3z" />
        <path fill={p.warmBark} d="M8 16h14v7H8z" />
        <path fill={p.creamPlaster} d="M9 16h12v6H9z" />
        <path fill={p.roofTerracotta} d="M7 17v-2h2v-2h2v-2h7v2h2v2h3v2z" />
        <path fill={p.wetTilled} d="M11 19h3v4h-3zM17 19h2v2h-2z" />
        <path fill={colors.particleAccent} d="M5 20h2v2H5zM23 22h2v2h-2zM7 27h2v1H7z" />
      </g>
      <g transform="translate(34 22) rotate(-14)" stroke={ink[season]} fill="none" opacity=".9">
        <circle r="14" strokeWidth="1.6" />
        <circle r="11.5" strokeDasharray="2 1.5" />
        <path d={seals[season]} fill={ink[season]} stroke="none" />
        <path d="M-31-5q4-3 8 0t9 0M-32 0q4-3 8 0t9 0M-31 5q4-3 8 0t9 0" strokeWidth="1.6" />
      </g>
    </svg>
  );
}
