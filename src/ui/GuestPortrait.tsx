import type { GuestId } from '../content/guests';
import { PALETTE as p } from '../content/palette';

const inks: Record<string, string> = {
  k: p.nightAmbient, c: p.creamPlaster, w: p.snowHighlight, s: p.sand,
  g: p.sunflowerGold, o: p.autumnOchre, r: p.mapleCrimson, b: p.blossomPink,
  t: p.waterShallow, u: p.waterMid, d: p.waterDeep, v: p.duskViolet,
  l: p.springGrassLight, f: p.springLeafDark, i: p.snowShadow, m: p.stone,
};

const portraits: Record<GuestId, string[]> = {
  wren: [
    '       dd', '     dduud', '     duutuuud', '    dutttuuuud', '   duuuuuuuuudd',
    '   duuwwuwwuud', '   duwkwuwkwud', 'rr duwkkgkkwud', 'crr duwgggwud', 'rrcr rccgccr',
    ' rrcrrrrrrrrd', '  rruutwwtuud', '   dutwwwtuud', '    duwwwuud', '     ddccdd', '     oo  oo',
  ],
  hare: [
    '    ff     ll', '  oo l   llol', '  osso    oso', '  osbo   obso', '  osbo   obso',
    '   oso   oso', '   osssssso', '  osssssssso', ' osssssssssso', ' osswkscswksso', ' osskkccckksso',
    ' osbbccrccbbso', '  oscccwcccso', '   occcccco', '    oossoo', '   ccc  ccc',
  ],
  frog: [
    '        b', '       bcb', '      ttttt', '   fff    fff', '  flllf  flllf',
    ' flgggllllggglf', ' flgwkllllgwklf', ' flgkkllllgkklf', '  fllllllllllf', ' fllbbllllbbllf',
    ' flllkkkkkklllf', '  fccccccccccf', ' fllfccccccfllf', 'flllfccccccflllf', ' fffllffffllfff', '    gg    gg',
  ],
  owl: [
    '  g          g', '  vv        vv', '  vvvkkkkkkvvv', '  kvvvvvvvvvvk', ' kvvssvvvvssvvk',
    ' kvsggssssggsvk', ' ksgwwgssgwwgsk', ' ksgwkgssgwkgsk', ' ksgkkgssgkkgsk', ' kvsggsoosggsvk',
    '  kvvccroccvvk', ' kvkvccccccvkvk', ' kvkvcosssocvkvk', '  kkvccccccvkk', '    kkkkkkkk', '     gg  gg',
  ],
  squirrel: [
    ' rr      r', ' ror    ror  cc', ' roorrrroor ccoo', ' roooooooor coor', 'roooooooooor rrr',
    'roowkooowkoroor', 'rookkoookkor oor', 'robbcckccbbrooor', ' rccccccccroooor', '  roccccor ooor',
    '  roossoorooor', '  roossooroor', '  rocccccorrr', '  rocccccorr', '   rrrrrrr', '    ss ss',
  ],
  mouse: [
    '  mmm     mmm', ' miiim   miiim', 'mibbbiimiibbbim', 'mibbbiiiiibbbim', ' mibiiiiiiibim',
    '  mmiiiiiiimm', '   miiiiiiim', '  miiwkiiiwkiim', '  miikkiiikkiim', '  mibbccrccbbim',
    ' cccicccccccicc', '   mcccccccm', '    miiiiim  bb', '    mibbbim b', '   mmiiiiiimb', '    bb   bb',
  ],
  gecko: [
    '  oo       oo', ' dtotttttttotd', ' dtggtttttggtd', 'dgggggtttgggggd', 'dgwkkgtttgwkkgd',
    'dgkkkgtttgkkkgd', ' dtgtttttttgtd', '  dtttkkktttd', '   dcccccccd', '   dtttgtttd', '  gootttttoog',
    ' gg dtgggtd gg', '    dtttttd', '  godtttttdog g', '     dddddd  g', '        dtttgg',
  ],
  bat: [
    '    k      k', '   kvk    kvk', '   kbvk  kvbk', '   kbvkkkkvbk', '   kkkkkkkkkk',
    ' b kggkkkkggk b', ' vbkgwkkkkgwkkbv', ' vvbkggkkkkggkbv', '  vvkkkbbkkkvv', ' kvvkkvvvvkkvvk',
    ' kvvvvccccvvvvk', ' kkvvvvbbvvvvkk', ' k kvvvvvvvvk k', '    kkvvvvkk', '      kkkk', '      bb bb',
  ],
};

export function GuestPortrait({ id }: { id: GuestId }) {
  return (
    <svg className="guest-portrait" shapeRendering="crispEdges" viewBox="0 0 18 18" aria-hidden="true">
      {portraits[id].map((line, y) => (
        <g key={y} transform={`translate(1 ${y + 1})`}>
          {Array.from(line, (ink, x) => inks[ink] && (
            <rect key={x} x={x} width="1" height="1" fill={inks[ink]} />
          ))}
        </g>
      ))}
    </svg>
  );
}
