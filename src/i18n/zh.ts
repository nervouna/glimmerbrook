import { wardrobeZh } from './wardrobe';
import { projectsZh } from './projects';
import { fieldZh } from './field';
import { scoreZh } from './gardenScore';
import { guestsZh } from './guests';
import type { GardenDesign, GardenTint } from '../content/garden';

export interface Dictionary {
  wardrobe: typeof wardrobeZh;
  projects: typeof projectsZh;
  field: typeof fieldZh;
  score: typeof scoreZh;
  guests: typeof guestsZh;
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
    cavern: string;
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
    cycleHotbarRow: string;
    cycleHotbarRowHint: string;
    staminaLow: string;
    staminaCritical: string;
    staminaEatHint: string;
    staminaRestHint: string;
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
    cookKitchen: string;
    travelTo: string;
    talkTo: string;
    readBulletin: string;
    petChicken: string;
    collectEggs: string;
    nestBox: string;
    addHay: string;
    petSheep: string;
    petGoat: string;
    collectBarnGoods: string;
    barnCrate: string;
    fillBarnTrough: string;
    barnPadCommission: string;
    openChest: string;
    openAutoCollector: string;
    inspectBrazier: string;
    collectMachine: string;
    machineWorking: string;
    useMachine: string;
    repairBridge: string;
    commissionCoop: string;
    restoreWindmill: string;
    useWindmill: string;
    offerShrine: string;
    enterCavern: string;
    exitCavern: string;
    descendCavern: string;
    useElevator: string;
    festivalPicnic: string;
    festivalDerby: string;
    festivalHarvest: string;
    festivalLantern: string;
    sitRestBench: string;
    unearthDigSpot: string;
    gatherDriftwood: string;
    inspectCurioDisplay: string;
  };
  landmarks: {
    farmhouse: string;
    farmhouseDoor: string;
    farmhouseExit: string;
    shippingBin: string;
    workbench: string;
    stoneWell: string;
    coopPad: string;
    barnPad: string;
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
    glimmerCavern: string;
    waterfall: string;
    signpost: string;
    signpostNorth: string;
    signpostEast: string;
    restBench: string;
    curioDisplay: string;
  };
  farmhouse: {
    bed: string;
    bedPrompt: string;
    fireplace: string;
    kitchen: string;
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
    bug_net: string;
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
    geode: string;
    glimmer_crystal: string;
    glimmer_bar: string;
    quartz_crystal: string;
    amber_relic: string;
    moonstone_gem: string;
    glimmer_shard: string;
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
    mooncap_mushroom: string;
    star_dew_herb: string;
  };
  curios: {
    old_brass_coin: string;
    painted_glaze_shard: string;
    sea_tumbled_glass: string;
    pine_resin_amber: string;
    fossilized_fern: string;
    sun_bleached_shell: string;
    millstone_fragment: string;
    starlight_prism: string;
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
  critters: {
    blossom_swallowtail: string;
    river_damselfly: string;
    meadow_ladybug: string;
    sunburst_cicada: string;
    amber_beetle: string;
    raindrop_snail: string;
    dusk_firefly: string;
    moonlit_moth: string;
  };
  critterDesc: {
    blossom_swallowtail: string;
    river_damselfly: string;
    meadow_ladybug: string;
    sunburst_cicada: string;
    amber_beetle: string;
    raindrop_snail: string;
    dusk_firefly: string;
    moonlit_moth: string;
  };
  animalItems: {
    egg: string;
    golden_egg: string;
    hay: string;
    wool: string;
    goat_milk: string;
  };
  artisan: {
    artisan_flour: string;
    artisan_jam: string;
    strawberry_jam: string;
    starlight_jam: string;
    artisan_pickles: string;
    artisan_mayo: string;
    golden_mayo: string;
    artisan_cheese: string;
    woven_cloth: string;
  };
  snacks: {
    honey_bun: string;
    berry_tart: string;
  };
  dishes: {
    turnip_broth: string;
    crispy_potato_cake: string;
    herb_omelette: string;
    corn_chowder: string;
    roasted_brook_fish: string;
    wild_berry_tea: string;
    forager_flower_salad: string;
    sunlit_berry_tart: string;
    hearth_pumpkin_stew: string;
    river_trout_medley: string;
    windmill_honey_loaf: string;
    blossom_nectar_tea: string;
    golden_forge_feast: string;
    twilight_koi_sashimi: string;
    starlight_solstice_cake: string;
  };
  kitchen: {
    title: string;
    subtitle: string;
    summaryStats: string;
    closeBtn: string;
    cookBtn: string;
    lockedBtn: string;
    starterBadge: string;
    cookedBadge: string;
    staminaGain: string;
    unlockHint: string;
    cookedToast: string;
    durationHoursShort: string;
    durationHoursMinsShort: string;
    durationMinsShort: string;
    buffs: {
      speed: string;
      luck: string;
      fishing: string;
      stamina_saver: string;
      blessing: string;
    };
    buffDesc: {
      speed: string;
      luck: string;
      fishing: string;
      stamina_saver: string;
      blessing: string;
    };
  };
  craftables: {
    furnace: string;
    sprinkler_basic: string;
    sprinkler_quality: string;
    sprinkler_glimmer: string;
    preserve_jar: string;
    mayo_maker: string;
    cheese_press: string;
    loom: string;
    auto_collector: string;
    winter_brazier: string;
    rich_compost: string;
    lantern: string;
    firefly_jar: string;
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
    sprinkler_glimmer: string;
    preserve_jar: string;
    mayo_maker: string;
    cheese_press: string;
    loom: string;
    auto_collector: string;
    winter_brazier: string;
    rich_compost: string;
    lantern: string;
    firefly_jar: string;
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
    newSheep: string;
    newSheepDesc: string;
    newGoat: string;
    newGoatDesc: string;
    hayDesc: string;
    alreadyOwned: string;
    needCoop: string;
    coopFull: string;
    needBarn: string;
    barnFull: string;
    buyBtn: string;
    sellOneBtn: string;
    sellAllBtn: string;
    nothingToSell: string;
    purchasedToast: string;
    chickAdoptedToast: string;
    sheepAdoptedToast: string;
    goatAdoptedToast: string;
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
    barnCommissionTitle: string;
    barnCommissionDesc: string;
    crackGeodeTitle: string;
    crackGeodeDesc: string;
    crackGeodeBtn: string;
    crackGeodeFee: string;
    ownedGeodes: string;
    geodeResultLabel: string;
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
    sortByTypeBtn: string;
    inventorySorted: string;
    inventoryAlreadySorted: string;
    craftableOnlyFilter: string;
    craftableEmpty: string;
    showAllRecipesBtn: string;
    almanacProgress: string;
    coopRosterTitle: string;
    coopChickensLabel: string;
    coopHayLabel: string;
    coopEggsLabel: string;
    barnRosterTitle: string;
    barnAnimalsLabel: string;
    barnGoodsLabel: string;
    tabs: {
      inventory: string;
      crafting: string;
      almanac: string;
      album: string;
      restoration: string;
      villagers: string;
      mastery: string;
    };
    villagers: {
      subtitle: string;
      heartsUnit: string;
      lovedGiftsLabel: string;
      heartEventsLabel: string;
      tierBadge: string;
      statusLocked: string;
      statusNeedPrev: string;
      statusReady: string;
      statusSeen: string;
      playBtn: string;
      replayBtn: string;
      unlockedRecipePrefix: string;
      talkedTodayBadge: string;
      giftedTodayBadge: string;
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
    autoCollectorSubtitle: string;
    colorTagLabel: string;
    quickStackBtn: string;
    quickStackHint: string;
    quickStackDone: string;
    quickStackNone: string;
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
      cavern: string;
    };
  };
  shipping: {
    title: string;
    firstNight: string;
    goodnight: string;
    cropsPlanted: string;
    gardenPieces: string;
    morningGuests: string;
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
    accessibilitySection: string;
    fontScaleLabel: string;
    fontScaleNormal: string;
    fontScaleLarge: string;
    fontScaleXlarge: string;
    highContrastLabel: string;
    highContrastDesc: string;
    fishingAssistLabel: string;
    fishingAssistDesc: string;
    reducedMotionLabel: string;
    reducedMotionDesc: string;
    touchControlsLabel: string;
    touchModeAuto: string;
    touchModeOn: string;
    touchModeOff: string;
    gamepadLabel: string;
    gamepadConnected: string;
    gamepadDisconnected: string;
    toggleOn: string;
    toggleOff: string;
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
    cheesePressNeedMilk: string;
    loomNeedWool: string;
    machineStarted: string;
    chestFull: string;
    chickenAlreadyPetted: string;
    chickenPetted: string;
    troughFull: string;
    needHay: string;
    hayAdded: string;
    nestEmpty: string;
    eggsCollected: string;
    barnAlreadyBuilt: string;
    barnNeedCoop: string;
    barnBuilt: string;
    barnAnimalAlreadyPetted: string;
    barnAnimalPetted: string;
    barnTroughFull: string;
    barnHayAdded: string;
    barnCrateEmpty: string;
    barnGoodsCollected: string;
    barnCommissionAtSmithy: string;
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
    recipeLocked: string;
    needGeode: string;
    cavernLadderFound: string;
    geodeCracked: string;
    alreadyFertilized: string;
    winterBrazierWarm: string;
    yearTwoWelcome: string;
    tooLateToRest: string;
    restedOnBench: string;
    critterCaught: string;
    critterCaughtStar: string;
    curioAlreadyDonated: string;
    curioMissingItem: string;
    curioDonated: string;
    curioMilestoneReached: string;
    driftNoteFound: string;
    afternoonSpotsAppeared: string;
    nightForageBloomed: string;
    companionshipAlreadyDone: string;
    companionshipUnavailable: string;
    lowStaminaWarn: string;
    criticalStaminaWarn: string;
    staminaExhaustionGuard: string;
  };
  dialogue: {
    heartsLabel: string;
    giveHeldBtn: string;
    deliverQuestBtn: string;
    giftedBadge: string;
    continueHint: string;
    closeHint: string;
    giftGained: string;
    heartEventBtn: string;
    openCurioDisplayBtn: string;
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
    bestScoreBadge: string;
    newBestBadge: string;
    diversityBonusLabel: string;
    starBonusLabel: string;
    judgeVerdictsTitle: string;
    minigames: {
      petalStartBtn: string;
      petalControlsHint: string;
      petalLegendPink: string;
      petalLegendGold: string;
      petalLegendTwig: string;
      petalTimeLeft: string;
      petalLaneLabel: string;
      derbyTabLive: string;
      derbyTabFish: string;
      derbyStartBtn: string;
      derbyControlsHint: string;
      derbyRoundLabel: string;
      derbyHoldBtn: string;
      derbyCastCaught: string;
      derbyCastMissed: string;
      platterTitle: string;
      platterHint: string;
      platterSlotEmpty: string;
      platterSubmitBtn: string;
      platterCatCrop: string;
      platterCatArtisan: string;
      platterCatDish: string;
      platterProjectedScore: string;
      lanternStartBtn: string;
      lanternControlsHint: string;
      lanternReleaseBtn: string;
      lanternCountLabel: string;
      lanternPerfect: string;
      lanternWarm: string;
      lanternGentle: string;
    };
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
      quotes: Record<
        'mina' | 'bram' | 'sora' | 'oren',
        { synergy: string; gold: string; silver: string; bronze: string }
      >;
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
  garden: {
    title: string;
    designs: Record<GardenDesign, string>;
    tints: Record<GardenTint, string>;
    capacity: string;
    harvest: string;
    discover: string;
    restore: string;
    complete: string;
    ready: string;
    ground: string;
    protected: string;
    occupied: string;
    soil: string;
    full: string;
    placed: string;
    removed: string;
    undone: string;
    sample: string;
    place: string;
    replace: string;
    remove: string;
    undo: string;
    ccw: string;
    cw: string;
    overview: string;
    near: string;
    controls: string;
    editHint: string;
    done: string;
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
    openAlbumBtn: string;
    keyboardHint: string;
  };
  almanac: {
    overallLabel: string;
    starStampsLabel: string;
    categories: {
      crops: string;
      fish: string;
      critters: string;
      forage_minerals: string;
      artisan_farm: string;
    };
    critterStealthTip: string;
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
      critterGeneric: string;
      forageSpring: string;
      forageSummer: string;
      forageAutumn: string;
      forageWinter: string;
      forageNight: string;
      forageGeneric: string;
      wood: string;
      hardwood: string;
      stone: string;
      coal: string;
      copper_ore: string;
      gold_ore: string;
      copper_bar: string;
      gold_bar: string;
      geode: string;
      glimmer_crystal: string;
      glimmer_bar: string;
      quartz_crystal: string;
      amber_relic: string;
      moonstone_gem: string;
      glimmer_shard: string;
      curio_old_brass_coin: string;
      curio_painted_glaze_shard: string;
      curio_sea_tumbled_glass: string;
      curio_pine_resin_amber: string;
      curio_fossilized_fern: string;
      curio_sun_bleached_shell: string;
      curio_millstone_fragment: string;
      curio_starlight_prism: string;
      rich_compost: string;
      fiber: string;
      egg: string;
      golden_egg: string;
      hay: string;
      wool: string;
      goat_milk: string;
      artisan_flour: string;
      artisan_jam: string;
      strawberry_jam: string;
      starlight_jam: string;
      artisan_pickles: string;
      artisan_mayo: string;
      golden_mayo: string;
      artisan_cheese: string;
      woven_cloth: string;
      honey_bun: string;
      berry_tart: string;
      turnip_broth: string;
      crispy_potato_cake: string;
      herb_omelette: string;
      corn_chowder: string;
      roasted_brook_fish: string;
      wild_berry_tea: string;
      forager_flower_salad: string;
      sunlit_berry_tart: string;
      hearth_pumpkin_stew: string;
      river_trout_medley: string;
      windmill_honey_loaf: string;
      blossom_nectar_tea: string;
      golden_forge_feast: string;
      twilight_koi_sashimi: string;
      starlight_solstice_cake: string;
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
    saveAlbumBtn: string;
    exitBtn: string;
    capturedToast: string;
    savedToAlbumToast: string;
    deletedToast: string;
    postcardStamp: string;
    sketchCommissionTag: string;
    hidePrompt: string;
    showPrompt: string;
    checkZone: string;
    checkLighting: string;
    checkFramingPoint: string;
    checkFramingZoom: string;
    completedStarsBadge: string;
    commissionRewardHint: string;
    commissionToast: string;
    commissionUpgradeToast: string;
  };
  restBench: {
    advanceBtn: string;
    standBtn: string;
    tooLateBtn: string;
    hint: string;
    moodDawn: string;
    moodMorning: string;
    moodAfternoon: string;
    moodGoldenHour: string;
    moodDusk: string;
    moodNight: string;
  };
  heartEvents: {
    tierLabel: string;
    memoryReplayBadge: string;
    narratorLabel: string;
    choicePromptLabel: string;
    continueHint: string;
    revealHint: string;
    finishHint: string;
    closeBtn: string;
    completedTitle: string;
    replayCompletedTitle: string;
    friendshipGained: string;
    keepsakeReceived: string;
    recipeUnlocked: string;
    replayNoDuplicateNote: string;
    completedToast: string;
    recipes: {
      sunlit_berry_tart: string;
      blossom_nectar_tea: string;
      hearth_pumpkin_stew: string;
      golden_forge_feast: string;
      river_trout_medley: string;
      twilight_koi_sashimi: string;
      windmill_honey_loaf: string;
      starlight_solstice_cake: string;
    };
    events: Record<
      'mina_2' | 'mina_4' | 'bram_2' | 'bram_4' | 'sora_2' | 'sora_4' | 'oren_2' | 'oren_4',
      {
        title: string;
        location: string;
        summary: string;
        beat1: string;
        beat2: string;
        beat3: string;
        beat4?: string;
        choicePrompt: string;
        choice0Label: string;
        choice0Response: string;
        choice1Label: string;
        choice1Response: string;
        closing: string;
      }
    >;
  };
  cavern: {
    title: string;
    floorBadge: string;
    hudPill: string;
    ladderUp: string;
    ladderDown: string;
    elevator: string;
    elevatorTitle: string;
    elevatorSubtitle: string;
    elevatorFloorBtn: string;
    elevatorCurrent: string;
    elevatorLocked: string;
    elevatorSurfaceBtn: string;
    strata: {
      amber_moss: string;
      cobalt_crystal: string;
      glimmer_heart: string;
    };
    minerals: {
      amber_moss: string;
      cobalt_crystal: string;
      glimmer_heart: string;
    };
  };
  touch: {
    padLabel: string;
    primary: string;
    interact: string;
    gift: string;
    rotateLeft: string;
    rotateRight: string;
  };
  mastery: {
    hallTitle: string;
    hallSubtitle: string;
    yearBadge: string;
    claimedProgress: string;
    activeBlessingsLabel: string;
    staminaBonusChip: string;
    sellBonusChip: string;
    grandMasterTitle: string;
    grandMasterSubtitle: string;
    claimBtn: string;
    claimedBadge: string;
    inProgressBadge: string;
    grantPreview: string;
    grandGrantPreview: string;
    pillarClaimedToast: string;
    grandMasterClaimedToast: string;
    notReadyToast: string;
    statsSummary: string;
    pillars: {
      farming: { title: string; desc: string; criteria: string };
      fishing: { title: string; desc: string; criteria: string };
      community: { title: string; desc: string; criteria: string };
      culinary: { title: string; desc: string; criteria: string };
      cavern: { title: string; desc: string; criteria: string };
      ranching: { title: string; desc: string; criteria: string };
    };
  };
  curioDisplay: {
    title: string;
    subtitle: string;
    archivistBadge: string;
    shelvesHeading: string;
    milestonesHeading: string;
    notesHeading: string;
    unknownName: string;
    unknownHint: string;
    donatedBadge: string;
    donateBtn: string;
    needSpecimen: string;
    milestoneClaimed: string;
    unknownNoteTitle: string;
    unknownNoteHint: string;
    lore: {
      old_brass_coin: string;
      painted_glaze_shard: string;
      sea_tumbled_glass: string;
      pine_resin_amber: string;
      fossilized_fern: string;
      sun_bleached_shell: string;
      millstone_fragment: string;
      starlight_prism: string;
    };
    milestones: {
      m2: { title: string; reward: string };
      m4: { title: string; reward: string };
      m6: { title: string; reward: string };
      m8: { title: string; reward: string };
    };
    notes: {
      bram_bridge_blueprint: { title: string; body: string; author: string };
      oren_windmill_sails: { title: string; body: string; author: string };
      sora_dusk_arrival: { title: string; body: string; author: string };
      mina_plaza_flowerbeds: { title: string; body: string; author: string };
      first_lantern_night: { title: string; body: string; author: string };
      river_glass_story: { title: string; body: string; author: string };
    };
  };
  album: {
    title: string;
    subtitle: string;
    countLabel: string;
    commissionTitle: string;
    commissionDoneBadge: string;
    commissionPendingBadge: string;
    openPhotoModeBtn: string;
    readLetterBtn: string;
    emptyTitle: string;
    emptyDesc: string;
    scenicTag: string;
    commissionTag: string;
    deleteBtn: string;
    yearDayMeta: string;
  };
  sketches: {
    allDayRain: string;
    prompts: Record<
      | 'morning_homestead_garden'
      | 'farmhouse_porch_golden'
      | 'brookside_fountain_dusk'
      | 'lantern_village_square'
      | 'riverbank_pier_reflection'
      | 'sora_riverside_easel'
      | 'raindrops_cobblestones'
      | 'restored_windmill_silhouette'
      | 'quarry_waterfall_mist'
      | 'homestead_pond_firefly_night'
      | 'cozy_chickens_coop'
      | 'lantern_shrine_twilight',
      { title: string; hint: string }
    >;
  };
  companionship: {
    buttons: {
      mina: string;
      bram: string;
      sora: string;
      oren: string;
    };
    dialogue: {
      mina: string;
      bram_sunny: string;
      bram_breezy: string;
      bram_rainy: string;
      bram_snowfall: string;
      sora_sketch_hint: string;
      sora_sketch_done: string;
      oren: string;
    };
    completedToast: string;
  };
}

export const zh: Dictionary = {
  wardrobe: wardrobeZh,
  projects: projectsZh,
  field: fieldZh,
  score: scoreZh,
  guests: guestsZh,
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
    cavern: '微光洞窟',
  },
  hud: {
    dayLabel: '第 {day} 天',
    stamina: '体力',
    gold: '金币',
    controlsHint: 'WASD 移动  Q/E 旋转视角  Shift 慢步 / 潜行捕虫',
    move: '移动',
    rotate: '旋转',
    stroll: '慢步 / 潜行捕虫',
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
    cycleHotbarRow: '切换快捷栏行',
    cycleHotbarRowHint: '循环切换背包行到快捷栏（R 下一行 / Shift+R 上一行）',
    staminaLow: '体力偏低',
    staminaCritical: '体力告急',
    staminaEatHint: '按 {key} 吃{item}',
    staminaRestHint: '进食或长椅歇息',
  },
  prompts: {
    harvest: '采摘 {item}',
    forage: '拾取 {item}',
    shipItem: '放入出货箱',
    refillWell: '水井装水',
    refillWater: '水边装水',
    sleep: '上床休息',
    checkForecast: '查看明日天气',
    readDesk: '翻阅风物相册与来信',
    enterFarmhouse: '进入农舍',
    exitFarmhouse: '走出农舍',
    inspectTrophy: '查看溪谷纪念架',
    warmHearth: '烤烤暖炉',
    cookKitchen: '使用厨房灶台',
    travelTo: '前往 {item}',
    talkTo: '与 {item} 交谈',
    readBulletin: '查看溪谷公告栏',
    petChicken: '抚摸小鸡',
    collectEggs: '拾取蛋窝鸡蛋',
    nestBox: '鸡舍蛋窝',
    addHay: '往草槽添置干草',
    petSheep: '抚摸绵羊',
    petGoat: '抚摸山羊',
    collectBarnGoods: '收取畜棚奶与羊毛',
    barnCrate: '畜棚收获箱',
    fillBarnTrough: '往畜棚草槽添置干草',
    barnPadCommission: '可前往布拉姆铁匠铺委托建造畜棚',
    openChest: '打开储物木箱',
    openAutoCollector: '打开自动收集箱',
    inspectBrazier: '感受暖炉火盆余温',
    collectMachine: '收取 {item} 成品',
    machineWorking: '查看 {item} 加工中',
    useMachine: '投入原料到 {item}',
    repairBridge: '修复南侧石桥',
    commissionCoop: '委托建造鸡舍',
    restoreWindmill: '修复山顶风车',
    useWindmill: '使用山顶风车磨坊',
    offerShrine: '献礼微光灯龛',
    enterCavern: '进入微光洞窟',
    exitCavern: '攀爬返回采石场',
    descendCavern: '沿石梯深入下一层',
    useElevator: '操作矿井升降梯',
    festivalPicnic: '分享樱花野餐篮',
    festivalDerby: '提交萤火垂钓大赛鱼获',
    festivalHarvest: '参加秋收品鉴会展台',
    festivalLantern: '放飞微光祈愿天灯',
    sitRestBench: '坐下歇息',
    unearthDigSpot: '用锄头或空手挖掘奇物',
    gatherDriftwood: '翻找浮木奇物',
    inspectCurioDisplay: '参观奥伦的奇物陈列架',
  },
  landmarks: {
    farmhouse: '温馨农舍',
    farmhouseDoor: '进入农舍',
    farmhouseExit: '离开农舍',
    shippingBin: '出货箱',
    workbench: '木工台',
    stoneWell: '石砌水井',
    coopPad: '鸡舍地基',
    barnPad: '牧场畜棚地基',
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
    glimmerCavern: '微光洞窟',
    waterfall: '幽林飞瀑',
    signpost: '河畔路牌',
    signpostNorth: '北行路牌：溪畔广场',
    signpostEast: '东行路牌：微风河岸',
    restBench: '林荫木长椅',
    curioDisplay: '奥伦的奇物陈列架',
  },
  farmhouse: {
    bed: '木床',
    bedPrompt: '休息并结束今天',
    fireplace: '暖炉',
    kitchen: '暖炉灶台',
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
    bug_net: '捕虫网',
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
    geode: '晶洞原石',
    glimmer_crystal: '微光水晶',
    glimmer_bar: '微光晶锭',
    quartz_crystal: '玫瑰石英',
    amber_relic: '古琥珀化石',
    moonstone_gem: '月光石',
    glimmer_shard: '星辉棱镜碎片',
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
    mooncap_mushroom: '月帽蘑菇',
    star_dew_herb: '星露草',
  },
  curios: {
    old_brass_coin: '古老铜币',
    painted_glaze_shard: '彩绘陶片',
    sea_tumbled_glass: '溪流磨砂玻璃',
    pine_resin_amber: '松脂琥珀',
    fossilized_fern: '蕨叶化石',
    sun_bleached_shell: '日晒贝壳',
    millstone_fragment: '风车石磨残片',
    starlight_prism: '星辉棱镜',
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
  critters: {
    blossom_swallowtail: '春樱凤蝶',
    river_damselfly: '溪畔豆娘',
    meadow_ladybug: '草甸七星瓢虫',
    sunburst_cicada: '暖阳鸣蝉',
    amber_beetle: '琥珀兜虫',
    raindrop_snail: '雨露蜗牛',
    dusk_firefly: '暮光萤火虫',
    moonlit_moth: '月影天蛾',
  },
  critterDesc: {
    blossom_swallowtail: '春日晴朗微风中翩跹的花瓣色凤蝶，生性害羞易受惊，轻按 Shift 潜行最容易靠近。',
    river_damselfly: '春夏暖阳微风里悬停河湾草梢的碧绿豆娘，机警敏捷。',
    meadow_ladybug: '春秋两季漫步农庄与广场草丛的温顺小瓢虫，晴雨皆可见。',
    sunburst_cicada: '盛夏正午在阳光灌木与岩隙间停栖鸣唱的金蝉，一闻脚步声便振翅高飞。',
    amber_beetle: '夏秋午后至夜晚在采石场与农庄缓爬的金色硬壳兜虫，行动沉稳但警觉。',
    raindrop_snail: '春夏秋细雨时分才舒展身姿的冰蓝纹小蜗牛，性情极为温顺。',
    dusk_firefly: '春夏秋 18:30 暮色降临后在原野间提灯飞舞的萤火虫，入夜更添诗意微光，索拉的最爱！',
    moonlit_moth: '四季夜晚 19:30 后振翅而出的银白月光飞蛾，周身泛着清冽月华。',
  },
  animalItems: {
    egg: '农庄鲜鸡蛋',
    golden_egg: '金鸡蛋',
    hay: '干草束',
    wool: '柔软羊毛',
    goat_milk: '香浓山羊奶',
  },
  artisan: {
    artisan_flour: '手工金麦面粉',
    artisan_jam: '手工水果酱',
    strawberry_jam: '草莓果酱',
    starlight_jam: '星光秘酿果酱',
    artisan_pickles: '田园脆腌菜',
    artisan_mayo: '醇香蛋黄酱',
    golden_mayo: '黄金蛋黄酱',
    artisan_cheese: '手工陈酿奶酪',
    woven_cloth: '手织毛呢布匹',
  },
  snacks: {
    honey_bun: '蜂蜜小面包',
    berry_tart: '溪谷浆果挞',
  },
  dishes: {
    turnip_broth: '萝卜浓汤',
    crispy_potato_cake: '香脆土豆饼',
    herb_omelette: '香草蛋饼',
    corn_chowder: '甜玉米浓汤',
    roasted_brook_fish: '香烤溪流小鱼',
    wild_berry_tea: '野果暖茶',
    forager_flower_salad: '春花浆果沙拉',
    sunlit_berry_tart: '暖阳浆果挞',
    hearth_pumpkin_stew: '炉火金瓜浓汤',
    river_trout_medley: '溪畔鳟鱼杂烩',
    windmill_honey_loaf: '风车蜜香面包',
    blossom_nectar_tea: '花露蜜茶',
    golden_forge_feast: '金炉炙烤盛宴',
    twilight_koi_sashimi: '暮光锦鲤刺身',
    starlight_solstice_cake: '星光冬至蛋糕',
  },
  kitchen: {
    title: '农舍暖炉厨房',
    subtitle: '烹制热腾腾的溪谷料理，恢复体力并获得持续增益',
    summaryStats: '已解锁 {unlocked}/15 · 已烹制 {cooked}/15',
    closeBtn: '关闭',
    cookBtn: '下厨烹制',
    lockedBtn: '未解锁',
    starterBadge: '初始配方',
    cookedBadge: '✓ 已烹制',
    staminaGain: '+{stamina} 体力',
    unlockHint: '{npc} {hearts}♥ 心之事件解锁',
    cookedToast: '烹制完成：{dish}！',
    durationHoursShort: '{hours}h',
    durationHoursMinsShort: '{hours}h {mins}m',
    durationMinsShort: '{mins}m',
    buffs: {
      speed: '疾步',
      luck: '星运',
      fishing: '垂钓',
      stamina_saver: '省力',
      blessing: '溪谷祝福',
    },
    buffDesc: {
      speed: '移速 +{pct}%',
      luck: '星级概率 +{pct}%',
      fishing: '浮标条 +{pct}%',
      stamina_saver: '工具消耗 -{amount} 体力',
      blessing: '移速 +25% · 星运 +20%',
    },
  },
  craftables: {
    furnace: '石制熔炉',
    sprinkler_basic: '基础洒水器',
    sprinkler_quality: '高级洒水器',
    sprinkler_glimmer: '微光洒水器',
    preserve_jar: '果酱发酵桶',
    mayo_maker: '蛋黄酱机',
    cheese_press: '手工奶酪压榨机',
    loom: '手织纺布机',
    auto_collector: '牧场自动收集器',
    winter_brazier: '暖冬微光火盆',
    rich_compost: '丰饶微光堆肥',
    lantern: '暖光木灯柱',
    firefly_jar: '萤火玻璃灯罐',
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
    sprinkler_glimmer: '每天清晨自动浇灌周围 5×5 共 24 格耕地，并使范围内作物星级概率 +8%',
    preserve_jar: '将作物或野果酿成果酱与腌菜（8 小时）',
    mayo_maker: '将鸡蛋制成香浓蛋黄酱（6 小时）',
    cheese_press: '将山羊奶压榨成醇厚陈酿奶酪，保留星级品质（8 小时）',
    loom: '将柔软羊毛织成精良手织布匹，保留星级品质（8 小时）',
    auto_collector: '每天清晨自动收集鸡舍鸡蛋与畜棚奶毛存入 24 格仓储，满格时安全留存在原处',
    winter_brazier: '令周围 5×5 范围四季如春不结霜，寒冬与换季时均可正常播种且不枯萎',
    rich_compost: '撒在耕地上（每次制作 4 份），使该格收获星级作物的概率提升 20%',
    lantern: '入夜后发出暖融融的光亮照亮农庄',
    firefly_jar: '无需煤炭！装入暮光萤火虫的木塞玻璃罐，入夜泛出柔暖微光',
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
    newSheep: '购入绒毛绵羊',
    newSheepDesc: '为牧场畜棚添置绵羊，每 2 日产羊毛（3心后每日产出，{count}/4）',
    newGoat: '购入乳用山羊',
    newGoatDesc: '为牧场畜棚添置山羊，每日清晨产山羊奶（{count}/4）',
    hayDesc: '雨天与冬季置于鸡舍或畜棚食槽喂养牲畜',
    alreadyOwned: '已持有',
    needCoop: '需先建成鸡舍',
    coopFull: '鸡舍已满员',
    needBarn: '需先建成牧场畜棚',
    barnFull: '畜棚已满员',
    buyBtn: '购买',
    sellOneBtn: '卖 1 个',
    sellAllBtn: '全卖',
    nothingToSell: '背包里暂时没有可出售的物品',
    purchasedToast: '购买成功！',
    chickAdoptedToast: '小鸡已开开心心入住农庄鸡舍！',
    sheepAdoptedToast: '绒毛绵羊已惬意入住农庄畜棚！',
    goatAdoptedToast: '乳用山羊已欢快入住农庄畜棚！',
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
    barnCommissionTitle: '建造农庄牧场畜棚',
    barnCommissionDesc: '在西南草坡建成雪松牧场畜棚与干草槽，迎入初始绵羊「Bramble」并解锁养羊养山羊。',
    crackGeodeTitle: '锻锤砸开晶洞',
    crackGeodeDesc: '交给布拉姆用大锻锤敲开微光晶洞，探寻蕴藏其中的稀世宝石与矿脉。',
    crackGeodeBtn: '砸开晶洞 (25g)',
    crackGeodeFee: '25 g',
    ownedGeodes: '背包持有晶洞：{count}',
    geodeResultLabel: '敲出珍藏：{item} ×{count}',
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
    sortByTypeBtn: '按类别整理',
    inventorySorted: '已按类别整理背包',
    inventoryAlreadySorted: '背包已经整理完毕',
    craftableOnlyFilter: '仅显示可制作',
    craftableEmpty: '当前材料暂不足以制作任何配方，先去收集一些素材吧。',
    showAllRecipesBtn: '显示全部配方',
    almanacProgress: '溪谷收集图鉴进度',
    coopRosterTitle: '鸡舍近况',
    coopChickensLabel: '鸡群数量',
    coopHayLabel: '食槽干草',
    coopEggsLabel: '待收鸡蛋',
    barnRosterTitle: '牧场畜棚近况',
    barnAnimalsLabel: '畜群数量',
    barnGoodsLabel: '待收牧产',
    tabs: {
      inventory: '背包整理',
      crafting: '手作制作',
      almanac: '溪谷图鉴',
      album: '风物相册',
      restoration: '溪谷复兴',
      villagers: '乡邻情谊',
      mastery: '溪谷精通',
    },
    villagers: {
      subtitle: '与溪谷邻里结下深厚情谊，解锁心之事件、专属料理配方与往日回忆。',
      heartsUnit: '♥ {hearts}/5',
      lovedGiftsLabel: '挚爱赠礼',
      heartEventsLabel: '心之事件',
      tierBadge: '{hearts}♥ 事件',
      statusLocked: '需 {hearts} 颗心',
      statusNeedPrev: '先见证 2♥',
      statusReady: '可触发！',
      statusSeen: '已见证',
      playBtn: '进入剧情',
      replayBtn: '重温回忆',
      unlockedRecipePrefix: '解锁配方',
      talkedTodayBadge: '今日已交谈',
      giftedTodayBadge: '今日已赠礼',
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
    autoCollectorSubtitle: '自动汇集鸡舍与畜棚清晨产出的蛋、奶与羊毛（按住 Shift 每次存取 1 个）',
    colorTagLabel: '箱盖色标',
    quickStackBtn: '一键堆叠',
    quickStackHint: '将背包中与箱内相同的物品自动归入木箱',
    quickStackDone: '已一键存入 {count} 件物品',
    quickStackNone: '背包中没有与箱内匹配的物品可存入',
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
      cavern: '深入采石场崖底的十层地下矿洞，贯通琥珀苔藓层、钴蓝水晶层与星辉秘脉，设有升降梯节点。',
    },
  },
  shipping: {
    title: '今日农庄出货清单',
    firstNight: '农庄的第一个夜晚',
    goodnight: '晚安，明早推开门，去看看春天吧！',
    cropsPlanted: '种下的作物',
    gardenPieces: '花园里的摆件',
    morningGuests: '明早来作客',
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
    accessibilitySection: '辅助功能与操控',
    fontScaleLabel: '界面字号',
    fontScaleNormal: '100%',
    fontScaleLarge: '115%',
    fontScaleXlarge: '130%',
    highContrastLabel: '高对比度提示',
    highContrastDesc: '强化边框、焦点轮廓与垂钓判定区',
    fishingAssistLabel: '垂钓辅助模式',
    fishingAssistDesc: '加宽浮标条、延长咬钩窗口并减缓鱼势',
    reducedMotionLabel: '减弱动态效果',
    reducedMotionDesc: '关闭镜头微震与弹窗弹性动画',
    touchControlsLabel: '触控虚拟按键',
    touchModeAuto: '自动',
    touchModeOn: '开启',
    touchModeOff: '关闭',
    gamepadLabel: '手柄状态',
    gamepadConnected: '已连接：{name}',
    gamepadDisconnected: '未检测到手柄（按下任意按键即可唤醒）',
    toggleOn: '已开启',
    toggleOff: '已关闭',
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
    cheesePressNeedMilk: '请手持山羊奶装入奶酪压榨机',
    loomNeedWool: '请手持柔软羊毛装入手织纺布机',
    machineStarted: '已装入原料，开始加工啦！',
    chestFull: '这个木箱已经装满 24 格了',
    chickenAlreadyPetted: '今天已经轻抚过这只小鸡了',
    chickenPetted: '小鸡开心地扑腾翅膀！（好感度提升）',
    troughFull: '鸡舍干草槽已经满满的了',
    needHay: '需要干草才能填充食槽',
    hayAdded: '往鸡舍草槽添了一束干草',
    nestEmpty: '鸡舍蛋窝里暂时空空的',
    eggsCollected: '收好了蛋窝里温热的鸡蛋！',
    barnAlreadyBuilt: '牧场畜棚已经建造完成啦',
    barnNeedCoop: '请先建成鸡舍后再委托建造畜棚',
    barnBuilt: '牧场畜棚落成！初始绵羊「Bramble」已安稳入住',
    barnAnimalAlreadyPetted: '今天已经轻抚过这位牧场伙伴啦',
    barnAnimalPetted: '它亲昵地蹭了蹭你的手心！（好感度提升）',
    barnTroughFull: '畜棚干草槽已经满满的了',
    barnHayAdded: '往畜棚干草槽添了一束干草',
    barnCrateEmpty: '畜棚收获箱里暂时还没有牧产',
    barnGoodsCollected: '收好了畜棚收获箱里的羊奶与羊毛！',
    barnCommissionAtSmithy: '带上木材、石料、金锭与金币去布拉姆铁匠铺即可委托建造畜棚',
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
    recipeLocked: '该料理配方尚未解锁',
    needGeode: '背包里还没有晶洞原石可以敲开',
    cavernLadderFound: '岩块下方露出了通往更深层的石梯！',
    geodeCracked: '布拉姆敲开晶洞，获得了 {item} ×{count}！',
    alreadyFertilized: '这格耕地已经施过肥啦',
    winterBrazierWarm: '暖冬火盆散发着稳定的融融暖意，周围 5×5 作物四季无霜',
    yearTwoWelcome: '新岁春晓到来！日志已开启「溪谷精通」殿堂，点亮六大精通支柱赢取永久体力与全谷物价祝福！',
    tooLateToRest: '夜色已深（23:30 后），请尽早回农舍木床就寝',
    restedOnBench: '在长椅上舒心小憩片刻，山风拂面，神清气爽',
    critterCaught: '挥网捕到了 {item}！',
    critterCaughtStar: '潜行巧手！捕到了星级 {item} ★',
    curioAlreadyDonated: '这件溪谷奇物已经陈列在展柜里了',
    curioMissingItem: '背包里还没有对应的奇物藏品',
    curioDonated: '已将 {item} 陈列进奥伦爷爷的奇物架！',
    curioMilestoneReached: '奇物藏品达到 {threshold} 件里程碑！',
    driftNoteFound: '翻找奇物点时发现了一页飘散在溪谷里的旧信笺！',
    afternoonSpotsAppeared: '午后土坡与河岸边浮现出了几处闪烁奇物点！',
    nightForageBloomed: '夜色降临，溪谷角落悄然绽放出荧荧发亮的夜采珍品！',
    companionshipAlreadyDone: '今天已经和这位乡邻共度过暮光时刻啦',
    companionshipUnavailable: '暮光同行仅在每日 16:30 至 20:30 开放',
    lowStaminaWarn: '体力偏低，记得吃点食物或在长椅歇息',
    criticalStaminaWarn: '体力告急！再继续干活就要累倒了',
    staminaExhaustionGuard: '体力即将耗尽，已暂缓挥动！4秒内再次挥动将强行透支昏倒',
  },
  dialogue: {
    heartsLabel: '好感度',
    giveHeldBtn: '赠予手持物品',
    deliverQuestBtn: '交付委托',
    giftedBadge: '今日已赠礼',
    continueHint: '点击或按空格继续',
    closeHint: '关闭',
    giftGained: '+{points} 好感',
    heartEventBtn: '心之事件：{title}',
    openCurioDisplayBtn: '奇物陈列架',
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
    noHarvestHint: '背包里还没有农作物、加工品或料理，带上一份田园佳品再来展台品鉴吧。',
    submitBtn: '提交参赛',
    bestScoreBadge: '最佳成绩 {score}',
    newBestBadge: '新纪录！',
    diversityBonusLabel: '风味协同 +{bonus}',
    starBonusLabel: '星级加成 +{bonus}',
    judgeVerdictsTitle: '乡邻品鉴评语',
    minigames: {
      petalStartBtn: '开始接花瓣 (18秒)',
      petalControlsHint: 'A / D 或 ← / → 切换花道 · 也可直接点击花道',
      petalLegendPink: '粉樱 +15',
      petalLegendGold: '金蕊 +35',
      petalLegendTwig: '枯枝 -15',
      petalTimeLeft: '剩余 {sec}s',
      petalLaneLabel: '花道 {lane}',
      derbyTabLive: '现场萤火拉锯赛',
      derbyTabFish: '提交背包鱼获',
      derbyStartBtn: '开始 3 轮萤火甩竿',
      derbyControlsHint: '按住空格或长按按钮抬升浮标，将鱼影稳在绿区内',
      derbyRoundLabel: '第 {round} / {total} 竿',
      derbyHoldBtn: '按住收线 (Space)',
      derbyCastCaught: '第{round}竿 +{score}',
      derbyCastMissed: '第{round}竿 脱钩',
      platterTitle: '3 格丰收品鉴拼盘',
      platterHint: '选择 1–3 件农作物、手工加工或厨房料理；三类齐聚额外获 +95 协同加成！',
      platterSlotEmpty: '空盘位',
      platterSubmitBtn: '呈上品鉴拼盘',
      platterCatCrop: '农作物',
      platterCatArtisan: '手工加工',
      platterCatDish: '暖炉料理',
      platterProjectedScore: '预计总分 {score}',
      lanternStartBtn: '点燃 5 盏祈愿天灯',
      lanternControlsHint: '当呼吸光环聚拢进金色甜区时按空格或点击放飞（共 5 盏）',
      lanternReleaseBtn: '放飞天灯 (Space)',
      lanternCountLabel: '天灯 {done} / {total}',
      lanternPerfect: '完美共鸣 +60',
      lanternWarm: '温润放飞 +35',
      lanternGentle: '轻柔升空 +15',
    },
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
      quotes: {
        mina: {
          synergy: '「鲜果、手作与热腾腾的料理同桌呼应，把整座山谷的四季都端上来了！」',
          gold: '「香气和色泽都无可挑剔，光看这盘成色我就想立刻记进笔记里！」',
          silver: '「选材清爽又讲究，能尝出悉心照料田垄的心意呢。」',
          bronze: '「淳朴真挚的秋收味道，简单吃上一口也很满足。」',
        },
        bram: {
          synergy: '「有菜有酿还有刚出锅的主食——这才是实打实的丰收硬席！」',
          gold: '「分量足、火候透，一口下去全身都暖呼呼的，金绶带当之无愧！」',
          silver: '「滋味扎实耐吃，干完一整天农活能碰上这盘菜就值了。」',
          bronze: '「质朴实在的农家风味，下回再添一道好菜就更厉害啦。」',
        },
        sora: {
          synergy: '「金黄、琥珀与炽红在木盘上层次分明，光影和香气简直是一首诗。」',
          gold: '「色彩搭配像晚霞一样饱满，让人先用眼睛就醉了三分。」',
          silver: '「摆盘很有呼吸感，带着淡淡的秋日河风香气。」',
          bronze: '「质朴自然的小品，很符合午后广场的慵懒光线。」',
        },
        oren: {
          synergy: '「老一辈总说『一田二酿三灶火』，今天能在溪谷再见这般全席，真是圆满了！」',
          gold: '「久违的溪谷盛景滋味啊……每一口都让人想起山谷最兴旺的年景。」',
          silver: '「火候与收成都拿捏得稳稳当当，年轻农夫越来越有大厨风范啦。」',
          bronze: '「心意到了，广场上每位乡邻都替你的收成高兴哩。」',
        },
      },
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
  garden: {
    title: '野歌花园',
    designs: {
      birdbath: '小雀浴池', bell_arch: '风铃拱门', berry_basket: '满篮野莓', trellis: '蔓花格架',
      moss_lantern: '青苔暖灯', log_seat: '软垫原木椅', reed_harp: '芦苇风琴', quilt: '拼花野餐毯',
    },
    tints: { brook: '溪蓝', honey: '蜜金', rose: '蔷薇' },
    capacity: '已摆放',
    harvest: '收获 {current}/{threshold} 份作物可再摆 3 件',
    discover: '发现 {current}/{threshold} 种物品可再摆 3 件',
    restore: '修复进度 {current}/{threshold} 可再摆 3 件',
    complete: '已解锁全部位置',
    ready: '这里可以摆放',
    ground: '请选择平坦的草地或泥地',
    protected: '请给这里留点空间',
    occupied: '这里已有东西了',
    soil: '请避开耕地和作物',
    full: '花园已满，可替换或移除摆件',
    placed: '摆好啦',
    removed: '已移除',
    undone: '已撤销',
    sample: '取样',
    place: '摆放',
    replace: '换样式',
    remove: '移除',
    undo: '撤销',
    ccw: '逆时针转动视角',
    cw: '顺时针转动视角',
    overview: '全景',
    near: '近看',
    controls: '方向键选地，右键锁定，Esc 离开',
    editHint: '按 B 进入野歌花园调整摆件',
    done: '完成',
  },
  letter: {
    eyebrow: '微光溪谷 · 抵达来信',
    title: '致微光农庄的新主人',
    salutation: '亲爱的农庄新朋友：',
    body1:
      '欢迎来到微光溪谷！推开农舍木门，春风正拂过沉睡已久的田垄与池塘。听说你要接手这座老农庄，镇上大伙儿都由衷高兴。',
    body2:
      '我替你在行囊里准备了 10 粒精选白萝卜种子与全套基础农具（锄头、洒水壶、斧头、十字镐、镰刀、钓竿与捕虫网）。不必着急，先在院前开垦一小片暖阳田地，种下第一批白萝卜，闲暇时也可按住 Shift 放轻脚步捕捉花间小虫。想给小雀安个家？在农庄按 B，来布置你的野歌花园吧。',
    signature: '奥伦爷爷 敬上',
    signatureRole: '退休风车匠 · 溪谷史学家',
    starterPackLabel: '行囊初始赠礼',
    starterSeedsItem: '白萝卜种子 ×10',
    starterToolsItem: '全套基础农具 ×7',
    ctaBegin: '踏入微光溪谷',
    ctaClose: '收好来信',
    openAlbumBtn: '翻看风物相册',
    keyboardHint: '按 Space / Enter / Esc 继续',
  },
  almanac: {
    overallLabel: '溪谷收集图鉴',
    starStampsLabel: '星级印记',
    categories: {
      crops: '作物',
      fish: '鱼类',
      critters: '昆虫',
      forage_minerals: '采集与矿物',
      artisan_farm: '匠作与农产',
    },
    critterStealthTip: '捕虫零体力消耗：奔跑靠近容易惊飞胆小昆虫，按住 Shift 慢步潜行靠近并挥网不仅稳稳捕捉，还能额外提升 +25% 星级品质几率！',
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
      critterGeneric: '装备捕虫网，按住 Shift 慢步靠近草丛或林间小虫后挥网捕捉（零体力消耗）。',
      forageSpring: '春季漫步农庄边缘、微风河岸或幽林小径时可拾取。',
      forageSummer: '夏季漫步农庄林缘、微风河岸或幽林小径时可拾取。',
      forageAutumn: '秋季漫步微光农庄、微风河岸或幽林小径时可拾取。',
      forageWinter: '冬季漫步覆雪的农庄边缘、河岸或幽林小径时可拾取。',
      forageNight: '19:00 后漫步农庄、微风河岸或幽林采石场草木边缘即可采撷。',
      forageGeneric: '在溪谷野外探索时可随机拾取。',
      wood: '使用斧头清理枝桠或砍伐树木获得。',
      hardwood: '使用铜斧头或金斧头在幽林采石场砍伐硬木树桩获得。',
      stone: '使用十字镐开采田间碎石与采石场岩块获得。',
      coal: '使用十字镐开采黑色煤炭岩块获得。',
      copper_ore: '在幽林采石场或微光洞窟开采铜矿脉获得。',
      gold_ore: '在幽林采石场、微光洞窟深处开采金矿脉，或砸开晶洞获得。',
      copper_bar: '在石制熔炉中投入 3 份铜矿石与 1 份煤炭熔炼而成。',
      gold_bar: '在石制熔炉中投入 3 份金矿石与 1 份煤炭熔炼而成。',
      geode: '在微光洞窟开采晶洞矿石获得，带回布拉姆铁匠铺砸开可寻得宝石。',
      glimmer_crystal: '在微光洞窟 8–10 层星辉秘脉开采微光水晶矿脉获得。',
      glimmer_bar: '在石制熔炉中投入 3 份微光水晶与 1 份煤炭，历经 300 分钟熔炼而成。',
      quartz_crystal: '在布拉姆铁匠铺花费 25g 砸开晶洞原石获得。',
      amber_relic: '砸开微光洞窟晶洞原石时偶有发现的古代琥珀藏品。',
      moonstone_gem: '砸开微光洞窟晶洞原石时可开出的清冽月光宝石。',
      glimmer_shard: '砸开微光洞窟晶洞原石时罕见现世的星辉棱镜碎晶。',
      curio_old_brass_coin: '11:00 后在农庄、广场或河岸的闪烁土堆与浮木堆中挖掘发现。',
      curio_painted_glaze_shard: '11:00 后在农庄与微风河岸的闪烁奇物点中挖掘发现。',
      curio_sea_tumbled_glass: '11:00 后在微风河岸水畔浮木堆或泥土点中搜寻发现。',
      curio_pine_resin_amber: '11:00 后在农庄林缘或幽林采石场松林土坡挖掘发现。',
      curio_fossilized_fern: '11:00 后在微风河岸或幽林采石场泥土与河卵石间掘出。',
      curio_sun_bleached_shell: '11:00 后在微风河岸浅滩浮木与沙砾间拾得。',
      curio_millstone_fragment: '11:00 后在农庄风车坡地或幽林采石场挖掘发现。',
      curio_starlight_prism: '11:00 后在幽林采石场与微风河岸挖掘获得，雨天出现几率更高。',
      rich_compost: '使用野草纤维、煤炭与石英晶在手作制作栏调配而成的农庄秘制肥料。',
      fiber: '使用镰刀割除杂草丛获得。',
      egg: '建成鸡舍并照料小鸡后，每日清晨在鸡舍蛋窝拾取。',
      golden_egg: '与鸡舍小鸡达到 4 颗心以上好感时，清晨在蛋窝产出。',
      hay: '在米娜杂货铺购得，或由山顶风车研磨金麦附带产出。',
      wool: '建成畜棚并照料绵羊后每 2 日产出（3 颗心后每日产出）。',
      goat_milk: '建成畜棚并照料山羊后，每日清晨在收获箱收取。',
      artisan_flour: '修复山顶风车后投入金麦，翌晨磨制成手工金麦面粉。',
      artisan_jam: '将任意水果或浆果投入果酱发酵桶酿制而成。',
      strawberry_jam: '将春季草莓投入果酱发酵桶精酿而成。',
      starlight_jam: '将冬季星光根投入果酱发酵桶，或在微光天灯夜获赠。',
      artisan_pickles: '将蔬菜类农作物投入果酱发酵桶腌制而成。',
      artisan_mayo: '将农庄鲜鸡蛋投入蛋黄酱机搅打而成。',
      golden_mayo: '将金鸡蛋投入蛋黄酱机精制而成。',
      artisan_cheese: '将山羊奶投入手工奶酪压榨机发酵压制而成。',
      woven_cloth: '将柔软羊毛投入手织纺布机编织而成。',
      honey_bun: '在米娜杂货铺购得，或在春季樱花野餐会获赠。',
      berry_tart: '在米娜杂货铺购得的暖心浆果点心。',
      turnip_broth: '农舍暖炉厨房初始料理配方（白萝卜）。',
      crispy_potato_cake: '农舍暖炉厨房初始料理配方（土豆、农庄鲜鸡蛋）。',
      herb_omelette: '农舍暖炉厨房初始料理配方（农庄鲜鸡蛋、春莓）。',
      corn_chowder: '农舍暖炉厨房初始料理配方（甜玉米、手工金麦面粉）。',
      roasted_brook_fish: '农舍暖炉厨房初始料理配方（溪流鲦鱼）。',
      wild_berry_tea: '农舍暖炉厨房初始料理配方（春莓）。',
      forager_flower_salad: '农舍暖炉厨房初始料理配方（野水仙、春莓）。',
      sunlit_berry_tart: '解锁米娜 2 心事件后在农舍厨房烹制。',
      hearth_pumpkin_stew: '解锁布拉姆 2 心事件后在农舍厨房烹制。',
      river_trout_medley: '解锁索拉 2 心事件后在农舍厨房烹制。',
      windmill_honey_loaf: '解锁奥伦爷爷 2 心事件后在农舍厨房烹制。',
      blossom_nectar_tea: '解锁米娜 4 心事件后在农舍厨房烹制。',
      golden_forge_feast: '解锁布拉姆 4 心事件后在农舍厨房烹制。',
      twilight_koi_sashimi: '解锁索拉 4 心事件后在农舍厨房烹制。',
      starlight_solstice_cake: '解锁奥伦爷爷 4 心事件后在农舍厨房烹制。',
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
    saveAlbumBtn: '拍照入册',
    exitBtn: '退出',
    capturedToast: '已保存溪谷明信片并收藏至相册！',
    savedToAlbumToast: '已将这张风景照珍藏进溪谷风物相册！',
    deletedToast: '已从风物相册移除该照片',
    postcardStamp: '微光溪谷 · {season} 第 {day} 天',
    sketchCommissionTag: '索拉今日写生委托',
    hidePrompt: '收起',
    showPrompt: '写生委托',
    checkZone: '区域：{zone}',
    checkLighting: '天时：{window}',
    checkFramingPoint: '景致构图对准',
    checkFramingZoom: '焦距不超过 16',
    completedStarsBadge: '已达成 {stars}★',
    commissionRewardHint: '基础酬金 {gold}g，索拉好感 +25',
    commissionToast: '索拉写生委托达成 {stars}★！收获 {gold} g 与索拉好感 +{friendship}',
    commissionUpgradeToast: '构图更上一层（{stars}★）！追加酬金 +{gold} g',
  },
  restBench: {
    advanceBtn: '小憩 +2 小时（+20 体力）',
    standBtn: '起身离开',
    tooLateBtn: '已近午夜（无法继续小憩）',
    hint: '按 Esc / WASD 起身 · Q/E 旋转视角',
    moodDawn: '晨曦微露',
    moodMorning: '清晨日光',
    moodAfternoon: '暖阳午后',
    moodGoldenHour: '金色黄昏',
    moodDusk: '暮色微澜',
    moodNight: '星夜提灯',
  },
  heartEvents: {
    tierLabel: '{hearts} 心事件',
    memoryReplayBadge: '往日回忆重温',
    narratorLabel: '溪谷纪事',
    choicePromptLabel: '你的回应',
    continueHint: '点击或按空格继续',
    revealHint: '点击或按空格显示全文',
    finishHint: '点击或按空格查看纪念',
    closeBtn: '收好回忆',
    completedTitle: '心之事件完成',
    replayCompletedTitle: '回忆重温完毕',
    friendshipGained: '好感度提升',
    keepsakeReceived: '获赠纪念礼物',
    recipeUnlocked: '领悟料理配方',
    replayNoDuplicateNote: '本次为回忆重温，配方与纪念礼物已在此前珍藏。',
    completedToast: '心意相通！领悟料理配方「{recipe}」',
    recipes: {
      sunlit_berry_tart: '暖阳浆果挞',
      blossom_nectar_tea: '花露蜜茶',
      hearth_pumpkin_stew: '炉火金瓜浓汤',
      golden_forge_feast: '金炉炙烤盛宴',
      river_trout_medley: '溪畔鳟鱼杂烩',
      twilight_koi_sashimi: '暮光锦鲤刺身',
      windmill_honey_loaf: '风车蜜香面包',
      starlight_solstice_cake: '星光冬至蛋糕',
    },
    events: {
      mina_2: {
        title: '种子箱里的春信',
        location: '溪畔广场 · 米娜的杂货铺',
        summary: '与米娜一同整理发芽的郁金香球根，倾听她守护乡间种子库的烦恼与期待。',
        beat1: '黄昏将近，杂货铺檐下的铜铃还随着晚风轻轻作响，柜台后却堆满了贴着褪色纸签的木盒。',
        beat2: '「哎呀，吓我一跳！抱歉让你看到柜台这么乱……我正在清点奶奶留下的老品种郁金香球根。」',
        beat3: '「这几年很少有人专门种花，有些纸袋连墨水都淡了。真怕这么娇气的球根，在抽屉里睡过头。」',
        beat4: '「幸好你把农庄重新唤醒了！每次看见你捧回饱满的收成，我都觉得土地又开始呼吸啦。」',
        choicePrompt: '看着米娜略显局促却满怀热忱的眼神，你想对她说些什么？',
        choice0Label: '「只要你想试种，我的农田随时为你留出一块向阳地。」',
        choice0Response: '「真的吗？那太好啦！在真正的阳光和微风里长大，花朵一定比画册上更明亮。」',
        choice1Label: '「把名字写进新的木牌吧，我会把每一种花都认真栽下来。」',
        choice1Response: '「哇，主意真棒！一株株亲手做记号的话，整座溪谷都会变成一本活植物志呢。」',
        closing: '「这两包郁金香种子送给你当纪念，烤点心时我也总爱配暖阳浆果挞，配方一起记下吧！」',
      },
      mina_4: {
        title: '压花手账与蜜香午茶',
        location: '溪畔广场 · 暖阳花圃',
        summary: '米娜翻开珍藏的溪谷植物压花手账，邀你共饮她祖母传下的花露蜜茶。',
        beat1: '午后的喷泉水声清脆，米娜在花圃石凳上摊开一本亚麻布面的厚手账，纸页间飘出淡淡苺果香。',
        beat2: '「等你很久啦！今天风正好，我想给你看看我从十岁开始收集的『溪谷第一朵春花』标本。」',
        beat3: '「你看这一页，是今年才重新夹进去的，就在你修好田垄那天采的。以前我总觉得自己在守着空荡荡的花园……」',
        beat4: '「现在不一样了。每一季的果酱、茶香和泥土气息，都因为有你一起照料而变得热热闹闹的。」',
        choicePrompt: '阳光落在米娜微红的脸颊与散发花香的茶杯上，你决定如何回应？',
        choice0Label: '「能和你一起看遍溪谷四季的花开，也是我最期待的事。」',
        choice0Response: '「嘿嘿，那往后每个季节的第一朵花，我们都要一起写进手账里哦！」',
        choice1Label: '「因为有你一直细心守着这些种子，溪谷才留住了春天呀。」',
        choice1Response: '「听你这么说，以前一个人熬夜分装种子的疲惫一下子全都飞走啦……谢谢你。」',
        closing: '「这罐星级草莓酱是我清晨刚熬好的，花露蜜茶的泡法也交给你啦，累了就来广场歇歇脚吧！」',
      },
      bram_2: {
        title: '炉火余温与金瓜汤',
        location: '溪畔广场 · 布拉姆铁匠铺',
        summary: '夜色降临后，布拉姆在逐渐冷却的铁砧旁为你盛上一碗带着炉火香气的浓汤。',
        beat1: '锻造炉的火光暗成温柔的橘红色，铁砧上还留着几道新打磨的犁铧痕，空气里却意外飘着烤南瓜的甜香。',
        beat2: '「嗯？这么晚还没回农舍啊。别站门口吹风，锅里刚好炖着热汤，拿木勺自己盛一碗。」',
        beat3: '「别笑话大老粗会煮东西！当年南边石桥塌了以后，我总在夜里把碎裂的铆钉拿出来一遍遍重敲，顺手就在炭火边吊锅汤暖胃。」',
        choicePrompt: '炉火映着布拉姆粗糙却稳重的手掌，你接过温热的陶碗后怎么说？',
        choice0Label: '「这碗汤和你的手艺一样踏实，有你在，农具和石桥都让人安心。」',
        choice0Response: '「哈哈！算你有眼光！好铁得经得住千锤百炼，好邻里也是一样，往后工具卷刃尽管找我。」',
        choice1Label: '「以后别一个人熬夜敲铁啦，收工后来农庄搭伙吃饭吧。」',
        choice1Response: '「……哼，行啊。你小子种出来的家伙那么水灵，我倒真想尝尝新收成煮出来的汤。」',
        closing: '「这几块耐烧的好炭你拿去添熔炉，顺便把炉火金瓜浓汤的做法也学去，夜里干活暖和！」',
      },
      bram_4: {
        title: '桥畔铸金与安宁之锤',
        location: '微光农庄 · 南侧石桥畔',
        summary: '布拉姆站在夕阳下的桥边，向你展示那块凝结心血的金锭与属于和平岁月的盛宴手艺。',
        beat1: '夕阳把溪水染成熔金，布拉姆靠在桥栏边，手里反复摩挲着一块刚冷锻定型的纯金锭。',
        beat2: '「以前年轻的时候，我总以为铁匠的本事就是打造最硬的镐头、凿穿最厚的岩层。」',
        beat3: '「可每次站在桥头看见你家烟囱冒起白烟、鸡舍那边传来嘎嘎的叫声，我才琢磨明白——」',
        beat4: '「原来锤子敲得越响，其实越是为了守住大伙儿安安稳稳围坐吃饭的那点烟火气啊。」',
        choicePrompt: '晚风吹过桥灯的暖光，你想对这位老练的匠师说些什么？',
        choice0Label: '「每一盏桥灯、每一把金农具里，都藏着你的这份心意。」',
        choice0Response: '「哈哈，被你看穿了！既然这样，往后这山谷里所有风光的大工程，咱们都一起扛下来！」',
        choice1Label: '「等下一场庆典，换我掌勺，用你的铁锅做一顿真正的炉火盛宴！」',
        choice1Response: '「说定了！我把压箱底的金炉炙烤盛宴秘方写给你，到时候可不准偷工减料！」',
        closing: '「这块金锭留给你当镇宅礼，拿去做件趁手的宝贝吧，农夫！」',
      },
      sora_2: {
        title: '未干的水彩与河畔蓝莓',
        location: '微风河岸 · 写生画架旁',
        summary: '索拉在河雾中为你调出天空的蓝，讲述停下流浪脚步、重新拾起画笔的原因。',
        beat1: '微风河岸的薄雾还没散尽，画架旁的玻璃罐里浸着几支细毛笔，水面倒映着淡青色的天光。',
        beat2: '「嘘……先别走太近，那道涟漪再过三秒就会把岸边柳影揉开。……好，定格在心里了。」',
        beat3: '「说来好笑，我背着画箱走过七八座海港和山城，却整整两年没画完过一张整幅油彩，总觉得风景留不住。」',
        beat4: '「直到有天看见你在田里挥着水壶、鱼儿从我浮漂下晃过去，我突然明白，慢慢等一季花开也是画画呀。」',
        choicePrompt: '索拉摘下一小把洗净的蓝莓递给你，你会怎么回答？',
        choice0Label: '「溪谷的四季一直都在，你的画布随时可以慢慢填满。」',
        choice0Response: '「……嗯，你说话总是这么让人松一口气。有你在附近忙活，连空白画纸都不觉得刺眼了。」',
        choice1Label: '「下一幅画能不能把我的农庄和溪流也画进角落里？」',
        choice1Response: '「哈，我早就在草稿纸边上偷画过好几笔啦！不过下次要请你正经当一次前景主角。」',
        closing: '「这两颗甜蓝莓分你尝尝，顺便记住溪畔鳟鱼杂烩的炖法——画累了喝一口，比松节油提神多了！」',
      },
      sora_4: {
        title: '暮色栈桥与雨滴锦鲤',
        location: '微风河岸 · 木栈钓鱼台',
        summary: '暮色四合之际，一条珍稀的雨滴锦鲤跃出水面，见证索拉完成珍藏多年的画卷。',
        beat1: '暮紫色的晚霞铺满河湾，木栈道尽头只立着两根鱼竿，水面静得能听见苇草摩挲的沙沙声。',
        beat2: '「你来得正好。你看那圈波纹——我等这条『雨滴锦鲤』现身，已经守了整整三个季节。」',
        beat3: '「以前我总以为漂泊才能看到世上最美的色彩，可现在站在同一座木桥上，每天的波光却从不重样。」',
        beat4: '「哗啦——！快看！银蓝色的背鳍闪过晚霞了！……天哪，真被我等到了，还被我画进了最后一笔！」',
        choicePrompt: '看着索拉眼底映出的水光与难掩的惊喜，你轻轻开口：',
        choice0Label: '「这幅画完成的时候，真想第一个裱起来挂在农舍墙上。」',
        choice0Response: '「哈哈，那就这么说定了！等颜料彻底干透，我亲手给你送过去当镇屋之画。」',
        choice1Label: '「最亮的色彩其实一直就在你愿意停下来看的地方。」',
        choice1Response: '「……是啊。谢谢你陪我等到这一刻，让微风河岸变成了我真正想留下的『家』。」',
        closing: '「这条星级雨滴锦鲤和暮光锦鲤刺身的手艺都送给你！只有真正懂水声的人，才配尝到这份鲜甜。」',
      },
      oren_2: {
        title: '旧图纸与风车麦香',
        location: '微光农庄 · 山顶风车坡',
        summary: '奥伦爷爷展开泛黄的风车齿轮图纸，回忆溪谷麦香四溢的往昔，并传授蜂蜜烤面包秘方。',
        beat1: '山坡上的风比院子里清亮许多，奥伦爷爷坐在石头旁，用镇纸压平一卷边角卷起的羊皮纸图纸。',
        beat2: '「哈哈，小家伙也来坡上吹风啦？来看看这几张我年轻时画的磨盘齿轮图，线条还算利落吧？」',
        beat3: '「那时候只要风车帆叶转起来，整条山谷都能闻见新磨金麦面粉混着野花蜜烤面包的暖香呢。」',
        choicePrompt: '奥伦爷爷笑着拍了拍身边空出的草坡，你坐下来后对他说：',
        choice0Label: '「总有一天，会让您的风车重新转响，飘满整座溪谷的麦香。」',
        choice0Response: '「好孩子，有你这句话，老头子这双老腿感觉还能再爬三趟钟楼！咱们一步一步慢慢来。」',
        choice1Label: '「爷爷，您能不能也教教我当年烤蜜香面包的诀窍？」',
        choice1Response: '「哎呀，那可问对人了！面团发酵时得听着风声揉，等会儿我就一笔一画写给你！」',
        closing: '「这两袋细磨手工面粉先拿去用，风车蜜香面包的配方我也一并交给你啦！」',
      },
      oren_4: {
        title: '檀木匣里的四季守望',
        location: '溪畔广场 · 暖光喷泉旁',
        summary: '奥伦爷爷打开世代相传的檀木纪念匣，把溪谷的灯火记忆与冬至盛宴配方托付给你。',
        beat1: '夜风温和地拂过广场喷泉，奥伦爷爷腿上放着一只磨得发亮的深色檀木匣，铜扣在灯光下泛着柔光。',
        beat2: '「孩子，这只匣子里收着历代农庄主人寄回来的节日灯签——春天的花瓣、秋收的麦穗，全都整整齐齐码在里头。」',
        beat3: '「刚给你写迎新信那晚，我其实悄悄担心过，这么安静的一座老山谷，留不留得住年轻人的心。」',
        beat4: '「可如今看着你与米娜、布拉姆、索拉相处得像一家人，连古老的风声和灯火都又热闹起来……我真是老怀安慰啊。」',
        choicePrompt: '接过老人递来的旧灯签，你郑重地对奥伦爷爷说：',
        choice0Label: '「微光溪谷早就不只是农庄，更是我最舍不得离开的家。」',
        choice0Response: '「呵呵……听你叫这里一声『家』，比什么金银奖章都让老头子开心啊！」',
        choice1Label: '「请放心交给我吧，我会带着大家的故事把下一代灯火传下去。」',
        choice1Response: '「真是可靠又温柔的好孩子啊。历代溪谷守望者的名字里，往后也有你浓墨重彩的一笔了。」',
        closing: '「这枚星级金鸡蛋和星光冬至蛋糕的秘方都托付给你了，愿你在这里岁岁长暖、四时丰登。」',
      },
    },
  },
  cavern: {
    title: '微光洞窟',
    floorBadge: '第 {floor} 层',
    hudPill: '微光洞窟 · 第 {floor} 层 · {stratum}',
    ladderUp: '返回采石场地面',
    ladderDown: '深入下一层石梯',
    elevator: '矿井升降梯',
    elevatorTitle: '微光洞窟升降梯',
    elevatorSubtitle: '搭乘升降梯直达已解锁矿层，或返回采石场崖口',
    elevatorFloorBtn: '前往第 {floor} 层 · {stratum}',
    elevatorCurrent: '当前所在层',
    elevatorLocked: '尚未抵达',
    elevatorSurfaceBtn: '返回采石场地面',
    strata: {
      amber_moss: '琥珀苔藓层',
      cobalt_crystal: '钴蓝水晶层',
      glimmer_heart: '星辉秘脉',
    },
    minerals: {
      amber_moss: '石料 · 煤炭 · 铜矿石 · 晶洞原石',
      cobalt_crystal: '铜矿石 · 金矿石 · 丰富晶洞',
      glimmer_heart: '微光水晶 · 金矿石 · 深层晶洞',
    },
  },
  touch: {
    padLabel: '虚拟摇杆',
    primary: '使用',
    interact: '交互',
    gift: '赠礼',
    rotateLeft: '左转视角',
    rotateRight: '右转视角',
  },
  mastery: {
    hallTitle: '微光溪谷 · 大师殿堂',
    hallSubtitle: '攀登第二年及往后的六大精通巅峰，每领悟一柱即获永久 +10 体力上限、+3% 全谷物价加成与溪谷嘉奖。',
    yearBadge: '第 {year} 年',
    claimedProgress: '已领悟支柱：{claimed} / {total}',
    activeBlessingsLabel: '已激活永久祝福',
    staminaBonusChip: '+{stamina} 体力上限',
    sellBonusChip: '+{percent}% 全谷售价',
    grandMasterTitle: '微光大宗师',
    grandMasterSubtitle: '六大支柱圆满贯通！农舍奖杯架顶已加冕金光璀璨的「微光溪谷大师皇冠」。',
    claimBtn: '领取精通祝福',
    claimedBadge: '已领悟',
    inProgressBadge: '修行中',
    grantPreview: '领悟赏赐：+10 体力上限 · +3% 售价 · 500g',
    grandGrantPreview: '大宗师加冕：+10 体力上限 · +3% 售价 · 2000g · 3D 金冠',
    pillarClaimedToast: '领悟「{pillar}」！体力上限永久提升至 {maxStamina}',
    grandMasterClaimedToast: '加冕「微光大宗师」！六大支柱圆满，农舍奖杯架已献上金色大师皇冠！',
    notReadyToast: '该精通支柱的修行条件尚未全部达成',
    statsSummary: '累计收获作物 {crops} · 累计钓起鱼获 {fish} · 累计出货与售卖 {gold} g',
    pillars: {
      farming: {
        title: '农耕宗师',
        desc: '集齐四季耕作图鉴并积累丰沛收获',
        criteria: '作物图鉴 {c0}/{t0} · ★作物 {c1}/{t1} · 收获作物 {c2}/{t2}',
      },
      fishing: {
        title: '垂钓宗师',
        desc: '走遍溪畔石桥与深潭钓起全鱼种',
        criteria: '鱼类图鉴 {c0}/{t0} · ★品质鱼 {c1}/{t1}',
      },
      community: {
        title: '溪谷之心',
        desc: '与四位邻里缔结深厚羁绊与完整回忆',
        criteria: '4♥ 以上邻里 {c0}/{t0} · 心之事件 {c1}/{t1}',
      },
      culinary: {
        title: '暖炉大厨',
        desc: '在农舍厨房烹制溪谷全部十五道佳肴',
        criteria: '已烹制农家佳肴 {c0}/{t0}',
      },
      cavern: {
        title: '深渊探灯者',
        desc: '深入微光洞窟第 10 层并发掘秘境瑰宝',
        criteria: '最深矿层 {c0}/{t0} · 秘境矿晶 {c1}/{t1}',
      },
      ranching: {
        title: '牧野大师',
        desc: '建成鸡舍与畜棚并产齐四大牧场珍品',
        criteria: '农舍畜舍 {c0}/{t0} · 四大牧场珍品 {c1}/{t1}',
      },
    },
  },
  curioDisplay: {
    title: '奥伦的奇物陈列架',
    subtitle: '收录 11:00 后浮现的 8 件溪谷奇物与 6 页飘落旧信笺',
    archivistBadge: '溪谷博物学家',
    shelvesHeading: '溪谷奇物展柜',
    milestonesHeading: '里程碑嘉奖',
    notesHeading: '溪谷旧信笺',
    unknownName: '???',
    unknownHint: '11:00 后使用锄头或靠近奇物点发掘即可解锁记录',
    donatedBadge: '已陈列',
    donateBtn: '陈列奇物',
    needSpecimen: '尚未持有',
    milestoneClaimed: '已达成',
    unknownNoteTitle: '遗落的字迹 · ???',
    unknownNoteHint: '多留意 11:00 后出现在各区域的奇物点与河岸浮木，说不定就夹在其中',
    lore: {
      old_brass_coin: '一枚边缘磨出温润包浆的旧溪谷铜币，背面铸着老水车的齿轮纹样。',
      painted_glaze_shard: '白瓷底上勾着靛蓝藤纹的旧罐残片，釉色在日照下依然清亮。',
      sea_tumbled_glass: '被溪水日复一日冲刷成哑光碧绿色的玻璃片，捏在手里凉丝丝的。',
      pine_resin_amber: '琥珀色的古松脂凝块，透光看去里面封着半片细小针叶。',
      fossilized_fern: '青灰岩页里拓印着清晰的古老蕨叶脉络，是采石场未开凿前的见证。',
      sun_bleached_shell: '晒得雪白光滑的小河贝，纹理细密，听起来像还留着水声。',
      millstone_fragment: '刻着放射状磨槽的花岗岩残块，正是当年山顶风车第一代石磨的旧料。',
      starlight_prism: '遇雨水洗净泥土后格外璀璨的多面晶棱，举在灯下会折出淡金虹光。',
    },
    milestones: {
      m2: { title: '2/8 初立展柜', reward: '+150g · 郁金香球茎 ×3' },
      m4: { title: '4/8 渐成体系', reward: '+300g · 永久 +10 体力上限' },
      m6: { title: '6/8 谷史初明', reward: '+500g · 萤火灯瓶 ×2' },
      m8: { title: '8/8 溪谷博物', reward: '+1000g · 永久 +15 体力上限 · 溪谷博物学家徽章' },
    },
    notes: {
      bram_bridge_blueprint: {
        title: '折角石桥测绘图',
        body: '「南桥主拱石得选用采石场最结实的花岗岩，等哪天有年轻人愿意帮手，一天就能把跨河石拱砌回来。」',
        author: '布拉姆的旧笔记',
      },
      oren_windmill_sails: {
        title: '山顶风车帆布账单',
        body: '「四面亚麻帆布缝好了两道双线，风吹起来正好带起山腰的金麦香味。哪天转不动了，记得先看木轴插销。」',
        author: '奥伦爷爷的账页',
      },
      sora_dusk_arrival: {
        title: '沾颜料的写生便签',
        body: '「刚踏进溪谷那晚天蓝得像没干透的水粉，水面上点起火光的那一刻，我就知道画架该留在这里了。」',
        author: '索拉的速写夹',
      },
      mina_plaza_flowerbeds: {
        title: '广场花坛育苗便条',
        body: '「郁金香球茎怕积水，得混进两铲河沙再埋土里；等春天第一场暖风一吹，整座喷泉边都会亮起来。」',
        author: '米娜的园艺本',
      },
      first_lantern_night: {
        title: '第一盏天灯的回执',
        body: '「当年全村人凑在一起糊纸架、点松油，只盼着明年收成好、风车转得稳，每个晚归的人都看得见灯火。」',
        author: '泛黄节庆记录',
      },
      river_glass_story: {
        title: '溪畔玻璃瓶简信',
        body: '「听老人讲，把碎瓷与玻璃丢进下游石滩，过上十年溪水就会替它磨平棱角，连遗憾也会变温柔。」',
        author: '无名溪畔字条',
      },
    },
  },
  album: {
    title: '溪谷风物相册',
    subtitle: '珍藏微光溪谷的四季光影明信片，完成索拉每日写生委托赢取酬金',
    countLabel: '已收藏 {count} / {max} 张',
    commissionTitle: '索拉今日写生委托',
    commissionDoneBadge: '已达成 {stars}★',
    commissionPendingBadge: '待取景',
    openPhotoModeBtn: '进入摄影模式 (P)',
    readLetterBtn: '翻阅来信与天气预报',
    emptyTitle: '相册暂未留下照片',
    emptyDesc: '按下 P 键随时进入摄影模式，框选心仪景致并按下快门即可保存到这里！',
    scenicTag: '溪谷随拍',
    commissionTag: '写生委托',
    deleteBtn: '移出相册',
    yearDayMeta: '第 {year} 年 {season} 第 {day} 天',
  },
  sketches: {
    allDayRain: '全天雨景',
    prompts: {
      morning_homestead_garden: {
        title: '清晨农庄菜园',
        hint: '晨光 06:00 至 09:30 前往微光农庄院前菜地取景',
      },
      farmhouse_porch_golden: {
        title: '金色木屋门廊',
        hint: '黄金时刻 16:30 至 19:30 面向微光农庄木屋门廊拍照',
      },
      brookside_fountain_dusk: {
        title: '暮色广场喷泉',
        hint: '黄金时刻 16:30 至 19:30 在溪畔广场对准石雕喷泉',
      },
      lantern_village_square: {
        title: '华灯初上小镇广场',
        hint: '灯火夜色 19:30 至 23:30 在溪畔广场用 16 倍以内焦距取景',
      },
      riverbank_pier_reflection: {
        title: '微风钓台水影',
        hint: '微风天气的午后 11:00 至 16:30 前往微风河岸木质钓台',
      },
      sora_riverside_easel: {
        title: '索拉的河畔画架',
        hint: '午后 12:00 至 18:00 在微风河岸对准北侧写生画架',
      },
      raindrops_cobblestones: {
        title: '雨落青石广场',
        hint: '雨天随时在溪畔广场拉近镜头（焦距不超过 16）拍下青石雨色',
      },
      restored_windmill_silhouette: {
        title: '重转的风车剪影',
        hint: '黄金时刻 16:30 至 19:30 仰望微光农庄西北山顶风车',
      },
      quarry_waterfall_mist: {
        title: '幽林飞瀑水雾',
        hint: '午后 11:00 至 16:30 在幽林采石场对准东北飞瀑深潭',
      },
      homestead_pond_firefly_night: {
        title: '夜萤微光池畔',
        hint: '灯火夜色 19:30 至 23:30 在微光农庄东侧池塘边取景',
      },
      cozy_chickens_coop: {
        title: '鸡舍晨间圆绒球',
        hint: '清晨 07:00 至 12:00 在微光农庄西坡鸡舍前拍下小鸡时光',
      },
      lantern_shrine_twilight: {
        title: '灯龛暮光微澜',
        hint: '暮色 16:30 至 20:00 在幽林采石场高台对准古老微光灯龛',
      },
    },
  },
  companionship: {
    buttons: {
      mina: '与米娜一起照料广场花圃',
      bram: '在桥畔和布拉姆暮色闲谈',
      sora: '陪索拉共赏河畔暮色',
      oren: '帮奥伦爷爷点亮晚间路灯',
    },
    dialogue: {
      mina: '傍晚给花坛浇过水后，花瓣上的露珠在灯下亮晶晶的。送你一缕花神的好运微风，愿明天的收成也带着星光！',
      bram_sunny: '站在桥栏边吹会儿晚风，肩上的煤灰都散干净了。我看天边晚霞干净得很，明天会是个大晴天，正适合抡起农具痛快干活！',
      bram_breezy: '听见山谷里的晚风了吗？明天会有清爽的微风拂过溪谷，干重活时顺着风势省点力气。',
      bram_rainy: '桥下溪水涨了半寸，远山云脚也低。我看明天多半要落细雨，田里的活儿正好让老天爷替你浇透！',
      bram_snowfall: '晚风里已经带着霜气喽。我看明天多半要飘轻雪，出门干活记得穿暖些，省着点体力！',
      sora_sketch_hint: '暮色把水波染成温柔的紫金色啦。对了，我今天写生本上留了「{prompt}」（{zone}），按 P 拍给我看吧！傍晚水面安静，抛竿也会更顺手哦。',
      sora_sketch_done: '今天收到的那张写生照片我越看越喜欢，画笔都轻快了不少。暮色水面静悄悄的，想挥一杆随时坐下来吧。',
      oren: '你瞧，一盏盏路灯点亮的时候，整座溪谷就像披上了暖融融的绒毯。收好这份晚风祝福，夜里走起路来也轻快些！',
    },
    completedToast: '与{npc}共度暮光时刻（+{friendship} 好感，+{stamina} 体力，获得{buff}）',
  },
};
