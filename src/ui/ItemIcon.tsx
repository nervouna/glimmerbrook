import type { ReactElement } from 'react';
import type { Quality, ToolTier } from '../sim/state';

type PixelPalette = Record<string, string>;

interface PixelIconSpec {
  rows: readonly string[];
  palette: PixelPalette;
}

const INK = '#2c221c';
const WOOD_LIGHT = '#c98850';
const WOOD_MID = '#a86a3d';
const WOOD_DARK = '#6e442c';
const METAL_LIGHT = '#cfd4dc';
const METAL_MID = '#8c8f96';
const METAL_DARK = '#545863';
const COPPER_LIGHT = '#e89d54';
const COPPER_MID = '#c46a34';
const COPPER_DARK = '#7c3c22';
const GOLD_LIGHT = '#ffe17d';
const GOLD_MID = '#f2c144';
const GOLD_DARK = '#b87c24';

function getTierMetal(tier: ToolTier = 0): { l: string; m: string; d: string } {
  if (tier === 2) {
    return { l: GOLD_LIGHT, m: GOLD_MID, d: GOLD_DARK };
  }
  if (tier === 1) {
    return { l: COPPER_LIGHT, m: COPPER_MID, d: COPPER_DARK };
  }
  return { l: METAL_LIGHT, m: METAL_MID, d: METAL_DARK };
}

function buildToolSpec(itemId: string, tier: ToolTier = 0): PixelIconSpec | null {
  const metal = getTierMetal(tier);
  const basePalette: PixelPalette = {
    k: INK,
    w: WOOD_LIGHT,
    W: WOOD_MID,
    b: WOOD_DARK,
    l: metal.l,
    m: metal.m,
    d: metal.d,
    q: tier === 2 ? '#fff4b8' : tier === 1 ? '#f5c088' : '#5ec2c6',
    c: tier === 2 ? '#f2c144' : tier === 1 ? '#d8943a' : '#368ba8',
    C: tier === 2 ? '#b87c24' : tier === 1 ? '#8c4b24' : '#215375',
    s: '#efe4cf',
  };

  switch (itemId) {
    case 'tool_hoe':
      return {
        palette: basePalette,
        rows: [
          '................',
          '.........kkkk...',
          '........kllmk...',
          '.......klmmdk...',
          '.......kmdkWk...',
          '........kkWwk...',
          '........kWwk....',
          '.......kWwk.....',
          '......kWwk......',
          '.....kWwk.......',
          '....kWwk........',
          '...kWwk.........',
          '..kWbk..........',
          '..kbk...........',
          '...k............',
          '................',
        ],
      };
    case 'tool_watering_can':
      return {
        palette: basePalette,
        rows: [
          '................',
          '......kkkkkk....',
          '.....kcccccck...',
          '..kk.kc....ck...',
          '.kqqk.kkkkkkk...',
          '.kcck.kqqqqqk...',
          '..kcckkcccccCk..',
          '...kccqqccccCk..',
          '....kkccccccCk..',
          '.....kccccccCk..',
          '.....kcCCCCCCCk.',
          '.....kCCCCCCCCk.',
          '......kkkkkkkk..',
          '................',
          '................',
          '................',
        ],
      };
    case 'tool_axe':
      return {
        palette: basePalette,
        rows: [
          '................',
          '........kkkk....',
          '.......klllmk...',
          '......kllmmmdk..',
          '......klmmdWdk..',
          '......kmmmWwk...',
          '.......kkkWwk...',
          '.......kWwk.....',
          '......kWwk......',
          '.....kWwk.......',
          '....kWwk........',
          '...kWwk.........',
          '..kWbk..........',
          '..kbk...........',
          '...k............',
          '................',
        ],
      };
    case 'tool_pickaxe':
      return {
        palette: basePalette,
        rows: [
          '................',
          '....kkkkkkkk....',
          '...kllmmmmmdk...',
          '..klddkkkWWddk..',
          '..kdk...kWwk.kk.',
          '...k...kWwk.....',
          '......kWwk......',
          '.....kWwk.......',
          '....kWwk........',
          '...kWwk.........',
          '..kWbk..........',
          '..kbk...........',
          '...k............',
          '................',
          '................',
          '................',
        ],
      };
    case 'tool_sickle':
      return {
        palette: basePalette,
        rows: [
          '................',
          '.....kkkkkkk....',
          '....kllllllmk...',
          '...kllmdddddk...',
          '...klmdk........',
          '....kmdk........',
          '.....kmdk.......',
          '......kmdk......',
          '.......kWwk.....',
          '......kWwk......',
          '.....kWwk.......',
          '....kWbk........',
          '...kWbk.........',
          '...kbk..........',
          '....k...........',
          '................',
        ],
      };
    case 'tool_fishing_rod':
      return {
        palette: basePalette,
        rows: [
          '................',
          '.............kk.',
          '............kWk.',
          '...........kWwk.',
          '..........kWwk..',
          '.........kWwk.k.',
          '........kWwk..s.',
          '.......kWwk...s.',
          '......kWwk....s.',
          '.....kWwk.....s.',
          '....kWwk.....kqk',
          '...kWmk......kck',
          '..kWbk........k.',
          '..kbk...........',
          '...k............',
          '................',
        ],
      };
    default:
      return null;
  }
}

const CROP_SPECS: Record<string, PixelIconSpec> = {
  turnip: {
    palette: {
      k: INK,
      g: '#8ec05a',
      G: '#3e7338',
      p: '#f4a8b8',
      P: '#c46284',
      w: '#fffaf0',
      s: '#efe4cf',
    },
    rows: [
      '................',
      '.....kk..kk.....',
      '....kggkkGgk....',
      '....kgGggGgk....',
      '.....kGGGGk.....',
      '....kkppppkk....',
      '...kpPppppPpk...',
      '...kppppppppk...',
      '...kwwwwwwwwk...',
      '...kwwwsswwwk...',
      '....kwsssswk....',
      '.....kssssk.....',
      '......kssk......',
      '.......kk.......',
      '................',
      '................',
    ],
  },
  potato: {
    palette: {
      k: INK,
      l: '#dec28c',
      m: '#a86a3d',
      d: '#6e442c',
      s: '#4f3222',
    },
    rows: [
      '................',
      '................',
      '................',
      '.....kkkkkk.....',
      '...kkllllllkk...',
      '..kllmmmmmmllk..',
      '..klmmmdmmmmmk..',
      '.klmmmmmmmdmmmk.',
      '.kmmmdmmmmmmmmk.',
      '.kmmmmmmddmmmmk.',
      '..kmmmmmmmmddk..',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
    ],
  },
  tulip: {
    palette: {
      k: INK,
      r: '#f4a8b8',
      R: '#c44d34',
      y: '#ffd8e2',
      g: '#8ec05a',
      G: '#3e7338',
    },
    rows: [
      '................',
      '....kk.kk.kk....',
      '...kyrkrykryk...',
      '...krrryrrrrk...',
      '...krrRRRRrrk...',
      '....kRRRRRRk....',
      '.....kkkkkk.....',
      '.......kGk......',
      '....kk.kGk.kk...',
      '...kggkkGkkggk..',
      '....kgGkGkGgk...',
      '.....kGGGGgk....',
      '.......kGk......',
      '.......kGk......',
      '........k.......',
      '................',
    ],
  },
  strawberry: {
    palette: {
      k: INK,
      g: '#8ec05a',
      G: '#3e7338',
      r: '#e25444',
      R: '#b84a39',
      s: '#ffd8a8',
    },
    rows: [
      '................',
      '.....kkkkkk.....',
      '....kggGGggk....',
      '...kkGGGGGGkk...',
      '..krrrrsrrrrrk..',
      '..krrsrrrrsrrk..',
      '..krrrrrrsrrRk..',
      '..krsrrrrrrrRk..',
      '...krrsrrrrRk...',
      '...krrrrsRRRk...',
      '....krrRRRRk....',
      '.....kRRRRk.....',
      '......kRRk......',
      '.......kk.......',
      '................',
      '................',
    ],
  },
  sunburst_melon: {
    palette: {
      k: INK,
      g: '#629c44',
      y: '#f2c144',
      l: '#ffe47a',
      d: '#d8943a',
    },
    rows: [
      '................',
      '.......kkk......',
      '......kggk......',
      '....kkkkkkk.....',
      '...klllyyyyk....',
      '..klllydyyyyk...',
      '..klyyydyyydk...',
      '..kyydyyyydyk...',
      '..kyyyddyyddk...',
      '..kdyyyyydddk...',
      '...kdddddddk....',
      '....kkkkkkk.....',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  blueberry: {
    palette: {
      k: INK,
      g: '#629c44',
      l: '#5ec2c6',
      b: '#368ba8',
      d: '#215375',
    },
    rows: [
      '................',
      '......kkkk......',
      '.....kggggk.....',
      '...kkkk..kkkk...',
      '..kllbbkkllbbk..',
      '.klbbbdkklbbbd..',
      '.kbbbbdkkbbbbdk.',
      '..kdddkbbbdddk..',
      '....kkllbbbk....',
      '...kllbbbbbbk...',
      '...kbbbbbbddk...',
      '....kddddddk....',
      '.....kkkkkk.....',
      '................',
      '................',
      '................',
    ],
  },
  sweet_corn: {
    palette: {
      k: INK,
      y: '#f2c144',
      l: '#ffe47a',
      d: '#d8943a',
      g: '#8ec05a',
      G: '#3e7338',
    },
    rows: [
      '................',
      '.......kkk......',
      '......klyyk.....',
      '.....klydyyk....',
      '.....kydyyyk....',
      '.....klydyyk....',
      '....kkydyyyk....',
      '...kggklydykk...',
      '...kgGkydyyGgk..',
      '....kGklydGGk...',
      '....kGGkkkGGk...',
      '.....kGGGGgk....',
      '......kGGgk.....',
      '.......kkk......',
      '................',
      '................',
    ],
  },
  golden_wheat: {
    palette: {
      k: INK,
      l: '#ffe47a',
      y: '#f2c144',
      d: '#c9a44c',
      b: '#a86a3d',
    },
    rows: [
      '................',
      '........kk......',
      '.......kllk.....',
      '......klyyk.....',
      '.....klykydk....',
      '....klykydk.....',
      '...klykydk......',
      '...kydydk.......',
      '..kydkdk........',
      '..kdkbk.........',
      '..kkbk..........',
      '...kbk..........',
      '..kbk...........',
      '..kk............',
      '................',
      '................',
    ],
  },
  sweet_yam: {
    palette: {
      k: INK,
      p: '#c44d34',
      d: '#7c2e48',
      l: '#e87e78',
      y: '#f2c144',
    },
    rows: [
      '................',
      '...........kk...',
      '.........kkllk..',
      '........klllppk.',
      '......kkpppppdk.',
      '....kkllppppddk.',
      '...kllppppppdk..',
      '..kllppppppddk..',
      '..kpppppddddk...',
      '..kppddddddk....',
      '...kddddkkk.....',
      '...kddkk........',
      '....kk..........',
      '................',
      '................',
      '................',
    ],
  },
  cranberry: {
    palette: {
      k: INK,
      g: '#629c44',
      r: '#c44d34',
      l: '#f4a8b8',
      d: '#7c2222',
    },
    rows: [
      '................',
      '......kkkk......',
      '.....kggggk.....',
      '...kkkkkkkkkk...',
      '..krlrrkkrlrrk..',
      '.krrrrdkkrrrrdk.',
      '.krrrddkkrrrddk.',
      '..kdddkrlrrddk..',
      '....kkrrrrrrk...',
      '...krlrrrrddk...',
      '...krrrrddddk...',
      '....kddddddk....',
      '.....kkkkkk.....',
      '................',
      '................',
      '................',
    ],
  },
  golden_pumpkin: {
    palette: {
      k: INK,
      g: '#3e7338',
      G: '#629c44',
      l: '#ffb84d',
      o: '#ff7b3b',
      d: '#b84a39',
    },
    rows: [
      '................',
      '.......kkk......',
      '......kGgk......',
      '......kggk......',
      '...kkkkkkkkkk...',
      '..klloolloollk..',
      '.kllloooloooodk.',
      '.kllooooloooodk.',
      '.kloooooolooodk.',
      '.kloooooolooodk.',
      '.kdoooooodooddk.',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
    ],
  },
  frost_radish: {
    palette: {
      k: INK,
      g: '#8cc6dc',
      G: '#2e5c4a',
      w: '#eef5fa',
      b: '#bfd3e6',
      i: '#5ec2c6',
    },
    rows: [
      '................',
      '.....kk..kk.....',
      '....kggkkGgk....',
      '....kgGggGgk....',
      '.....kGGGGk.....',
      '....kkiiiikk....',
      '...kiwwwwwwik...',
      '...kwwwwwwwwk...',
      '...kwwbbbbwwk...',
      '....kbbbbbbk....',
      '.....kbbbbk.....',
      '......kbbk......',
      '.......kk.......',
      '................',
      '................',
      '................',
    ],
  },
  snowdrop_herb: {
    palette: {
      k: INK,
      g: '#2e5c4a',
      G: '#5ec2c6',
      w: '#eef5fa',
      b: '#bfd3e6',
    },
    rows: [
      '................',
      '......kkkk......',
      '.....kgGGgk.....',
      '....kGk..kGk....',
      '...kGk....kk....',
      '..kwwk....kGk...',
      '.kwwwwk...kGk...',
      '.kwwbbk..kGk....',
      '..kbbk...kGk....',
      '...kk...kGGk....',
      '.......kggGk....',
      '......kggggk....',
      '.......kkkk.....',
      '................',
      '................',
      '................',
    ],
  },
  starlight_root: {
    palette: {
      k: INK,
      y: '#e8ff7a',
      g: '#f2c144',
      b: '#8cc6dc',
      p: '#56487a',
    },
    rows: [
      '................',
      '.......kk.......',
      '......kyyk......',
      '....kkyyyyk.....',
      '...kyyyyyyyk....',
      '....kkyyyyk.....',
      '.....kpppk......',
      '....kpbbbpk.....',
      '....kbbbbbpk....',
      '.....kbbppk.....',
      '....kpk..kpk....',
      '...kpk....kpk...',
      '....k......k....',
      '................',
      '................',
      '................',
    ],
  },
};

const SEED_ACCENT_COLORS: Record<string, { main: string; hi: string }> = {
  turnip: { main: '#f4a8b8', hi: '#fffaf0' },
  potato: { main: '#a86a3d', hi: '#dec28c' },
  tulip: { main: '#c44d34', hi: '#f4a8b8' },
  strawberry: { main: '#b84a39', hi: '#8ec05a' },
  sunburst_melon: { main: '#f2c144', hi: '#629c44' },
  blueberry: { main: '#368ba8', hi: '#5ec2c6' },
  sweet_corn: { main: '#f2c144', hi: '#ffe47a' },
  golden_wheat: { main: '#c9a44c', hi: '#ffe47a' },
  sweet_yam: { main: '#c44d34', hi: '#e87e78' },
  cranberry: { main: '#b84a39', hi: '#f4a8b8' },
  golden_pumpkin: { main: '#ff7b3b', hi: '#ffb84d' },
  frost_radish: { main: '#8cc6dc', hi: '#eef5fa' },
  snowdrop_herb: { main: '#eef5fa', hi: '#5ec2c6' },
  starlight_root: { main: '#e8ff7a', hi: '#8cc6dc' },
};

function buildSeedSpec(cropId: string): PixelIconSpec | null {
  const accent = SEED_ACCENT_COLORS[cropId];
  if (!accent) return null;
  return {
    palette: {
      k: INK,
      t: '#dec28c',
      p: '#efe4cf',
      d: '#a86a3d',
      a: accent.main,
      h: accent.hi,
    },
    rows: [
      '................',
      '...kkkkkkkkkk...',
      '..kttttttttttk..',
      '..kddddddddddk..',
      '..kppppppppppk..',
      '..kpptttttpppk..',
      '..kptphhhhtppk..',
      '..kptphaaatppk..',
      '..kptpaaaatppk..',
      '..kptttaaatppk..',
      '..kppppppppppk..',
      '..kttttttttttk..',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
    ],
  };
}

const RESOURCE_SPECS: Record<string, PixelIconSpec> = {
  wood: {
    palette: { k: INK, l: WOOD_LIGHT, m: WOOD_MID, d: WOOD_DARK, s: '#efe4cf' },
    rows: [
      '................',
      '................',
      '.......kkkkk....',
      '......kssllmk...',
      '.....kssllmmmk..',
      '....kllmddddmk..',
      '...kllmmdddddk..',
      '..kllmmmdmmmk...',
      '.kllmmmdmmmk....',
      '.kssmmmdmmk.....',
      '.kssmmddmk......',
      '..kkkkkkk.......',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  hardwood: {
    palette: { k: INK, l: '#a86a3d', m: '#6e442c', d: '#4f3222', s: '#dec28c' },
    rows: [
      '................',
      '.....kkkkkk.....',
      '....ksssssskk...',
      '...kssllllmmdk..',
      '...kllmddddmdk..',
      '..kllmmddddmdk..',
      '..kmmmdmmmmddk..',
      '..kmmmdmmmmddk..',
      '..kmmddmmmmddk..',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  stone: {
    palette: { k: INK, l: METAL_LIGHT, m: METAL_MID, d: METAL_DARK },
    rows: [
      '................',
      '................',
      '.....kkkkkk.....',
      '...kkllllllkk...',
      '..kllmmmmmmmlk..',
      '.kllmmmmmmmdmmk.',
      '.klmmmmmmmdddmk.',
      '.kmmmmmmdddddk..',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  coal: {
    palette: { k: INK, l: '#545863', m: '#363942', d: '#1f222a' },
    rows: [
      '................',
      '................',
      '.....kkkkk......',
      '...kklllmmkk....',
      '..kllmmmmddmk...',
      '.kllmddddddmmk..',
      '.kmmdddddddddk..',
      '.kmddddddddddk..',
      '..kdddddddddk...',
      '...kkkkkkkkk....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  copper_ore: {
    palette: { k: INK, s: METAL_MID, d: METAL_DARK, c: COPPER_MID, l: COPPER_LIGHT },
    rows: [
      '................',
      '................',
      '.....kkkkkk.....',
      '...kkssllsskk...',
      '..kssslccssddk..',
      '.kslcsssllcdddk.',
      '.ksccssslccdddk.',
      '.kddssccccddddk.',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  gold_ore: {
    palette: { k: INK, s: METAL_MID, d: METAL_DARK, g: GOLD_MID, l: GOLD_LIGHT },
    rows: [
      '................',
      '................',
      '.....kkkkkk.....',
      '...kkssllsskk...',
      '..kssslggssddk..',
      '.kslgsssllgdddk.',
      '.ksggssslggdddk.',
      '.kddssggggddddk.',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  copper_bar: {
    palette: { k: INK, l: COPPER_LIGHT, m: COPPER_MID, d: COPPER_DARK },
    rows: [
      '................',
      '................',
      '................',
      '....kkkkkkkk....',
      '...kllllllllk...',
      '..kllmmmmmmmdk..',
      '..kmmmmmmmmddk..',
      '..kmdddddddddk..',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  gold_bar: {
    palette: { k: INK, l: GOLD_LIGHT, m: GOLD_MID, d: GOLD_DARK },
    rows: [
      '................',
      '................',
      '................',
      '....kkkkkkkk....',
      '...kllllllllk...',
      '..kllmmmmmmmdk..',
      '..kmmmmmmmmddk..',
      '..kmdddddddddk..',
      '..kddddddddddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  fiber: {
    palette: { k: INK, l: '#8ec05a', m: '#629c44', d: '#3e7338' },
    rows: [
      '................',
      '.......kk.......',
      '....kk.klk..kk..',
      '...klk.kmk.klk..',
      '...kmkklmkkmk...',
      '..kllmmmmmmmk...',
      '..kmmmdmmdmmk...',
      '...kddddddddk...',
      '....kddddddk....',
      '.....kkkkkk.....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
};

const FORAGE_SPECS: Record<string, PixelIconSpec> = {
  wild_daffodil: {
    palette: {
      k: INK,
      l: '#ffe47a',
      y: '#f2c144',
      o: '#ff7b3b',
      g: '#8ec05a',
      G: '#3e7338',
    },
    rows: [
      '................',
      '.....kk..kk.....',
      '....kllyyllk....',
      '...klllooollk...',
      '..kllyooyyollk..',
      '..kyyyoooyyyyk..',
      '...kyyyyyyyyk...',
      '....kkkyykkk....',
      '.......kGk......',
      '....kk.kGk.kk...',
      '...kggkkGkkggk..',
      '....kGGkGkGGk...',
      '.....kGGGGgk....',
      '.......kGk......',
      '.......kkk......',
      '................',
    ],
  },
  spring_berry: {
    palette: {
      k: INK,
      g: '#8ec05a',
      G: '#3e7338',
      p: '#f4a8b8',
      P: '#c46284',
      w: '#fffaf0',
    },
    rows: [
      '................',
      '......kkkk......',
      '.....kggggk.....',
      '...kkkGGGGkkk...',
      '..kwwppkkppPPk..',
      '.kwwpppkpppppPk.',
      '.kppppPkkppppPk.',
      '..kPPPkwwppPPk..',
      '...kkkpwwppppk..',
      '....kppppppppk..',
      '....kppPPPPPPk..',
      '.....kPPPPPPk...',
      '......kkkkkk....',
      '................',
      '................',
      '................',
    ],
  },
  sweet_mint: {
    palette: {
      k: INK,
      l: '#a4e070',
      m: '#629c44',
      d: '#2e5c4a',
    },
    rows: [
      '................',
      '......kkkk......',
      '.....kllllk.....',
      '...kkkmmmmkk....',
      '..klllmdkkllk...',
      '.klmmmmkklmmmk..',
      '.kmddmkklmddmk..',
      '..kkkk.kmddmk...',
      '....kk.kdkkkk...',
      '...kllkkdkllk...',
      '...kmmmdklmmmk..',
      '....kdddkmddmk..',
      '.....kkkkddddk..',
      '.......kdkkkk...',
      '........kk......',
      '................',
    ],
  },
  sun_berry: {
    palette: {
      k: INK,
      g: '#629c44',
      G: '#3e7338',
      h: '#ffe47a',
      y: '#ffb84d',
      d: '#d8943a',
    },
    rows: [
      '................',
      '......kkkk......',
      '.....kggGgk.....',
      '....kkGGGGkk....',
      '...khhhyyyyyk...',
      '..khhhyyyyyydk..',
      '..khyyyyyyyydk..',
      '..kyyyyddyyyydk.',
      '..kyyydhhdyddk..',
      '...kyyddddydk...',
      '....kddddddk....',
      '.....kkkkkk.....',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  chanterelle: {
    palette: {
      k: INK,
      h: '#ffe47a',
      l: '#ffb84d',
      m: '#d8943a',
      d: '#a86a3d',
    },
    rows: [
      '................',
      '....kkkkkkkk....',
      '..kkhhhhhhhhkk..',
      '.khhlllllllllhk.',
      '.kllllllllllmmk.',
      '..kllmmmmmmmmdk.',
      '...kkmmdddddkk..',
      '.....kmmdddk....',
      '.....kmmdddk....',
      '.....kmmdddk....',
      '......kmddk.....',
      '......kmddk.....',
      '......kdddk.....',
      '.......kkk......',
      '................',
      '................',
    ],
  },
  wild_chestnut: {
    palette: {
      k: INK,
      h: '#dec28c',
      l: '#a86a3d',
      m: '#6e442c',
      d: '#4f3222',
      c: '#efe4cf',
    },
    rows: [
      '................',
      '.......kk.......',
      '......kddk......',
      '....kkllllkk....',
      '...kllllllllk...',
      '..kllhllllmmmk..',
      '..klhhlmmmmddk..',
      '..kllmmmmmmddk..',
      '..kmmmmmmmdddk..',
      '...kccchhhcck...',
      '....kcccccck....',
      '.....kkkkkk.....',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  frost_truffle: {
    palette: {
      k: INK,
      w: '#eef5fa',
      l: '#bfd3e6',
      m: '#8cc6dc',
      d: '#545863',
    },
    rows: [
      '................',
      '................',
      '.....kkkkkk.....',
      '...kkwwwwllkk...',
      '..kwwwllllllmk..',
      '.kwwllllmmllllk.',
      '.kllmmmmddmmmdk.',
      '.klmmddddddmddk.',
      '..kddddddddddk..',
      '...kddddddddk...',
      '....kkkkkkkk....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  winter_holly: {
    palette: {
      k: INK,
      g: '#3e7338',
      G: '#2e5c4a',
      r: '#e25444',
      d: '#b84a39',
      h: '#ffd8e2',
    },
    rows: [
      '................',
      '..kk........kk..',
      '.kggk......kGGk.',
      '.kgGgk....kGGgk.',
      '..kgGGkkkkGGgk..',
      '...kGGkhhkGGk...',
      '..kGGkhrddkGGk..',
      '.kGGkkrdrrkGGgk.',
      '.kGgkhrddrhkGgk.',
      '..kkkrrddrrkkk..',
      '....kddddddk....',
      '...kgGkkkkGGk...',
      '..kggk....kggk..',
      '...kk......kk...',
      '................',
      '................',
    ],
  },
};

const FISH_SPECS: Record<string, PixelIconSpec> = {
  brook_minnow: {
    palette: { k: INK, l: '#5ec2c6', m: '#3e7338', b: '#efe4cf', d: '#215375' },
    rows: [
      '................',
      '................',
      '................',
      '......kkkk......',
      '....kkllllkk....',
      '...kllmmmmmmk.kk',
      '..klkmmmmmmmkkdk',
      '.klllmmmmmmmkddk',
      '.kbbbmmmmmmmkddk',
      '..kbbbbbbbbkkdk.',
      '...kkbbbbkk..kk.',
      '.....kkkk.......',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  silver_carp: {
    palette: { k: INK, l: '#eef5fa', m: '#cfd4dc', d: '#8c8f96', b: '#efe4cf', r: '#b84a39' },
    rows: [
      '................',
      '.......kkkk.....',
      '......kddddk....',
      '....kkllllllkk..',
      '...kllmmmmmmmlk.',
      '..klkmmmmmmmmkk.',
      '.klllmmmmmmmkrrk',
      '.kbbbmmmmmmmkrrk',
      '.kbbbbddddddkrrk',
      '..kbbbbbbbbkkrrk',
      '...kkbbbbkk..kk.',
      '.....kkkk.......',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  rainbow_trout: {
    palette: { k: INK, g: '#629c44', b: '#368ba8', p: '#f4a8b8', w: '#efe4cf', d: '#215375' },
    rows: [
      '................',
      '.......kkk......',
      '......kgggk.....',
      '....kkbbbbdkk...',
      '...kbbggbbbddk..',
      '..kbkppppppppkk.',
      '.kbbppppppppkddk',
      '.kwwppppppppkddk',
      '..kwwwwwwwwwkddk',
      '...kkwwwwwkk.kk.',
      '.....kkkkk......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  sun_perch: {
    palette: { k: INK, y: '#f2c144', l: '#ffe47a', o: '#ff7b3b', d: '#a86a3d', b: '#efe4cf' },
    rows: [
      '................',
      '.....kk.kk.kk...',
      '....kookyooky...',
      '....kllllllllk..',
      '..kklydyydyydkk.',
      '.klklydyydyydkok',
      '.kllyyyyyyyyykok',
      '.kbbbydyydyydkok',
      '..kbbddddddddkk.',
      '...kkbbbbbbkk...',
      '.....kkkkkk.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  autumn_salmon: {
    palette: { k: INK, r: '#c44d34', o: '#d8943a', s: '#485468', p: '#f4a8b8', w: '#efe4cf' },
    rows: [
      '................',
      '......kkkk......',
      '.....kssssk.....',
      '...kksssssskk...',
      '..kssrrrrrrrrkk.',
      '.kskrooorrrrokkk',
      '.kppoorrrrrrosk.',
      '.kwwrrrrrrrrssk.',
      '..kwwwwwwwrrksk.',
      '...kkwwwkk..kkk.',
      '.....kkk........',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  moonlit_catfish: {
    palette: { k: INK, d: '#485468', v: '#56487a', l: '#8cc6dc', y: '#f2c144', s: '#1f2747' },
    rows: [
      '................',
      '................',
      '.....kkkkkk.....',
      '...kkvvvvvvkk...',
      '..kvyvvvvvvvvk..',
      '.kdvvvvvddddvkk.',
      'kkdvvvddddddklsk',
      '.kldddddddddklsk',
      'kkllllllllllklsk',
      '..kkllllllkk.kk.',
      '....kkkkkk......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  raindrop_koi: {
    palette: { k: INK, w: '#fffaf0', r: '#c44d34', g: '#ffb84d', b: '#5ec2c6' },
    rows: [
      '................',
      '......kkkk......',
      '.....kggggk.....',
      '...kkwwrrwwkk...',
      '..kwrwwrrwwwwk..',
      '.kwkwwrrrrwwrkk.',
      '.kwwwwrrrrrrkwwk',
      '.kbbwwwwwwwwkrrk',
      '..kbbwwrrwwgkggk',
      '...kkbbbbkk.kwk.',
      '.....kkkk....k..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  glimmer_sturgeon: {
    palette: { k: INK, d: '#215375', m: '#368ba8', l: '#5ec2c6', g: '#e8ff7a', y: '#f2c144' },
    rows: [
      '................',
      '......kkk.......',
      '.....klllk......',
      '...kkddgddkkk...',
      '..kddgmmmgmmdk..',
      '.kdkmmmgmmmgmkk.',
      '.kllmmmmmmmmkddk',
      '.kllmmmyymmmkggk',
      '..kllmmmmmmmkddk',
      '...kkllllllkk.kk',
      '.....kkkkkk.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
};

const FALLBACK_SPEC: PixelIconSpec = {
  palette: { k: INK, s: '#efe4cf', t: '#dec28c' },
  rows: [
    '................',
    '................',
    '....kkkkkkkk....',
    '...kssssssssk...',
    '...kssttttssk...',
    '...kstssssstk...',
    '...kstssssstk...',
    '...kssttttssk...',
    '...kssssssssk...',
    '....kkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
};

function resolveIconSpec(itemId: string, toolTier: ToolTier = 0): PixelIconSpec {
  const tool = buildToolSpec(itemId, toolTier);
  if (tool) return tool;
  if (itemId.startsWith('seed_')) {
    const seedSpec = buildSeedSpec(itemId.slice(5));
    if (seedSpec) return seedSpec;
  }
  const crop = CROP_SPECS[itemId];
  if (crop) return crop;
  const resource = RESOURCE_SPECS[itemId];
  if (resource) return resource;
  const forage = FORAGE_SPECS[itemId];
  if (forage) return forage;
  const fish = FISH_SPECS[itemId];
  if (fish) return fish;
  return FALLBACK_SPEC;
}

function renderPixelRects(spec: PixelIconSpec): ReactElement[] {
  const rects: ReactElement[] = [];
  for (let y = 0; y < spec.rows.length; y += 1) {
    const row = spec.rows[y] ?? '';
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      const fill = spec.palette[ch];
      if (!fill) {
        x += 1;
        continue;
      }
      let span = 1;
      while (x + span < row.length && row[x + span] === ch) {
        span += 1;
      }
      rects.push(<rect key={`${y}_${x}`} x={x} y={y} width={span} height={1} fill={fill} />);
      x += span;
    }
  }
  return rects;
}

export interface ItemIconProps {
  itemId: string;
  size?: number;
  toolTier?: ToolTier;
  quality?: Quality;
  className?: string;
}

export function ItemIcon({
  itemId,
  size = 32,
  toolTier = 0,
  className,
}: ItemIconProps) {
  const spec = resolveIconSpec(itemId, toolTier);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {renderPixelRects(spec)}
    </svg>
  );
}

export function hasDedicatedItemIcon(itemId: string): boolean {
  if (buildToolSpec(itemId) !== null) return true;
  if (itemId.startsWith('seed_') && buildSeedSpec(itemId.slice(5)) !== null) return true;
  if (itemId in CROP_SPECS) return true;
  if (itemId in RESOURCE_SPECS) return true;
  if (itemId in FORAGE_SPECS) return true;
  if (itemId in FISH_SPECS) return true;
  return false;
}
