export interface Dictionary {
  app: {
    title: string;
    subtitle: string;
    loading: string;
    languageLabel: string;
    localeName: string;
  };
  seasons: {
    spring: string;
    summer: string;
    autumn: string;
    winter: string;
  };
  weather: {
    sunny: string;
    breezy: string;
    rainy: string;
    snowfall: string;
  };
  zones: {
    homestead: string;
    farmhouse: string;
    square: string;
    riverbank: string;
    quarry: string;
  };
  hud: {
    dayLabel: string;
    stamina: string;
    gold: string;
    controlsHint: string;
    move: string;
    rotate: string;
    stroll: string;
    paused: string;
    langToggle: string;
  };
  landmarks: {
    farmhouse: string;
    shippingBin: string;
    workbench: string;
    stoneWell: string;
    coopPad: string;
    windmillRuin: string;
    brokenBridge: string;
    northExit: string;
    eastExit: string;
  };
}

export const zh: Dictionary = {
  app: {
    title: '微光溪谷',
    subtitle: '45° 等距 3D 像素田园物语',
    loading: '正在唤醒溪谷晨光...',
    languageLabel: '语言',
    localeName: '简体中文',
  },
  seasons: {
    spring: '春季',
    summer: '夏季',
    autumn: '秋季',
    winter: '冬季',
  },
  weather: {
    sunny: '晴朗',
    breezy: '微风',
    rainy: '细雨',
    snowfall: '降雪',
  },
  zones: {
    homestead: '微光农庄',
    farmhouse: '农舍小屋',
    square: '溪畔广场',
    riverbank: '微风河岸',
    quarry: '幽林采石场',
  },
  hud: {
    dayLabel: '第 {day} 天',
    stamina: '体力',
    gold: '金币',
    controlsHint: 'WASD 移动  Q/E 旋转视角  Shift 漫步',
    move: '移动',
    rotate: '旋转',
    stroll: '漫步',
    paused: '已暂停',
    langToggle: '中文 / EN',
  },
  landmarks: {
    farmhouse: '温馨农舍',
    shippingBin: '出货箱',
    workbench: '木工台',
    stoneWell: '石砌水井',
    coopPad: '鸡舍地基',
    windmillRuin: '山顶风车遗迹',
    brokenBridge: '断石桥',
    northExit: '通往溪畔广场',
    eastExit: '通往微风河岸',
  },
};
