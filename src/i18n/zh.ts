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
    mapBtn: string;
    journalBtn: string;
    gift: string;
    photoBtn: string;
    controlsShow: string;
    controlsHide: string;
  };
  prompts: {
    harvest: string;
    forage: string;
    shipItem: string;
    refillWell: string;
    refillWater: string;
    sleep: string;
    checkForecast: string;
    readDesk: string;
    enterFarmhouse: string;
    exitFarmhouse: string;
    inspectTrophy: string;
    warmHearth: string;
    travelTo: string;
    talkTo: string;
    readBulletin: string;
    petChicken: string;
    collectEggs: string;
    nestBox: string;
    addHay: string;
    openChest: string;
    collectMachine: string;
    machineWorking: string;
    useMachine: string;
    repairBridge: string;
    commissionCoop: string;
    restoreWindmill: string;
    useWindmill: string;
    offerShrine: string;
    festivalPicnic: string;
    festivalDerby: string;
    festivalHarvest: string;
    festivalLantern: string;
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
    southToHomestead: string;
    westToHomestead: string;
    nwToSquare: string;
    northToHomestead: string;
    stoneFountain: string;
    minaStore: string;
    bramSmithy: string;
    bulletinBoard: string;
    villagerCottage: string;
    fishingPier: string;
    steppingStones: string;
    soraEasel: string;
    glimmerShrine: string;
    waterfall: string;
    signpost: string;
    signpostNorth: string;
    signpostEast: string;
  };
  farmhouse: {
    bed: string;
    bedPrompt: string;
    fireplace: string;
    trophyShelf: string;
    desk: string;
    sleepConfirm: string;
    sleepCancel: string;
    earlySleepTitle: string;
    earlySleepBody: string;
    earlySleepConfirm: string;
    earlySleepCancel: string;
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
  forage: {
    wild_daffodil: string;
    spring_berry: string;
    sweet_mint: string;
    sun_berry: string;
    chanterelle: string;
    wild_chestnut: string;
    frost_truffle: string;
    winter_holly: string;
  };
  fish: {
    brook_minnow: string;
    silver_carp: string;
    rainbow_trout: string;
    sun_perch: string;
    autumn_salmon: string;
    moonlit_catfish: string;
    raindrop_koi: string;
    glimmer_sturgeon: string;
  };
  fishDesc: {
    brook_minnow: string;
    silver_carp: string;
    rainbow_trout: string;
    sun_perch: string;
    autumn_salmon: string;
    moonlit_catfish: string;
    raindrop_koi: string;
    glimmer_sturgeon: string;
  };
  animalItems: {
    egg: string;
    golden_egg: string;
    hay: string;
  };
  artisan: {
    artisan_flour: string;
    artisan_jam: string;
    strawberry_jam: string;
    starlight_jam: string;
    artisan_pickles: string;
    artisan_mayo: string;
    golden_mayo: string;
  };
  snacks: {
    honey_bun: string;
    berry_tart: string;
  };
  craftables: {
    furnace: string;
    sprinkler_basic: string;
    sprinkler_quality: string;
    preserve_jar: string;
    mayo_maker: string;
    lantern: string;
    fence: string;
    path_stone: string;
    path_wood: string;
    chest: string;
    planter: string;
    scarecrow: string;
  };
  craftableDesc: {
    furnace: string;
    sprinkler_basic: string;
    sprinkler_quality: string;
    preserve_jar: string;
    mayo_maker: string;
    lantern: string;
    fence: string;
    path_stone: string;
    path_wood: string;
    chest: string;
    planter: string;
    scarecrow: string;
  };
  shop: {
    openStoreBtn: string;
    openSmithyBtn: string;
    minaGreeting: string;
    bramGreeting: string;
    buyTab: string;
    sellTab: string;
    upgradesTab: string;
    commissionsTab: string;
    artisanRod: string;
    artisanRodDesc: string;
    newChick: string;
    newChickDesc: string;
    hayDesc: string;
    alreadyOwned: string;
    needCoop: string;
    coopFull: string;
    buyBtn: string;
    sellOneBtn: string;
    sellAllBtn: string;
    nothingToSell: string;
    purchasedToast: string;
    chickAdoptedToast: string;
    soldToast: string;
    upgradeBtn: string;
    upgradeCommissioned: string;
    upgradeInProgress: string;
    needBars: string;
    maxTier: string;
    tierBasic: string;
    tierCopper: string;
    tierGold: string;
    pendingUpgradeBanner: string;
    commissionPhaseHint: string;
    commissionBtn: string;
    perks: {
      hoe_copper: string;
      hoe_gold: string;
      wateringCan_copper: string;
      wateringCan_gold: string;
      axe_copper: string;
      axe_gold: string;
      pickaxe_copper: string;
      pickaxe_gold: string;
    };
  };
  journal: {
    title: string;
    subtitle: string;
    swapHint: string;
    inspectPrompt: string;
    craftBtn: string;
    almanacProgress: string;
    coopRosterTitle: string;
    coopChickensLabel: string;
    coopHayLabel: string;
    coopEggsLabel: string;
    tabs: {
      inventory: string;
      crafting: string;
      almanac: string;
      restoration: string;
    };
  };
  restoration: {
    stage1Title: string;
    stage1Desc: string;
    stage2Title: string;
    stage2Desc: string;
    stage3Title: string;
    stage3Desc: string;
    stage4Title: string;
    stage4Desc: string;
    doneBadge: string;
    pendingBadge: string;
    modalTitle: string;
    stageProgress: string;
    buildBtn: string;
    needPrevStageHint: string;
    activeBadge: string;
    inProgressBadge: string;
    lockedBadge: string;
    requiredMaterials: string;
    rewardLabel: string;
    stage1Reward: string;
    stage2Reward: string;
    stage3Reward: string;
    stage4Reward: string;
    shrineIntro: string;
    pillarLitBadge: string;
    pillarUnlitBadge: string;
    noMatchingItem: string;
    offerItemBtn: string;
    viewCelebrationBtn: string;
    pillars: {
      artisan: { title: string; hint: string };
      fish: { title: string; hint: string };
      hearth: { title: string; hint: string };
      harvest: { title: string; hint: string };
    };
  };
  windmill: {
    title: string;
    subtitle: string;
    ownedWheat: string;
    queuedLabel: string;
    queuedStatus: string;
    emptyHopper: string;
    readyOutputLabel: string;
    flourUnit: string;
    hayUnit: string;
    depositOne: string;
    depositFive: string;
    depositAll: string;
    collectBtn: string;
    ratioNote: string;
  };
  celebration: {
    title: string;
    subtitle: string;
    trophiesLabel: string;
    continueBtn: string;
    notes: {
      mina: string;
      bram: string;
      sora: string;
      oren: string;
    };
  };
  chest: {
    subtitle: string;
    colorTagLabel: string;
    colors: {
      cedar: string;
      terracotta: string;
      sage: string;
      azure: string;
      ochre: string;
      violet: string;
    };
  };
  fishing: {
    castPower: string;
    sweetSpot: string;
    waiting: string;
    hookAlert: string;
    reelingHint: string;
    perfectBadge: string;
    caughtTitle: string;
    perfectCatch: string;
    sellValue: string;
    dismissHint: string;
    escapedMissed: string;
    escapedTension: string;
  };
  map: {
    title: string;
    subtitle: string;
    playerHere: string;
    lockedQuarry: string;
    unlockedQuarry: string;
    weatherNow: string;
    forecastTomorrow: string;
    closeHint: string;
    villagersLegend: string;
    descriptions: {
      homestead: string;
      farmhouse: string;
      square: string;
      riverbank: string;
      quarry: string;
    };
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
    returnTitle: string;
    backupSection: string;
    exportSuccess: string;
    exportFailed: string;
    importDrawerHint: string;
    importChooseFile: string;
    importPlaceholder: string;
    importSubmit: string;
    importCancel: string;
    importSuccess: string;
    importInvalid: string;
    importEmpty: string;
    audioSection: string;
    slotsSection: string;
    languageSection: string;
    muteToggle: string;
    mutedOn: string;
    mutedOff: string;
    audioOnLabel: string;
    audioMutedLabel: string;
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
    fountainCool: string;
    shopSoon: string;
    smithySoon: string;
    bulletinSoon: string;
    easelView: string;
    shrineGlow: string;
    riverbankSign: string;
    homesteadNorthSign: string;
    homesteadEastSign: string;
    lateNightWarn: string;
    lateNightUrgent: string;
    giftEmptyHand: string;
    cannotGiftTool: string;
    alreadyGiftedToday: string;
    giftGiven: string;
    missingIngredients: string;
    inventoryFull: string;
    placeHomesteadOnly: string;
    cannotPlaceHere: string;
    machineBusy: string;
    chestNotEmpty: string;
    machineCollected: string;
    machineProcessing: string;
    furnaceNeedOre: string;
    furnaceNeedOreCoal: string;
    preserveNeedProduce: string;
    mayoNeedEgg: string;
    machineStarted: string;
    chestFull: string;
    chickenAlreadyPetted: string;
    chickenPetted: string;
    troughFull: string;
    needHay: string;
    hayAdded: string;
    nestEmpty: string;
    eggsCollected: string;
    notEnoughGold: string;
    bramUpgradeReady: string;
    needPreviousStage: string;
    stage1Complete: string;
    stage2Complete: string;
    stage3Complete: string;
    stage4Complete: string;
    windmillLocked: string;
    needWheat: string;
    windmillQueued: string;
    windmillEmpty: string;
    windmillCollected: string;
    shrinePillarAlreadyLit: string;
    invalidShrineOffering: string;
    shrinePillarLit: string;
  };
  dialogue: {
    heartsLabel: string;
    giveHeldBtn: string;
    deliverQuestBtn: string;
    giftedBadge: string;
    continueHint: string;
    closeHint: string;
    giftGained: string;
  };
  bulletin: {
    title: string;
    subtitle: string;
    empty: string;
    acceptBtn: string;
    deliverBtn: string;
    completedBadge: string;
    acceptedBadge: string;
    ownedLabel: string;
    rewardGold: string;
    rewardHearts: string;
    acceptedToast: string;
    completedToast: string;
    missingItems: string;
    closeBtn: string;
    footerHint: string;
  };
  npcs: {
    names: {
      mina: string;
      bram: string;
      sora: string;
      oren: string;
    };
    roles: {
      mina: string;
      bram: string;
      sora: string;
      oren: string;
    };
    giftReactions: {
      mina: { love: string; like: string; neutral: string };
      bram: { love: string; like: string; neutral: string };
      sora: { love: string; like: string; neutral: string };
      oren: { love: string; like: string; neutral: string };
    };
    dialogue: {
      mina: {
        spring_1: string;
        spring_2: string;
        summer_1: string;
        summer_2: string;
        autumn_1: string;
        autumn_2: string;
        winter_1: string;
        winter_2: string;
        afternoon: string;
        evening: string;
        followup_1: string;
        followup_2: string;
        rainy: string;
        snowfall: string;
        breezy: string;
        hearts_mid: string;
        hearts_high: string;
        restoration_1: string;
        restoration_2: string;
        restoration_3: string;
        restoration_4: string;
      };
      bram: {
        spring_1: string;
        spring_2: string;
        summer_1: string;
        summer_2: string;
        autumn_1: string;
        autumn_2: string;
        winter_1: string;
        winter_2: string;
        afternoon: string;
        evening: string;
        followup_1: string;
        followup_2: string;
        rainy: string;
        snowfall: string;
        breezy: string;
        hearts_mid: string;
        hearts_high: string;
        restoration_1: string;
        restoration_2: string;
        restoration_3: string;
        restoration_4: string;
      };
      sora: {
        spring_1: string;
        spring_2: string;
        summer_1: string;
        summer_2: string;
        autumn_1: string;
        autumn_2: string;
        winter_1: string;
        winter_2: string;
        afternoon: string;
        evening: string;
        followup_1: string;
        followup_2: string;
        rainy: string;
        snowfall: string;
        breezy: string;
        hearts_mid: string;
        hearts_high: string;
        restoration_1: string;
        restoration_2: string;
        restoration_3: string;
        restoration_4: string;
      };
      oren: {
        spring_1: string;
        spring_2: string;
        summer_1: string;
        summer_2: string;
        autumn_1: string;
        autumn_2: string;
        winter_1: string;
        winter_2: string;
        afternoon: string;
        evening: string;
        followup_1: string;
        followup_2: string;
        rainy: string;
        snowfall: string;
        breezy: string;
        hearts_mid: string;
        hearts_high: string;
        restoration_1: string;
        restoration_2: string;
        restoration_3: string;
        restoration_4: string;
      };
    };
  };
  festivals: {
    hudUpcoming: string;
    hudActive: string;
    hudDone: string;
    morningInviteToast: string;
    headToVenueToast: string;
    startsAtTenToast: string;
    notActiveNow: string;
    alreadyParticipated: string;
    invalidFishEntry: string;
    invalidHarvestEntry: string;
    yearDayLabel: string;
    hostBadge: string;
    gatheredTitle: string;
    alreadyDoneBanner: string;
    closeBtn: string;
    staminaFullReward: string;
    friendshipAllReward: string;
    goldReward: string;
    scoreLabel: string;
    noFishHint: string;
    noHarvestHint: string;
    submitBtn: string;
    tiers: {
      gold: string;
      silver: string;
      bronze: string;
      special: string;
    };
    wishes: {
      abundant_harvest: { title: string; desc: string; blessing: string };
      warm_friendships: { title: string; desc: string; blessing: string };
      peaceful_skies: { title: string; desc: string; blessing: string };
    };
    blossom_picnic: {
      name: string;
      subtitle: string;
      desc: string;
      hostQuote: string;
      activityTitle: string;
      activityDesc: string;
      openBtn: string;
      actionBtn: string;
      completedToast: string;
    };
    firefly_derby: {
      name: string;
      subtitle: string;
      desc: string;
      hostQuote: string;
      activityTitle: string;
      activityDesc: string;
      openBtn: string;
      completedToast: string;
    };
    harvest_tasting: {
      name: string;
      subtitle: string;
      desc: string;
      hostQuote: string;
      activityTitle: string;
      activityDesc: string;
      openBtn: string;
      completedToast: string;
    };
    lantern_night: {
      name: string;
      subtitle: string;
      desc: string;
      hostQuote: string;
      activityTitle: string;
      activityDesc: string;
      openBtn: string;
      actionBtn: string;
      completedToast: string;
    };
    dialogue: {
      blossom_picnic: { mina: string; bram: string; sora: string; oren: string };
      firefly_derby: { mina: string; bram: string; sora: string; oren: string };
      harvest_tasting: { mina: string; bram: string; sora: string; oren: string };
      lantern_night: { mina: string; bram: string; sora: string; oren: string };
    };
  };
  title: {
    crestSubtitle: string;
    continueBtn: string;
    newValleyBtn: string;
    loadSlotBtn: string;
    hideSlotsBtn: string;
    chooseNewSlotHint: string;
    newInSlotBtn: string;
    deleteSlotBtn: string;
    slotDeletedToast: string;
    yearDayMeta: string;
    noSaveTooltip: string;
  };
  letter: {
    eyebrow: string;
    title: string;
    salutation: string;
    body1: string;
    body2: string;
    signature: string;
    signatureRole: string;
    starterPackLabel: string;
    starterSeedsItem: string;
    starterToolsItem: string;
    ctaBegin: string;
    ctaClose: string;
    keyboardHint: string;
  };
  almanac: {
    overallLabel: string;
    starStampsLabel: string;
    categories: {
      crops: string;
      fish: string;
      forage_minerals: string;
      artisan_farm: string;
    };
    undiscoveredTitle: string;
    discoveryHintLabel: string;
    sourceLabel: string;
    normalPriceLabel: string;
    starPriceLabel: string;
    staminaLabel: string;
    seasonsLabel: string;
    zonesLabel: string;
    growDaysLabel: string;
    daysValue: string;
    regrowValue: string;
    allSeasons: string;
    starCollected: string;
    starMissing: string;
    weatherOnly: string;
    timeWindow: string;
    sources: {
      cropFarm: string;
      cropSickle: string;
      fishGeneric: string;
      forageSpring: string;
      forageSummer: string;
      forageAutumn: string;
      forageWinter: string;
      forageGeneric: string;
      wood: string;
      hardwood: string;
      stone: string;
      coal: string;
      copper_ore: string;
      gold_ore: string;
      copper_bar: string;
      gold_bar: string;
      fiber: string;
      egg: string;
      golden_egg: string;
      hay: string;
      artisan_flour: string;
      artisan_jam: string;
      strawberry_jam: string;
      starlight_jam: string;
      artisan_pickles: string;
      artisan_mayo: string;
      golden_mayo: string;
      honey_bun: string;
      berry_tart: string;
      artisanGeneric: string;
    };
  };
  photo: {
    badge: string;
    zoomLabel: string;
    rotateLeft: string;
    rotateRight: string;
    frameToggle: string;
    captureBtn: string;
    exitBtn: string;
    capturedToast: string;
    postcardStamp: string;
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
    mapBtn: '地图',
    journalBtn: '背包 / 制作',
    gift: '赠礼',
    photoBtn: '拍照',
    controlsShow: '展开操作提示',
    controlsHide: '收起操作提示',
  },
  prompts: {
    harvest: '采摘 {item}',
    forage: '拾取 {item}',
    shipItem: '放入出货箱',
    refillWell: '水井装水',
    refillWater: '水边装水',
    sleep: '上床休息',
    checkForecast: '查看明日天气',
    readDesk: '翻阅来信与天气预报',
    enterFarmhouse: '进入农舍',
    exitFarmhouse: '走出农舍',
    inspectTrophy: '查看溪谷纪念架',
    warmHearth: '烤烤暖炉',
    travelTo: '前往 {item}',
    talkTo: '与 {item} 交谈',
    readBulletin: '查看溪谷公告栏',
    petChicken: '抚摸小鸡',
    collectEggs: '拾取蛋窝鸡蛋',
    nestBox: '鸡舍蛋窝',
    addHay: '往草槽添置干草',
    openChest: '打开储物木箱',
    collectMachine: '收取 {item} 成品',
    machineWorking: '查看 {item} 加工中',
    useMachine: '投入原料到 {item}',
    repairBridge: '修复南侧石桥',
    commissionCoop: '委托建造鸡舍',
    restoreWindmill: '修复山顶风车',
    useWindmill: '使用山顶风车磨坊',
    offerShrine: '献礼微光灯龛',
    festivalPicnic: '分享樱花野餐篮',
    festivalDerby: '提交萤火垂钓大赛鱼获',
    festivalHarvest: '参加秋收品鉴会展台',
    festivalLantern: '放飞微光祈愿天灯',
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
    southToHomestead: '返回微光农庄',
    westToHomestead: '返回微光农庄',
    nwToSquare: '前往溪畔广场',
    northToHomestead: '返回微光农庄',
    stoneFountain: '广场喷泉',
    minaStore: '米娜的种子杂货铺',
    bramSmithy: '布拉姆铁匠铺',
    bulletinBoard: '溪谷公告栏',
    villagerCottage: '村民木屋',
    fishingPier: '木质垂钓栈桥',
    steppingStones: '过河汀步石',
    soraEasel: '索拉的写生画架',
    glimmerShrine: '微光灯龛',
    waterfall: '幽林飞瀑',
    signpost: '河畔路牌',
    signpostNorth: '北行路牌：溪畔广场',
    signpostEast: '东行路牌：微风河岸',
  },
  farmhouse: {
    bed: '木床',
    bedPrompt: '休息并结束今天',
    fireplace: '暖炉',
    trophyShelf: '溪谷纪念架',
    desk: '气象年历桌',
    sleepConfirm: '睡到明天清晨',
    sleepCancel: '再待一会儿',
    earlySleepTitle: '早早入睡',
    earlySleepBody: '天色尚早，现在就要休息并结束今天吗？',
    earlySleepConfirm: '立即入睡',
    earlySleepCancel: '继续劳作',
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
  forage: {
    wild_daffodil: '野水仙',
    spring_berry: '春野莓',
    sweet_mint: '甜薄荷',
    sun_berry: '阳光莓',
    chanterelle: '鸡油菌',
    wild_chestnut: '野山栗',
    frost_truffle: '冬霜松露',
    winter_holly: '冬青浆果',
  },
  fish: {
    brook_minnow: '溪流鲦鱼',
    silver_carp: '银鳞鲤',
    rainbow_trout: '虹鳟',
    sun_perch: '日光鲈',
    autumn_salmon: '秋溪鲑',
    moonlit_catfish: '月影鲶',
    raindrop_koi: '雨滴锦鲤',
    glimmer_sturgeon: '微光鲟',
  },
  fishDesc: {
    brook_minnow: '四季常驻清溪池畔的小巧鱼儿，游动温顺。',
    silver_carp: '春夏之际游弋于清冽浅湾，泳姿沉稳均匀。',
    rainbow_trout: '只在春秋晴日现身，鳞带粉彩，游动敏捷。',
    sun_perch: '盛夏白昼（06:00–19:00）活跃的金色鲈鱼，身手矫健。',
    autumn_salmon: '秋季回游至微风河岸与农庄池畔，会突然发力冲刺。',
    moonlit_catfish: '入夜 19:00 后方才觅食的重尾大鲶，爱往深水沉潜。',
    raindrop_koi: '唯独雨天跃出水面的优雅锦鲤，是索拉最珍爱的礼物。',
    glimmer_sturgeon: '栖息于幽林飞瀑深潭与冬日寒水中的稀世微光巨鲟。',
  },
  animalItems: {
    egg: '农庄鲜鸡蛋',
    golden_egg: '金鸡蛋',
    hay: '干草束',
  },
  artisan: {
    artisan_flour: '手工金麦面粉',
    artisan_jam: '手工水果酱',
    strawberry_jam: '草莓果酱',
    starlight_jam: '星光秘酿果酱',
    artisan_pickles: '田园脆腌菜',
    artisan_mayo: '醇香蛋黄酱',
    golden_mayo: '黄金蛋黄酱',
  },
  snacks: {
    honey_bun: '蜂蜜小面包',
    berry_tart: '溪谷浆果挞',
  },
  craftables: {
    furnace: '石制熔炉',
    sprinkler_basic: '基础洒水器',
    sprinkler_quality: '高级洒水器',
    preserve_jar: '果酱发酵桶',
    mayo_maker: '蛋黄酱机',
    lantern: '暖光木灯柱',
    fence: '雪松木篱笆',
    path_stone: '鹅卵石小径',
    path_wood: '木质栈道',
    chest: '储物木箱',
    planter: '四季花箱',
    scarecrow: '田园稻草人',
  },
  craftableDesc: {
    furnace: '用 3 份矿石与 1 煤炭熔炼铜锭或金锭（4 小时）',
    sprinkler_basic: '每天清晨自动浇灌四周十字 4 格耕地',
    sprinkler_quality: '每天清晨自动浇灌周围 3×3 共 8 格耕地',
    preserve_jar: '将作物或野果酿成果酱与腌菜（18 小时）',
    mayo_maker: '将鸡蛋制成香浓蛋黄酱（6 小时）',
    lantern: '入夜后发出暖融融的光亮照亮农庄',
    fence: '自动连接成整洁的雪松木围栏',
    path_stone: '自动拼接石板路，行走移速提升 12%',
    path_wood: '自动拼接木栈道，行走移速提升 12%',
    chest: '24 格农庄储物箱，支持六色色标分类',
    planter: '随春夏秋冬更换应季繁花的木质花箱',
    scarecrow: '令 5 格范围内的作物星级收获概率提升 15%',
  },
  shop: {
    openStoreBtn: '逛逛种子杂货铺',
    openSmithyBtn: '锻造升级工具',
    minaGreeting: '精选当季种子、点心、干草与活禽现售，也随时收货！',
    bramGreeting: '今天想淬炼铜刃还是金锋？隔日清晨即可取货。',
    buyTab: '购买商品',
    sellTab: '当场出售',
    upgradesTab: '工具升级',
    commissionsTab: '复兴工程',
    artisanRod: '匠人鱼竿',
    artisanRodDesc: '加宽 30% 钓鱼判定区，提升星级鱼获几率',
    newChick: '认养雏鸡',
    newChickDesc: '为鸡舍增添一只小鸡（当前 {count}/4 只）',
    hayDesc: '雨天与冬季置于鸡舍食槽喂养鸡群',
    alreadyOwned: '已持有',
    needCoop: '需先建成鸡舍',
    coopFull: '鸡舍已满员',
    buyBtn: '购买',
    sellOneBtn: '卖 1 个',
    sellAllBtn: '全卖',
    nothingToSell: '背包里暂时没有可出售的物品',
    purchasedToast: '购买成功！',
    chickAdoptedToast: '小鸡已开开心心入住农庄鸡舍！',
    soldToast: '已售出换取金币',
    upgradeBtn: '委托锻造',
    upgradeCommissioned: '已交付锻造！明早醒来即可升级完成',
    upgradeInProgress: '已有工具正在锻造中',
    needBars: '背包里的对应金属锭数量不足',
    maxTier: '已达最高品质',
    tierBasic: '铁制初始',
    tierCopper: '铜制',
    tierGold: '黄金',
    pendingUpgradeBanner: '正在锻造：{tool}（{tier}）· 明日清晨完工',
    commissionPhaseHint: '由村落复兴工坊推进',
    commissionBtn: '委托建造',
    perks: {
      hoe_copper: '蓄力可横向翻耕 1×3 格土地',
      hoe_gold: '蓄力可大范围翻耕 3×3 格土地',
      wateringCan_copper: '容量增至 40，蓄力可浇灌 1×3 格',
      wateringCan_gold: '容量增至 64，蓄力可浇灌 3×3 格',
      axe_copper: '2 下砍倒树木，解锁砍伐硬木树桩',
      axe_gold: '1 下利落劈开树木与硬木树桩',
      pickaxe_copper: '2 下敲碎矿石与铜矿脉',
      pickaxe_gold: '1 下轻松开采金矿脉与各类岩石',
    },
  },
  journal: {
    title: '微光日志与背包',
    subtitle: '管理物品、制作设施、翻阅图鉴与复兴进度',
    swapHint: '点击两个格子即可互换物品位置',
    inspectPrompt: '点击左侧任意物品格子查看价值与体力加成，再次点击目标格子互换位置。',
    craftBtn: '立即制作',
    almanacProgress: '溪谷收集图鉴进度',
    coopRosterTitle: '鸡舍近况',
    coopChickensLabel: '鸡群数量',
    coopHayLabel: '食槽干草',
    coopEggsLabel: '待收鸡蛋',
    tabs: {
      inventory: '背包整理',
      crafting: '手作制作',
      almanac: '溪谷图鉴',
      restoration: '溪谷复兴',
    },
  },
  restoration: {
    stage1Title: '阶段 1 · 修复南侧石桥',
    stage1Desc: '连接微光农庄与幽林采石场，开启硬木与铜金矿脉。',
    stage2Title: '阶段 2 · 重建西坡鸡舍',
    stage2Desc: '打造雪松木鸡舍与露天蛋窝，迎来第一位农庄小鸡。',
    stage3Title: '阶段 3 · 修复山顶风车',
    stage3Desc: '让风车帆叶重获微风动力，将金麦磨成面粉与干草。',
    stage4Title: '阶段 4 · 重燃微光灯龛',
    stage4Desc: '以溪谷四方丰饶结晶重启古老灯龛与天灯夜祭。',
    doneBadge: '已完成',
    pendingBadge: '待复兴',
    modalTitle: '溪谷复兴工坊',
    stageProgress: '溪谷复兴进度：{stage} / 4',
    buildBtn: '投入建材并动工',
    needPrevStageHint: '请先完成第 {stage} 阶段复兴工程',
    activeBadge: '可动工',
    inProgressBadge: '筹备中',
    lockedBadge: '未解锁',
    requiredMaterials: '所需建材与经费',
    rewardLabel: '完成后解锁',
    stage1Reward: '修通石桥并点亮四盏暖光桥灯，解锁幽林采石场。',
    stage2Reward: '建成雪松鸡舍与蛋窝，奶油色小鸡「Pip」入住农庄。',
    stage3Reward: '风车帆叶重获风力旋转，溪畔广场挂起欢庆彩旗并开放磨坊。',
    stage4Reward: '点燃水晶圣焰，触发微光溪谷天灯夜祭庆典！',
    shrineIntro: '向微光灯龛的四方石柱各自献上一份代表溪谷的佳品，即可唤醒天灯盛典。',
    pillarLitBadge: '已献礼',
    pillarUnlitBadge: '待献礼',
    noMatchingItem: '背包里暂无符合该柱要求的物品',
    offerItemBtn: '献礼',
    viewCelebrationBtn: '重温天灯夜祭',
    pillars: {
      artisan: {
        title: '匠心酿造柱',
        hint: '任意果酱或腌菜（手工果酱 / 草莓酱 / 星光果酱 / 手工腌菜）',
      },
      fish: {
        title: '溪涧渔歌柱',
        hint: '稀世鱼获（雨滴锦鲤 / 微光鲟 / 月夜鲶 / 秋溪鲑）或任意星级鱼 ★',
      },
      hearth: {
        title: '暖炉金辉柱',
        hint: '金鸡蛋或金锭',
      },
      harvest: {
        title: '金秋丰穰柱',
        hint: '任意星级 ★ 农作物',
      },
    },
  },
  windmill: {
    title: '山顶风车磨坊',
    subtitle: '将金麦倒入石磨漏斗，翌晨收获匠心面粉与干草捆',
    ownedWheat: '背包持有金麦',
    queuedLabel: '夜间研磨队列',
    queuedStatus: '正在研磨 {count} 份金麦 · 明日清晨完工',
    emptyHopper: '石磨空闲中，随时可以倒入金麦',
    readyOutputLabel: '可收取成品',
    flourUnit: '匠心面粉',
    hayUnit: '干草捆',
    depositOne: '投入 1 份金麦',
    depositFive: '投入 5 份',
    depositAll: '全部投入（{count}）',
    collectBtn: '收取面粉与干草',
    ratioNote: '每 1 份金麦过夜磨成 1 份匠心面粉 + 1 份干草捆',
  },
  celebration: {
    title: '天灯夜祭 · 微光溪谷焕然一新！',
    subtitle: '四方灯柱齐明，万千暖光天灯缓缓升起，映亮溪谷与飞瀑的夜色。',
    trophiesLabel: '农舍纪念架 4 座复兴奖杯已全数点亮',
    continueBtn: '继续惬意的溪谷田园生活',
    notes: {
      mina: '「每一寸土壤都记住了你的温柔和耐心，微光溪谷终于迎来最热闹繁茂的春天！」',
      bram: '「石桥、鸡舍到风车大齿轮全部稳如磐石！我这辈子的手艺都骄傲地刻在山谷里了。」',
      sora: '「天灯漫过瀑布暮色的那一刻，我终于画下了微光溪谷真真正正的心跳与光芒。」',
      oren: '「风车转起来、鸡舍传笑声、灯龛又重明……谢谢你让溪谷重新成为所有人温暖的家。」',
    },
  },
  chest: {
    subtitle: '点击箱格或背包格存取物品（按住 Shift 每次存取 1 个）',
    colorTagLabel: '箱盖色标',
    colors: {
      cedar: '雪松原木',
      terracotta: '赤陶暖红',
      sage: '鼠尾草绿',
      azure: '清泉蔚蓝',
      ochre: '暖金琥珀',
      violet: '暮色紫堇',
    },
  },
  fishing: {
    castPower: '蓄力抛竿',
    sweetSpot: '深水',
    waiting: '静候咬钩...',
    hookAlert: '提竿!',
    reelingHint: '按住空格 / 左键',
    perfectBadge: '★ 完美',
    caughtTitle: '收获鱼获!',
    perfectCatch: '完美上钩！',
    sellValue: '售价',
    dismissHint: '点击或按空格继续',
    escapedMissed: '鱼儿咬钩后溜走了…',
    escapedTension: '鱼儿挣脱了鱼线…',
  },
  map: {
    title: '微光溪谷全图',
    subtitle: '点击区域卡片查看介绍与位置',
    playerHere: '当前位置',
    lockedQuarry: '南石桥尚未修复（第1阶段解锁）',
    unlockedQuarry: '南石桥已修复通行',
    weatherNow: '今日天气',
    forecastTomorrow: '明日预报',
    closeHint: '关闭',
    villagersLegend: '溪谷乡邻实时去向',
    descriptions: {
      homestead: '你的山间农庄与耕地所在，北连溪畔广场，东通微风河岸，南端跨过断桥通往幽林采石场。',
      farmhouse: '温暖的木屋居所，有壁炉、气象年历桌、溪谷纪念架与安睡的木床。',
      square: '小镇中心鹅卵石广场，矗立着喷泉、米娜种子铺、布拉姆铁匠铺与公告栏。',
      riverbank: '碧绿河湾与木质钓台所在，水岸边总有应季野生采集物与写生画架。',
      quarry: '古松环抱的采石与飞瀑秘境，出产铜矿、金矿、硬木与古老的微光灯龛。',
    },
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
    returnTitle: '返回标题',
    backupSection: '存档备份 (JSON)',
    exportSuccess: '已导出 JSON 存档备份',
    exportFailed: '导出失败，请稍后重试',
    importDrawerHint: '选择本地 .json 备份文件，或直接粘贴完整存档 JSON 内容。',
    importChooseFile: '选择 JSON 文件',
    importPlaceholder: '在此粘贴 Glimmerbrook 存档 JSON 内容...',
    importSubmit: '导入并载入',
    importCancel: '取消',
    importSuccess: '已成功导入存档备份！',
    importInvalid: '存档 JSON 无效或已损坏，未覆盖现有存档',
    importEmpty: '请先选择文件或粘贴存档 JSON',
    audioSection: '声音设置',
    slotsSection: '存档管理',
    languageSection: '界面语言',
    muteToggle: '游戏音频',
    mutedOn: '已静音',
    mutedOff: '已开启',
    audioOnLabel: '游戏音频：已开启',
    audioMutedLabel: '游戏音频：已静音',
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
    fountainCool: '喷泉清冽的水花拂去了一身疲惫',
    shopSoon: '米娜的种子杂货铺将在下一阶段开门营业',
    smithySoon: '布拉姆的铁匠炉正旺，工具升级即将开放',
    bulletinSoon: '公告栏贴着几张泛黄的手写便条与复兴倡议',
    easelView: '画架上留着未完成的溪谷水彩写生',
    shrineGlow: '微光灯龛静静散发着古老而柔和的暖光',
    riverbankSign: '路牌指向：西往微光农庄，西北往溪畔广场',
    homesteadNorthSign: '路牌指向：北往溪畔广场（种子铺、铁匠铺与公告栏）',
    homesteadEastSign: '路牌指向：东往微风河岸（木质钓台与过河汀步石）',
    lateNightWarn: '夜色已深（22:00），别忘了早点回农舍歇息',
    lateNightUrgent: '已经 23:30 了，24:00 未归床将会原地昏睡！',
    giftEmptyHand: '手里空空的，先选中想送给村民的物品',
    cannotGiftTool: '不能把工具当作礼物送人',
    alreadyGiftedToday: '今天已经送过礼物给这位朋友了',
    giftGiven: '送出了 {item}（+{points} 好感）',
    missingIngredients: '背包里的制作材料还不够',
    inventoryFull: '背包已经装满啦',
    placeHomesteadOnly: '制作设施只能放置在微光农庄里',
    cannotPlaceHere: '这里无法放置物品',
    machineBusy: '设施正在加工中，请先等待完成',
    chestNotEmpty: '请先清空箱子里的物品再收回',
    machineCollected: '已收取加工成品',
    machineProcessing: '正在加工中，稍候再来收取',
    furnaceNeedOre: '请先手持铜矿石或金矿石再装入熔炉',
    furnaceNeedOreCoal: '需要至少 3 份矿石与 1 份煤炭才能熔炼',
    preserveNeedProduce: '请手持农作物或采集果蔬装入发酵桶',
    mayoNeedEgg: '请手持鲜鸡蛋或金鸡蛋装入蛋黄酱机',
    machineStarted: '已装入原料，开始加工啦！',
    chestFull: '这个木箱已经装满 24 格了',
    chickenAlreadyPetted: '今天已经轻抚过这只小鸡了',
    chickenPetted: '小鸡开心地扑腾翅膀！（好感度提升）',
    troughFull: '鸡舍干草槽已经满满的了',
    needHay: '需要干草才能填充鸡舍食槽',
    hayAdded: '往鸡舍草槽添了一束干草',
    nestEmpty: '鸡舍蛋窝里暂时空空的',
    eggsCollected: '收好了蛋窝里温热的鸡蛋！',
    notEnoughGold: '金币还不够呀',
    bramUpgradeReady: '布拉姆来信：{tier}{tool} 已锻造完成并送回手中！',
    needPreviousStage: '请先完成前一阶段的溪谷复兴工程',
    stage1Complete: '南侧石桥修葺一新！幽林采石场正式开放通行',
    stage2Complete: '农庄鸡舍落成！奶油色小鸡「Pip」已开开心心入住',
    stage3Complete: '山顶风车重获风力旋转！溪畔广场挂起了欢庆彩旗',
    stage4Complete: '微光灯龛圣焰重燃！盛大的天灯夜祭拉开帷幕',
    windmillLocked: '需先在第 3 阶段修复山顶风车',
    needWheat: '背包里还没有金麦可以投入磨坊',
    windmillQueued: '已将金麦投入石磨，明日清晨即可来收取面粉与干草',
    windmillEmpty: '磨坊出料口目前还没有待收取的成品',
    windmillCollected: '收好了新鲜磨制的匠心面粉与干草捆！',
    shrinePillarAlreadyLit: '这座灯柱的圣焰已经点亮过啦',
    invalidShrineOffering: '这件物品暂不符合该灯柱的献礼要求',
    shrinePillarLit: '古老灯柱缓缓亮起暖光！',
  },
  dialogue: {
    heartsLabel: '好感度',
    giveHeldBtn: '赠予手持物品',
    deliverQuestBtn: '交付委托',
    giftedBadge: '今日已赠礼',
    continueHint: '点击或按空格继续',
    closeHint: '关闭',
    giftGained: '+{points} 好感',
  },
  bulletin: {
    title: '溪谷社区公告栏',
    subtitle: '每日委托 · 帮助乡邻收获酬金与情谊',
    empty: '今日委托已全部完成，明天清晨会贴出新便条。',
    acceptBtn: '接下委托',
    deliverBtn: '交付物品',
    completedBadge: '已完成',
    acceptedBadge: '进行中',
    ownedLabel: '背包持有',
    rewardGold: '报酬',
    rewardHearts: '好感',
    acceptedToast: '已接下社区委托！',
    completedToast: '委托交付成功！收获报酬与友谊',
    missingItems: '背包里的委托物品数量还不够',
    closeBtn: '关闭',
    footerHint: '按 M 打开溪谷全图可查看村民实时位置 · 靠近按 G 赠礼',
  },
  npcs: {
    names: {
      mina: '米娜',
      bram: '布拉姆',
      sora: '索拉',
      oren: '奥伦爷爷',
    },
    roles: {
      mina: '植物学家 · 种子杂货铺店主',
      bram: '铁匠 · 石艺匠师',
      sora: '旅居画家 · 垂钓高手',
      oren: '退休风车匠 · 溪谷史学家',
    },
    giftReactions: {
      mina: {
        love: '天哪，这正是我梦寐以求的宝贝！你看这成色，溪谷的土壤一定非常喜欢你！',
        like: '谢谢你！这份礼物真贴心，我会好好珍藏的。',
        neutral: '啊，谢谢你的心意！工作间隙正好用得上。',
      },
      bram: {
        love: '哈哈！真有你的！这玩意儿扎实又地道，比炉火还让人舒坦！',
        like: '嗯，不错的礼物。谢了，农夫。',
        neutral: '谢谢。放这儿吧，我还得盯着炉火。',
      },
      sora: {
        love: '……哇，你竟然找到这个了？连调色盘都比不上它今天带给我的好心情。',
        like: '眼光不错嘛，颜色和气味都很舒服，谢啦。',
        neutral: '哦，谢谢。算是一份挺实在的小礼物。',
      },
      oren: {
        love: '哦呀！真是难得的珍品，闻起来就像溪谷最热闹的那些年光！太感谢你了，孩子。',
        like: '真是个懂事的好孩子，这份心意让老头子心里暖融融的。',
        neutral: '谢谢你特意惦记着我，坐下来喝口茶歇歇脚吧。',
      },
    },
    dialogue: {
      mina: {
        spring_1: '早安！春风把樱花香吹满整座广场了，今天也要在土里种下新希望吗？',
        spring_2: '我整理出一批耐寒又甘甜的老品种白萝卜种子，第一季一定要试试看哦！',
        summer_1: '盛夏的阳光最适合让蓝莓和甜瓜攒足甜味，记得傍晚看看叶子有没有渴着。',
        summer_2: '夏夜风里飘着萤火虫的微光时，连广场花坛都像在跟着呼吸一样。',
        autumn_1: '金麦和甜玉米都能从夏天一路长到秋天呢，金南瓜更是整年最骄傲的收成！',
        autumn_2: '落叶飘进苗圃的时候，我最喜欢把它们堆成软绵绵的腐殖肥。',
        winter_1: '别看外面银装素裹，霜雪萝卜和雪铃草可最偏爱冬日的清冽水气啦。',
        winter_2: '雪铃草泡在温水里会散出淡淡清香，是我冬天最喜欢的花草标本。',
        afternoon: '午后的阳光暖洋洋地照在种子货架上，正好适合盘点新到的果蔬苗株。',
        evening: '傍晚的广场亮起路灯后格外温柔，收工了就先去喝口热茶歇歇吧。',
        followup_1: '对了，如果有需要当季种子或者想卖掉手头的收成，随时和我搭话就好！',
        followup_2: '广场花箱里的花草也在跟着季节变化呢，路过时不妨多看两眼。',
        rainy: '下雨天我最喜欢在屋檐下翻看植物手绘笔记，听雨滴敲在木棚上沙沙作响。',
        snowfall: '轻雪落下时最安静了，农庄外面的耐寒作物也能安稳吸收融雪的水分。',
        breezy: '微风里总夹着山林的青草香！花瓣落进发梢时，感觉整个溪谷都在微笑。',
        hearts_mid: '每次看你拎着满篮新鲜收成经过广场，我的铺子都仿佛跟着亮堂起来了呢。',
        hearts_high: '说真的，自从你来到微光农庄，溪谷的生态笔记每天都能写满整整两页！',
        restoration_1: '听布拉姆说南侧石桥修好了！幽林那边听说长着很稀有的古老草木呢。',
        restoration_2: '农庄那群小鸡在草地上咯咯踱步的样子，连来买种子的路人都夸可爱！',
        restoration_3: '山顶风车的帆叶重新转起来那天，我在花坛边站着看了整整一下午。',
        restoration_4: '微光灯龛再次点亮后，连夜里的空气都带着温暖的光晕，谢谢你守护这里。',
      },
      bram: {
        spring_1: '嗯，铁砧烧得正好。新搬来的农夫，农具钝了尽管拿来敲打敲打。',
        spring_2: '春泥松软，挥锄头别光用蛮力，顺着土脉落下去省力得多。',
        summer_1: '夏天站在炉边是热了点，但只有够旺的火候才能炼出好铜锭。',
        summer_2: '要是碰上硬木桩砍不动，铜斧头一落下你就知道区别有多大了。',
        autumn_1: '秋风一起我就惦记着金南瓜和炭火炖菜，力气活干完来一口最实在。',
        autumn_2: '我年轻时亲手砌过南边的石桥，那块块花岗岩至今还记得我的锤声。',
        winter_1: '冬天虽然冷，我们铁匠铺倒是最暖和的地方。进来烤烤火再走吧。',
        winter_2: '冬矿石受热脆，下镐的时候稳一点，铜矿金矿都能敲得漂漂亮亮。',
        afternoon: '午后炉火正旺，农具要是使钝了，尽管拿来让我帮你打磨开锋。',
        evening: '忙到傍晚该收锤歇脚了，别让自己在田里太晚，小心着凉。',
        followup_1: '矿石和煤炭在石制熔炉里就能炼成金属锭，攒够了记得来找我升级农具。',
        followup_2: '干重活讲究顺着纹理落力，节奏稳了比蛮干强得多。',
        rainy: '下雨好，正好在炉边歇口气，听雨水把屋顶的铁灰洗得干干净净。',
        snowfall: '外面飘雪了，铁水冷却得快。手里那把镐子可别忘在雪地里生锈。',
        breezy: '这风吹过广场，连风箱都不用拉得那么费劲，舒坦。',
        hearts_mid: '别总闷头干活，傍晚有空我教你挑一块最趁手的矿石成色。',
        hearts_high: '有你在微光溪谷，我那口老铁炉总算又每天叮叮当当地响起来了。真好。',
        restoration_1: '南石桥接通了！采石场的铜脉金脉正等着有人去唤醒呢。',
        restoration_2: '西边草坡的新鸡舍木梁严丝合缝，我亲手核过的榫卯，耐住几十年风雨没问题！',
        restoration_3: '风车转轴咬合得比我想的还顺畅，奥伦老头笑得胡子都要翘上天了。',
        restoration_4: '灯龛重明那晚，整座溪谷像刚淬火出炉的好铁，发着沉稳又温柔的光。',
      },
      sora: {
        spring_1: '早……九点半前的阳光太刺眼了，等薄雾散开再调颜料才抓得准春天的绿。',
        spring_2: '如果你田里开出好看的郁金香，记得让我顺手画几笔草图。',
        summer_1: '盛夏河岸的日光鲈可狡猾了，不过我最喜欢它跃出水面的那抹金色反光。',
        summer_2: '蓝莓的青紫色拿来调暮色阴影一绝，酸甜味还能让人写生时不犯困。',
        autumn_1: '秋天的红枫与金草把河面染成暖琥珀色，随便支起画架就是一幅油画。',
        autumn_2: '傍晚河水凉下来后，秋溪鲑游得特别有劲，抛竿要沉住气才行。',
        winter_1: '冬天的雪面其实一点也不白——里面藏着浅蓝、紫灰和一点点暖奶黄呢。',
        winter_2: '冬日河畔安静得能听见雪落水面的声音，正是钓微光鲟的好时候。',
        afternoon: '午后的水面反光柔和下来了，正好能看清河湾倒影里的树影和云色。',
        evening: '入夜后整条溪谷都在慢慢沉入靛蓝色，灯火一亮起来就成了最美的底色。',
        followup_1: '河岸的过河汀步石修稳了，有空可以走去东岸草坡散散步、采点野果。',
        followup_2: '我最近一直在练习调出微光溪谷黄昏那一抹金橙色，还差一点点火候呢。',
        rainy: '雨天画纸容易洇开，所以我躲到米娜店铺的雨棚下看街景——倒也别有韵味。傍晚再去钓雨滴锦鲤！',
        snowfall: '下雪时整个溪谷像铺了层软绒布，站在屋檐下看雪花打转就很治愈。',
        breezy: '微风正好把水彩纸吹干，只是贝雷帽差点被河风掀进水里两次。',
        hearts_mid: '昨天那幅河岸写生，我偷偷把你的稻草帽也画进远景田埂里了。',
        hearts_high: '跑过那么多地方，还是微光溪谷的暮色最让人舍不得收起画笔啊。',
        restoration_1: '桥修好了，瀑布潭水声听起来更近了——幽林飞瀑那边的雾气简直绝美！',
        restoration_2: '你家草坡多了一群圆滚滚的小鸡，画进素描本里活像几团会走路的暖毛球。',
        restoration_3: '风车一转起来，整幅农庄天际线都活了，我昨天一口气换了三张画纸！',
        restoration_4: '灯笼飘向夜空的那一刻，我想我终于找到了梦里画不出来的那抹微光。',
      },
      oren: {
        spring_1: '早啊孩子！春天刚醒，溪畔喷泉的水声听着也格外清亮哩。',
        spring_2: '白萝卜虽然长得快，可别忘了先用锄头把杂草石块拾掇妥当。',
        summer_1: '夏天日头足，农庄的池塘和河岸都能钓到不少好鱼，累了就吃个水果歇歇。',
        summer_2: '年轻时我最爱看金麦浪在夏末翻滚，磨成面粉满屋子都是麦香。',
        autumn_1: '秋天是丰收的季节呀！若能种出颗饱满的金南瓜，布拉姆准保乐开花。',
        autumn_2: '傍晚点起广场路灯时，看着家家户户窗前亮起暖黄火光，心里就踏实。',
        winter_1: '冬日风寒，记得常回农舍壁炉旁烤烤手，别忘了看看桌上的气象预报。',
        winter_2: '冬夜虽静，可微光溪谷的故事正一页一页被你续写着呢。',
        afternoon: '午后晒晒太阳最舒服了，干完手头农活不妨来广场喷泉边吹吹风。',
        evening: '天色晚了可别熬过午夜，二十四点前记得回农舍木床好好睡上一觉。',
        followup_1: '公告栏每天都会贴出乡邻的委托，有空去瞧瞧还能多赚些酬金和交情。',
        followup_2: '慢慢来，微光溪谷的一草一木都在记住你用心照料的日子。',
        rainy: '细雨润田，今天不用拎着沉甸甸的洒水壶奔波，正好在廊下喝杯热茶。',
        snowfall: '瑞雪兆丰年呀，今天我在屋檐下翻翻旧日志，你也要注意保暖。',
        breezy: '听这林间风声，风车的旧木轮好像也跟着轻轻叹了口气呢。',
        hearts_mid: '看你把荒废的田地打理得井井有条，老头子我打心眼儿里高兴。',
        hearts_high: '微光溪谷能迎来你这样踏实温柔的新主人，真是这座山谷最大的福气。',
        restoration_1: '南石桥重通那天，我拄着拐杖在桥头站了好久，瀑布的雾气还跟当年一样清甜。',
        restoration_2: '听见西坡传来的鸡鸣声，农庄总算又有了生机勃勃的烟火气啦！',
        restoration_3: '山顶风车重新迎风转起来啦！快试试把金麦放进去磨一袋麦香扑鼻的好面粉！',
        restoration_4: '微光灯龛重燃、天灯升空那一刻，我和整座溪谷一样，仿佛又回到了最明亮的岁月。',
      },
    },
  },
  festivals: {
    hudUpcoming: '{festival} 今日 10:00 至 18:00 ({venue})',
    hudActive: '{festival} 进行中 ({venue})',
    hudDone: '{festival} 已同庆',
    morningInviteToast: '今天是「{festival}」！请在 10:00 至 18:00 前往{venue}与乡邻欢聚。',
    headToVenueToast: '「{festival}」正在{venue}举行（10:00 至 18:00），快去现场参加吧！',
    startsAtTenToast: '「{festival}」将于 10:00 在{venue}开场，敬请期待。',
    notActiveNow: '当前不在庆典举办时段（每月 14 日 10:00 至 18:00）',
    alreadyParticipated: '今年已经参与过这场季节庆典啦',
    invalidFishEntry: '请从背包中选择一条鱼获提交评比',
    invalidHarvestEntry: '请从背包中选择一件农作物或加工品参赛',
    yearDayLabel: '第 {year} 年 {season} 14 日 10:00-18:00',
    hostBadge: '主持',
    gatheredTitle: '齐聚庆典的溪谷乡邻',
    alreadyDoneBanner: '你今年已经共赴这场佳节，祝你在溪谷拥有愉快的每一天！',
    closeBtn: '关闭',
    staminaFullReward: '体力完全恢复 (100%)',
    friendshipAllReward: '全员好感 +{points}',
    goldReward: '+{gold} 金币',
    scoreLabel: '评分 {score}',
    noFishHint: '背包里还没有鱼获，去旁边装饰一新的栈桥抛竿试试手气吧！',
    noHarvestHint: '背包里还没有农作物或加工品，带上一份田园佳品再来展台品鉴吧。',
    submitBtn: '提交参赛',
    tiers: {
      gold: '金奖桂冠',
      silver: '银奖佳作',
      bronze: '暖心参与奖',
      special: '佳节欢聚礼',
    },
    wishes: {
      abundant_harvest: {
        title: '五谷丰登之愿',
        desc: '祈愿来年雨水匀调，每一季田垄都收获满满金黄与星级果蔬。',
        blessing: '天灯载着丰收之愿升入冬夜晴空，微风里仿佛已经飘起麦香。',
      },
      warm_friendships: {
        title: '温情常伴之愿',
        desc: '祈愿溪畔广场永远充满笑声，乡邻与小动物都平安喜乐。',
        blessing: '暖橙色的灯影映在每位乡邻脸上，这份羁绊比炉火还要长久。',
      },
      peaceful_skies: {
        title: '澄明安宁之愿',
        desc: '祈愿四季流转温润平和，河水清澈、林风轻柔守护整座山谷。',
        blessing: '星点般的祈愿灯顺着夜风缓缓攀高，与漫天冬雪温柔相拥。',
      },
    },
    blossom_picnic: {
      name: '樱花野餐会',
      subtitle: '溪畔广场春日下午茶',
      desc: '喷泉旁铺开粉白格纹野餐垫，花枝穿过木拱门，乡邻们带着刚出炉的面包与果茶聚在春风里。',
      hostQuote: '「春天就是要把美味摆在阳光底下一起分享！来尝尝刚烤好的蜂蜜小面包吧。」',
      activityTitle: '分享樱花野餐篮',
      activityDesc: '与米娜、布拉姆、索拉和奥伦爷爷一同享用野餐茶点，立刻恢复 100% 体力，获得 2 份蜂蜜小面包、150 金币与全员 +40 好感。',
      openBtn: '共赴樱花野餐',
      actionBtn: '分享樱花野餐篮',
      completedToast: '樱花野餐会真惬意！体力恢复满格并收下了暖心茶点！',
    },
    firefly_derby: {
      name: '萤火垂钓大赛',
      subtitle: '微风河岸栈桥垂钓盛会',
      desc: '木质钓桥挂满暖琥珀河灯，红金大赛旗帜迎风招展，早期出没的萤火虫伴着河风在暮色水面上闪烁。',
      hostQuote: '「鱼获不问大小先看成色！哪怕现场在栈桥新钓上来一条，我也立刻给你称重打分。」',
      activityTitle: '索拉的河畔称重台',
      activityDesc: '提交背包中的任意鱼获（180 分及以上获金奖 500 金币，90 分及以上获银奖 250 金币，参与即可获 100 金币与全员好感）。',
      openBtn: '提交垂钓成绩',
      completedToast: '萤火垂钓大赛成绩揭晓，全场响起了热烈欢呼！',
    },
    harvest_tasting: {
      name: '秋收品鉴会',
      subtitle: '溪畔广场金秋丰收展',
      desc: '赭金与枫红摊位堆满金南瓜与麦捆，秋日花环垂挂广场四周，乡邻们正等着品尝各家最得意的耕作硕果。',
      hostQuote: '「从整颗金南瓜到发酵桶酿出的果酱，只要用心耕耘过，每一口都值得举杯称赞。」',
      activityTitle: '丰收展台品鉴打分',
      activityDesc: '放上一份农作物或手工加工品参与评鉴（240 分及以上金绶带 600 金币，110 分及以上银绶带 300 金币，其余获温馨鼓励奖 120 金币）。',
      openBtn: '摆上丰收展品',
      completedToast: '秋收品鉴会圆满落幕，收获了乡邻们真诚的赞赏！',
    },
    lantern_night: {
      name: '微光天灯夜',
      subtitle: '冬日溪畔广场祈愿盛典',
      desc: '四座石砌火盆燃起融融暖焰，覆雪木摊点亮红灯笼，一盏盏纸天灯正待从飘雪的暮色广场缓缓升空。',
      hostQuote: '「立下你的新年心愿吧，让这盏手糊微光天灯带着全谷人的祝福飞向繁星。」',
      activityTitle: '择愿放飞祈愿天灯',
      activityDesc: '从三份心愿中择一写入灯面并与乡邻共同放飞，触发满城升空天灯盛景，获赠全员 +60 好感、1 瓶星光秘酿果酱与 300 金币！',
      openBtn: '放飞祈愿天灯',
      actionBtn: '点燃并放飞祈愿天灯',
      completedToast: '祈愿天灯带着整座山谷的温暖升入冬夜雪空！',
    },
    dialogue: {
      blossom_picnic: {
        mina: '花瓣落在野餐布上的样子像画一样！快去中间的野餐桌一起喝杯春茶吧。',
        bram: '平时净闻煤烟和铁锈味，今天能在樱花树下啃两口甜面包，心里倒也松快。',
        sora: '格纹布配落花，光是坐在这里调色盘就已经沾满春天的颜色了。',
        oren: '看大伙儿笑得这么开心，连广场喷泉的水花都听着比往常更有劲儿哩！',
      },
      firefly_derby: {
        mina: '琥珀河灯一亮，河面上那些小萤火虫好像也凑过来凑热闹呢。',
        bram: '听说有人在深潭里见过大鱼影子，待会儿你抛竿时可千万把杆握稳咯！',
        sora: '河岸钓桥已经准备好秤砣和旗帜了！拿一条你最得意的鱼获到裁判桌来称称看？',
        oren: '傍晚的河风多清爽，无论钓起大鱼还是小鱼，大伙儿围在栈桥边才最热闹！',
      },
      harvest_tasting: {
        mina: '这摊位上的南瓜和麦捆把整座广场照得金灿灿的，真想把每家收成都记进笔记！',
        bram: '看这堆得像小山一样的金南瓜！若你带着星级果实或果酱来参展，准保摘下金绶带！',
        sora: '秋天的红枫、麦浪和熟果果酱摆在一起，简直是全年最饱和的暖色调盛宴。',
        oren: '孩子，快把你最得意的一件作物或手工佳品摆上展示桌，让老伙计们一起品鉴品鉴！',
      },
      lantern_night: {
        mina: '火盆把飘雪烤得暖洋洋的，看着天灯一盏盏飞起来，心底也跟着亮起来了。',
        bram: '我把四座大火盆的铁架打磨得亮锃锃的，风雪再大也吹不灭这股暖意！',
        sora: '漫天雪花加上暖橙色天灯的倒影……今天就算用光整盒金色颜料也值得啊！',
        oren: '冬日第 14 夜总是微光溪谷最珍贵的时刻。到祈愿桌选一句心愿，放飞你的天灯吧。',
      },
    },
  },
  title: {
    crestSubtitle: '45° 立体像素田园物语',
    continueBtn: '继续旅程',
    newValleyBtn: '开启新溪谷',
    loadSlotBtn: '读取存档',
    hideSlotsBtn: '收起存档栏',
    chooseNewSlotHint: '3 个存档槽位均已使用，请选择一个槽位开启新溪谷：',
    newInSlotBtn: '在此新建',
    deleteSlotBtn: '清空',
    slotDeletedToast: '已清空该存档槽位',
    yearDayMeta: '第 {year} 年 {season} 第 {day} 天',
    noSaveTooltip: '暂无可用存档',
  },
  letter: {
    eyebrow: '微光溪谷 · 抵达来信',
    title: '致微光农庄的新主人',
    salutation: '亲爱的农庄新朋友：',
    body1:
      '欢迎来到微光溪谷！推开农舍木门，春风正拂过沉睡已久的田垄与池塘。听说你要接手这座老农庄，镇上大伙儿都由衷高兴。',
    body2:
      '我替你在行囊里准备了 10 粒精选白萝卜种子与全套基础农具（锄头、洒水壶、斧头、十字镐、镰刀与钓竿）。不必着急，先在院前开垦一小片暖阳田地，种下第一批白萝卜，再去溪畔广场认认门吧。',
    signature: '奥伦爷爷 敬上',
    signatureRole: '退休风车匠 · 溪谷史学家',
    starterPackLabel: '行囊初始赠礼',
    starterSeedsItem: '白萝卜种子 ×10',
    starterToolsItem: '全套基础农具 ×6',
    ctaBegin: '踏入微光溪谷',
    ctaClose: '收好来信',
    keyboardHint: '按 Space / Enter / Esc 继续',
  },
  almanac: {
    overallLabel: '溪谷收集图鉴',
    starStampsLabel: '星级印记',
    categories: {
      crops: '作物',
      fish: '鱼类',
      forage_minerals: '采集与矿物',
      artisan_farm: '匠作与农产',
    },
    undiscoveredTitle: '尚未发现',
    discoveryHintLabel: '寻觅线索',
    sourceLabel: '来源说明',
    normalPriceLabel: '普通售价',
    starPriceLabel: '星级 ★ 售价',
    staminaLabel: '食用体力',
    seasonsLabel: '出没季节',
    zonesLabel: '分布区域',
    growDaysLabel: '生长周期',
    daysValue: '{days} 天',
    regrowValue: '成熟 {days} 天，再生 {regrow} 天',
    allSeasons: '四季皆宜',
    starCollected: '已获星级 ★',
    starMissing: '尚未收获星级',
    weatherOnly: '限定天气：{weather}',
    timeWindow: '活跃时段：{window}',
    sources: {
      cropFarm: '在米娜杂货铺购入当季种子，耕地播种并每日浇水收获。',
      cropSickle: '夏秋两季种植金麦，成熟后使用镰刀收割，也可送往风车研磨。',
      fishGeneric: '前往农庄池塘、微风河岸或幽林采石场水域抛竿垂钓。',
      forageSpring: '春季漫步农庄边缘、微风河岸或幽林小径时可拾取。',
      forageSummer: '夏季漫步农庄林缘、微风河岸或幽林小径时可拾取。',
      forageAutumn: '秋季漫步微光农庄、微风河岸或幽林小径时可拾取。',
      forageWinter: '冬季漫步覆雪的农庄边缘、河岸或幽林小径时可拾取。',
      forageGeneric: '在溪谷野外探索时可随机拾取。',
      wood: '使用斧头清理枝桠或砍伐树木获得。',
      hardwood: '使用铜斧头或金斧头在幽林采石场砍伐硬木树桩获得。',
      stone: '使用十字镐开采田间碎石与采石场岩块获得。',
      coal: '使用十字镐开采黑色煤炭岩块获得。',
      copper_ore: '修复南石桥后在幽林采石场开采铜矿脉获得。',
      gold_ore: '修复南石桥后在幽林采石场深处开采金矿脉获得。',
      copper_bar: '在石制熔炉中投入 3 份铜矿石与 1 份煤炭熔炼而成。',
      gold_bar: '在石制熔炉中投入 3 份金矿石与 1 份煤炭熔炼而成。',
      fiber: '使用镰刀割除杂草丛获得。',
      egg: '建成鸡舍并照料小鸡后，每日清晨在鸡舍蛋窝拾取。',
      golden_egg: '与鸡舍小鸡达到 4 颗心以上好感时，清晨在蛋窝产出。',
      hay: '在米娜杂货铺购得，或由山顶风车研磨金麦附带产出。',
      artisan_flour: '修复山顶风车后投入金麦，翌晨磨制成手工金麦面粉。',
      artisan_jam: '将任意水果或浆果投入果酱发酵桶酿制而成。',
      strawberry_jam: '将春季草莓投入果酱发酵桶精酿而成。',
      starlight_jam: '将冬季星光根投入果酱发酵桶，或在微光天灯夜获赠。',
      artisan_pickles: '将蔬菜类农作物投入果酱发酵桶腌制而成。',
      artisan_mayo: '将农庄鲜鸡蛋投入蛋黄酱机搅打而成。',
      golden_mayo: '将金鸡蛋投入蛋黄酱机精制而成。',
      honey_bun: '在米娜杂货铺购得，或在春季樱花野餐会获赠。',
      berry_tart: '在米娜杂货铺购得的暖心浆果点心。',
      artisanGeneric: '通过农庄加工设施、鸡舍或杂货铺获得。',
    },
  },
  photo: {
    badge: '摄影模式',
    zoomLabel: '焦距',
    rotateLeft: '左转 Q',
    rotateRight: '右转 E',
    frameToggle: '明信片画框',
    captureBtn: '保存 PNG',
    exitBtn: '退出',
    capturedToast: '已保存溪谷明信片 PNG！',
    postcardStamp: '微光溪谷 · {season} 第 {day} 天',
  },
};
