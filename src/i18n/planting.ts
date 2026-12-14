import type { Locale } from './index';

const en = {
  title: 'Planting calendar',
  today: 'Today',
  sow: 'Sow',
  harvest: 'Harvest',
  festival: 'Festival',
  first: 'Sow today, first pick',
  tooLate: 'Too late outdoors',
  advice: 'Save seeds or plant near a Warmth Brazier.',
  yield: '×{count} per pick',
  regrowth: 'every {days} days',
  once: 'single harvest',
  grow: '{days} days to ripen',
  compare: 'Compare seeds',
  lastSow: 'Sow by',
  seedCost: 'Seed',
  gross: 'Gross',
  net: 'Net',
  assumptions: 'One seed outdoors without heat. Water daily and pick when ripe. Normal quality at current prices, no random extras.',
  risk: 'Crops wither on the first morning outside their growing seasons.',
};

const zh: typeof en = {
  title: '播种日历',
  today: '今天',
  sow: '播种',
  harvest: '收获',
  festival: '节庆',
  first: '今天播种，首收',
  tooLate: '露天播种已晚',
  advice: '可留种，或种在暖冬微光火盆旁。',
  yield: '每次收{count}份',
  regrowth: '每{days}天再收',
  once: '只收一次',
  grow: '{days}天成熟',
  compare: '比较种子',
  lastSow: '最晚播种',
  seedCost: '种价',
  gross: '总收入',
  net: '净收益',
  assumptions: '按一粒种子、露天无加温计算。每天浇水，成熟即收。按普通品质和当前售价计算，不含随机增产。',
  risk: '进入不适宜的季节，作物会在第一天清晨枯萎。',
};

export const plantingCopy: Record<Locale, typeof en> = { en, 'zh-CN': zh };
