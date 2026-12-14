import type { Locale } from '../../i18n';

const en = {
  route: 'Walking route',
  exits: 'Exits',
  landmarks: 'Landmarks',
  north: 'North',
  south: 'South',
  east: 'East',
  west: 'West',
  northwest: 'Northwest',
  coop: 'Chicken Coop',
  barn: 'Livestock Barn',
};

export const atlasText: Record<Locale, typeof en> = {
  en,
  'zh-CN': {
    route: '步行路线',
    exits: '出口',
    landmarks: '地标',
    north: '北',
    south: '南',
    east: '东',
    west: '西',
    northwest: '西北',
    coop: '鸡舍',
    barn: '牧场畜棚',
  },
};
