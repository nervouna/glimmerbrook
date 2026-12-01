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
    waterCan: string;
    starQuality: string;
    mute: string;
    unmute: string;
    pauseBtn: string;
    interact: string;
    action: string;
    slotSelect: string;
    edibleHint: string;
  };
  prompts: {
    harvest: string;
    shipItem: string;
    refillWater: string;
    sleep: string;
    checkForecast: string;
    enterFarmhouse: string;
    exitFarmhouse: string;
    inspectTrophy: string;
    warmHearth: string;
  };
  landmarks: {
    farmhouse: string;
    farmhouseDoor: string;
    farmhouseExit: string;
    shippingBin: string;
    workbench: string;
    stoneWell: string;
    coopPad: string;
    windmillRuin: string;
    brokenBridge: string;
    northExit: string;
    eastExit: string;
  };
  farmhouse: {
    bed: string;
    bedPrompt: string;
    fireplace: string;
    trophyShelf: string;
    desk: string;
    sleepConfirm: string;
    sleepCancel: string;
  };
  crops: {
    turnip: string;
    potato: string;
    tulip: string;
    strawberry: string;
    sunburst_melon: string;
    blueberry: string;
    sweet_corn: string;
    golden_wheat: string;
    sweet_yam: string;
    cranberry: string;
    golden_pumpkin: string;
    frost_radish: string;
    snowdrop_herb: string;
    starlight_root: string;
  };
  seeds: {
    turnip: string;
    potato: string;
    tulip: string;
    strawberry: string;
    sunburst_melon: string;
    blueberry: string;
    sweet_corn: string;
    golden_wheat: string;
    sweet_yam: string;
    cranberry: string;
    golden_pumpkin: string;
    frost_radish: string;
    snowdrop_herb: string;
    starlight_root: string;
  };
  tools: {
    hoe: string;
    watering_can: string;
    axe: string;
    pickaxe: string;
    sickle: string;
    fishing_rod: string;
  };
  resources: {
    wood: string;
    hardwood: string;
    stone: string;
    coal: string;
    copper_ore: string;
    gold_ore: string;
    copper_bar: string;
    gold_bar: string;
    fiber: string;
  };
  shipping: {
    title: string;
    daySummary: string;
    emptyBin: string;
    itemHeader: string;
    qtyHeader: string;
    unitHeader: string;
    totalHeader: string;
    totalEarned: string;
    passedOutBadge: string;
    continueBtn: string;
    shippedToast: string;
  };
  pause: {
    title: string;
    resume: string;
    saveNow: string;
    saveToSlot: string;
    loadSlot: string;
    slotLabel: string;
    autosaveSlot: string;
    emptySlot: string;
    activeBadge: string;
    midDayBadge: string;
    morningBadge: string;
    corruptSlot: string;
    savedSuccess: string;
    loadedSuccess: string;
    exportJson: string;
    importJson: string;
    audioSection: string;
    slotsSection: string;
    languageSection: string;
    muteToggle: string;
    mutedOn: string;
    mutedOff: string;
    masterVolume: string;
    musicVolume: string;
    sfxVolume: string;
  };
  objectives: {
    title: string;
    stepTill: string;
    stepPlant: string;
    stepWater: string;
    stepSleep: string;
    completed: string;
    dismiss: string;
  };
  notes: {
    orenTitle: string;
    orenPassOut: string;
    orenWelcome: string;
  };
  weathervane: {
    title: string;
    tomorrowLabel: string;
    sunnyForecast: string;
    breezyForecast: string;
    rainyForecast: string;
    snowfallForecast: string;
  };
  toasts: {
    outOfReach: string;
    wrongSeason: string;
    needTilledSoil: string;
    wateringCanEmpty: string;
    wateringCanRefilled: string;
    needCopperAxe: string;
    cannotEat: string;
    cannotShip: string;
    shippingBinEmptyHand: string;
    staminaFull: string;
    cannotPlantHere: string;
    cannotUseIndoors: string;
    useNearWater: string;
    bridgeBroken: string;
    hearthWarm: string;
    trophyProgress: string;
    workbenchSoon: string;
    roadClosed: string;
    corruptRecovery: string;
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
    waterCan: '水量',
    starQuality: '星级',
    mute: '静音',
    unmute: '取消静音',
    pauseBtn: '菜单',
    interact: '互动',
    action: '使用',
    slotSelect: '快捷栏',
    edibleHint: '可食用 (+{stamina} 体力)',
  },
  prompts: {
    harvest: '采摘 {item}',
    shipItem: '放入出货箱',
    refillWater: '水井装水',
    sleep: '上床休息',
    checkForecast: '查看明日天气',
    enterFarmhouse: '进入农舍',
    exitFarmhouse: '走出农舍',
    inspectTrophy: '查看溪谷纪念架',
    warmHearth: '烤烤暖炉',
  },
  landmarks: {
    farmhouse: '温馨农舍',
    farmhouseDoor: '进入农舍',
    farmhouseExit: '离开农舍',
    shippingBin: '出货箱',
    workbench: '木工台',
    stoneWell: '石砌水井',
    coopPad: '鸡舍地基',
    windmillRuin: '山顶风车遗迹',
    brokenBridge: '断石桥',
    northExit: '通往溪畔广场',
    eastExit: '通往微风河岸',
  },
  farmhouse: {
    bed: '木床',
    bedPrompt: '休息并结束今天',
    fireplace: '暖炉',
    trophyShelf: '溪谷纪念架',
    desk: '气象年历桌',
    sleepConfirm: '睡到明天清晨',
    sleepCancel: '再待一会儿',
  },
  crops: {
    turnip: '白萝卜',
    potato: '土豆',
    tulip: '郁金香',
    strawberry: '草莓',
    sunburst_melon: '日光甜瓜',
    blueberry: '蓝莓',
    sweet_corn: '甜玉米',
    golden_wheat: '金麦',
    sweet_yam: '红薯',
    cranberry: '蔓越莓',
    golden_pumpkin: '金南瓜',
    frost_radish: '霜雪萝卜',
    snowdrop_herb: '雪铃草',
    starlight_root: '星光根',
  },
  seeds: {
    turnip: '白萝卜种子',
    potato: '土豆种子',
    tulip: '郁金香球茎',
    strawberry: '草莓种子',
    sunburst_melon: '日光甜瓜种子',
    blueberry: '蓝莓种子',
    sweet_corn: '甜玉米种子',
    golden_wheat: '金麦种子',
    sweet_yam: '红薯种子',
    cranberry: '蔓越莓种子',
    golden_pumpkin: '金南瓜种子',
    frost_radish: '霜雪萝卜种子',
    snowdrop_herb: '雪铃草种子',
    starlight_root: '星光根种子',
  },
  tools: {
    hoe: '锄头',
    watering_can: '洒水壶',
    axe: '斧头',
    pickaxe: '十字镐',
    sickle: '镰刀',
    fishing_rod: '钓竿',
  },
  resources: {
    wood: '木材',
    hardwood: '硬木',
    stone: '石料',
    coal: '煤炭',
    copper_ore: '铜矿石',
    gold_ore: '金矿石',
    copper_bar: '铜锭',
    gold_bar: '金锭',
    fiber: '纤维',
  },
  shipping: {
    title: '今日农庄出货清单',
    daySummary: '第 {day} 天农庄结算',
    emptyBin: '昨晚没有寄出农作物',
    itemHeader: '物品',
    qtyHeader: '数量',
    unitHeader: '单价',
    totalHeader: '金额',
    totalEarned: '总计收入',
    passedOutBadge: '夜间昏睡',
    continueBtn: '迎接新的一天',
    shippedToast: '已放入出货箱',
  },
  pause: {
    title: '系统菜单',
    resume: '继续游戏',
    saveNow: '立即存档（日中）',
    saveToSlot: '存到此槽',
    loadSlot: '读取存档',
    slotLabel: '存档槽 {slot}',
    autosaveSlot: '清晨自动存档',
    emptySlot: '空存档位',
    activeBadge: '当前',
    midDayBadge: '日中存档',
    morningBadge: '清晨',
    corruptSlot: '存档已损坏',
    savedSuccess: '进度已保存',
    loadedSuccess: '进度已读取',
    exportJson: '导出 JSON 备份',
    importJson: '导入 JSON 备份',
    audioSection: '声音设置',
    slotsSection: '存档管理',
    languageSection: '界面语言',
    muteToggle: '静音开关',
    mutedOn: '已静音',
    mutedOff: '开启',
    masterVolume: '主音量',
    musicVolume: '音乐音量',
    sfxVolume: '音效音量',
  },
  objectives: {
    title: '农庄初日指引',
    stepTill: '用锄头开垦一片土地',
    stepPlant: '播下白萝卜种子',
    stepWater: '用洒水壶浇透作物',
    stepSleep: '回到农舍木床休息',
    completed: '农庄步入正轨啦',
    dismiss: '收起',
  },
  notes: {
    orenTitle: '奥伦爷爷的字条',
    orenPassOut: '昨晚见你在田边累得睡着了，我顺道把你送回屋里休息。别太勉强自己，先吃点东西再下地吧。',
    orenWelcome: '欢迎来到微光溪谷！桌上留了十粒白萝卜种子和全套农具，趁着春光正好，先开垦一小块田地吧。',
  },
  weathervane: {
    title: '屋顶风向标预报',
    tomorrowLabel: '明日天气',
    sunnyForecast: '明天阳光明媚，适合下地干活与户外散步。',
    breezyForecast: '明天微风轻拂，花瓣与树叶会随风飘落。',
    rainyForecast: '明天将有细雨滋润溪谷，露天的耕地会自动浇水。',
    snowfallForecast: '明天将飘起轻雪，记得在壁炉旁暖暖身子。',
  },
  toasts: {
    outOfReach: '距离太远，够不到那里',
    wrongSeason: '这颗种子不适合当前季节',
    needTilledSoil: '需要先用锄头翻耕土地',
    wateringCanEmpty: '洒水壶没水了，去池塘或水井装水吧',
    wateringCanRefilled: '洒水壶已装满清泉',
    needCopperAxe: '需要铜斧头才能砍伐硬木',
    cannotEat: '这个物品无法直接食用',
    cannotShip: '工具不能放入出货箱',
    shippingBinEmptyHand: '先手持农作物或资源再放入出货箱',
    staminaFull: '体力充沛，暂时不用吃东西',
    cannotPlantHere: '室内无法播种作物',
    cannotUseIndoors: '这件工具无法在室内使用',
    useNearWater: '请靠近池塘或河岸再抛竿',
    bridgeBroken: '南侧石桥尚未修好，暂无法通行',
    hearthWarm: '壁炉的暖意烘得浑身舒坦',
    trophyProgress: '溪谷复兴进度：{stage} / 4',
    workbenchSoon: '木工台配方将在后续阶段解锁',
    roadClosed: '农庄外围道路将于后续阶段开放',
    corruptRecovery: '已安全跳过损坏的存档记录',
  },
};
