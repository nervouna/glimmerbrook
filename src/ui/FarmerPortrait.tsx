import { memo } from 'react';
import type { Appearance } from '../content/appearance';
import { BOOT, coat, face, sleeve, type Block } from '../content/farmerArt';
import { PALETTE as p } from '../content/palette';

interface PortraitProps {
  look: Appearance;
  turn?: number;
  detail?: 'head' | 'coat';
}

function project({ look, turn = 0, detail }: PortraitProps) {
  const profile = turn % 2 === 1;
  const sign = turn < 2 ? 1 : -1;
  const layers: { depth: number; color: string; path: string }[] = [];

  function draw(blocks: Block[], offsetX: number, offsetY: number) {
    for (const [color, x, bottom, z, width, height, depth = 0] of blocks) {
      if (!height || (!depth && (profile || Math.sign(z) !== sign))) continue;
      const center = x + offsetX;
      const span = profile ? depth : width;
      const across = profile ? -z : center;
      const distance = profile ? center : z;
      const edge = sign * distance + (profile ? width : depth) / 2;
      const left = Math.round(28 + sign * across - span / 2);
      const base = 62 - Math.round(offsetY + bottom);
      const w = Math.round(span);
      const h = Math.round(height);
      layers.push({ depth: edge, color, path: `M${left} ${base}h${w}v-${h}h-${w}Z` });
    }
  }

  if (detail !== 'head') {
    draw(coat(look), 0, 0);
    for (const side of [-1, 1]) {
      draw(sleeve(look), side * 11, 28);
      if (!detail) draw(BOOT, side * 4.5, 13.5);
    }
  }
  if (detail !== 'coat') draw(face(look), 0, 30);
  return layers.sort((a, b) => a.depth - b.depth);
}

function ValleyWindow() {
  return (
    <>
      <path fill={p.iceBlue} d="M0 0h56v68H0z" />
      <path fill={p.waterFoam} d="M0 16h4v-3h4v-2h5v2h3v3h4v2H0zM37 7h4V5h6v3h4v2H37zM25 15h9v1h-9z" />
      <path fill={p.creamPlaster} d="M0 24h56v23H0z" />
      <path fill={p.sunflowerGold} d="M39 18h7v2h2v7h-2v2h-7v-2h-2v-7h2z" />
      <path fill={p.snowShadow} d="M0 28h5v-3h4v-3h3v-3h3v3h3v3h3v3h3v3h13v-2h3v-3h4v-2h4v-3h4v3h4v17H0z" />
      <path fill={p.snowHighlight} d="M9 22h3v-3h3v3h3v3h-4v-1h-2v2H9zM48 24h4v-3h-4z" />
      <path fill={p.waterMid} d="M0 31h6v2h4v2h6v2h15v-2h7v-3h8v-3h7v-2h3v18H0z" />
      <path fill={p.waterShallow} d="M0 40h56v14H0z" />
      <path fill={p.waterFoam} d="M1 42h10v1H1zM14 44h5v1h-5zM36 41h8v1h-8zM47 44h6v1h-6z" />
      <path fill={p.winterPine} d="M0 23h3v3h2v4h2v2H5v3h3v4h4v4h2v6H0zM56 33h-4v4h-2v3h-2v4h-4v5h12z" />
      <path fill={p.springGrassMid} d="M0 39h5v3h4v3h6v2h25v-2h6v-2h6v-3h4v28H0z" />
      <path fill={p.springGrassLight} d="M0 46h6v2h5v2h7v2h19v-1h5v-3h8v-2h6v17H0z" />
      <path fill={p.goldenGrass} d="M0 55h7v-2h42v2h7v13H0z" />
      <path fill={p.sand} d="M0 57h56v3H0zM0 61h56v3H0zM0 65h56v3H0z" />
      <path fill={p.dryTilled} d="M10 59h36v1h4v3h-4v1H10v-1H6v-3h4z" />
      <path fill={p.warmBark} d="M17 60h22v3H17z" />
      {[0, 1].map(side => (
        <g key={side} transform={side ? 'translate(56 0) scale(-1 1)' : undefined}>
          <path fill={p.springLeafDark} d="M0 47h2v4h2v-2h1v4h2v-2h3v2H8v2H0zM10 46h1v3h-1z" />
          <path fill={p.blossomLight} d="M3 46h3v1h1v2H2v-2h1zM9 44h3v2H9z" />
          <path fill={p.sunflowerGold} d="M4 47h1v1H4zM10 45h1v1h-1z" />
          <path fill={p.creamPlaster} d="M5 34h1v4H5zM4 35h3v1H4zM11 39h1v1h-1zM8 8h1v1H8z" />
        </g>
      ))}
    </>
  );
}

export const FarmerPortrait = memo(function FarmerPortrait(props: PortraitProps) {
  const layers = project(props);
  let bounds = '0 0 56 68';
  if (props.detail === 'head') bounds = '11 4 34 34';
  if (props.detail === 'coat') bounds = '12 29 32 22';
  return (
    <svg viewBox={bounds} shapeRendering="crispEdges" aria-hidden="true">
      {!props.detail && <ValleyWindow />}
      <path d={layers.map(layer => layer.path).join('')} stroke={p.wetTilled} strokeWidth="2" fill={p.wetTilled} />
      {layers.map(({ color, path }, i) => <path key={i} d={path} fill={color} />)}
    </svg>
  );
});
