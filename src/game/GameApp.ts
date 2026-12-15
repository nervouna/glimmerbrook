import { fieldTarget } from '../sim/fieldHint';
import { GardenPlayer } from '../audio/GardenPlayer';
import { DEFAULT_APPEARANCE } from '../content/appearance';
import { applyAppearance, canWear, hasGuestBond } from '../sim/appearance';
import { changePlan, contribute, finishEnsemble, nearbyProject, projectAvailable, projectStory } from '../sim/projects';
import { setupBrookside } from './projectPreset';
import { isGardenScore, saveFavorite } from '../sim/gardenScore';
import { openScore, runScore, type ScoreCommand, type ScoreView } from './ScoreStudio';
import { GuestVoice } from '../audio/GuestVoice';
import { GUEST_IDS, GUESTS } from '../content/guests';
import { canGreet, type GuestVisit } from '../sim/guests';
import { beginCall, playCall, type GuestCommand, type GuestView } from './GuestCall';
import { setupGuestGarden, setupScoreGarden } from './guestPreset';
import { COOKING_RECIPES } from '../content/cooking';
import { getCritterDef, getEligibleCritters } from '../content/critters';
import { CROP_LIST, type CropId, getCropDef } from '../content/crops';
import {
  FESTIVAL_DAY,
  FESTIVAL_START_MINUTE,
  type FestivalId,
  getFestivalForSeason,
} from '../content/festivals';
import { FISH_LIST } from '../content/fish';
import { HEART_EVENT_LIST, getHeartEventById } from '../content/heartEvents';
import { getItemDef, isEdibleItem } from '../content/items';
import { MASTERY_PILLARS, MASTERY_PILLAR_IDS } from '../content/mastery';
import { NPCS, NPC_IDS } from '../content/npcs';
import { getSketchPromptDef } from '../content/sketches';
import { FARMHOUSE_ENTRY_X, FARMHOUSE_ENTRY_Y } from '../content/zones/farmhouse';
import { HOMESTEAD_SPAWN_X, HOMESTEAD_SPAWN_Y } from '../content/zones/homestead';
import { CAVERN_SPAWN_X, CAVERN_SPAWN_Y } from '../content/zones/cavern';
import { QUARRY_SPAWN_X, QUARRY_SPAWN_Y } from '../content/zones/quarry';
import { RIVERBANK_SPAWN_X, RIVERBANK_SPAWN_Y } from '../content/zones/riverbank';
import { SQUARE_SPAWN_X, SQUARE_SPAWN_Y } from '../content/zones/square';
import { type Locale, translateKey } from '../i18n';
import { DEFAULT_CAMERA_WORLD_HEIGHT } from '../render/CameraRig';
import { SceneManager } from '../render/SceneManager';
import {
  COOP_NEST_BOX_TILE,
  COOP_TROUGH_TILE,
  addChickenToCoop,
  addHayToTrough,
  buildCoop,
  collectNestEggs,
  petChicken,
} from '../sim/animals';
import {
  BARN_CRATE_TILE,
  BARN_TROUGH_TILE,
  addBarnAnimal,
  addHayToBarnTrough,
  buildBarn,
  collectBarnGoods,
  commissionBarn,
  petBarnAnimal,
} from '../sim/barn';
import {
  CAVERN_MAX_FLOOR,
  crackGeode,
  enterCavernFloor,
} from '../sim/cavern';
import {
  isDuskCompanionshipAvailable,
  performDuskCompanionship,
} from '../sim/companionship';
import {
  applyBuffFromItem,
  cookRecipe,
  getBuffMoveSpeedMultiplier,
  pruneExpiredBuffs,
} from '../sim/cooking';
import {
  type WorldCritterInstance,
  attemptCatchCritter,
  getCritterTimeWindow,
  spawnCrittersForZone,
  stepCritters,
} from '../sim/critters';
import {
  PATH_SPEED_MULTIPLIER,
  craftRecipe,
  depositToChest,
  interactPlaceableAt,
  isMachinePlaceableId,
  isPlayerOnSpeedPath,
  placeCraftableOnTile,
  quickStackToChest,
  setChestColorTag,
  withdrawFromChest,
} from '../sim/crafting';
import {
  donateCurioToDisplay,
  excavateDigSpot,
  refreshTimedWorldDiscoveries,
} from '../sim/curios';
import {
  addToShippingBin,
  computeShippingSummary,
  sleepAndAdvanceDay,
  triggerPassOutIfNeeded,
} from '../sim/economy';
import type { SimActionResult, SimEvent } from '../sim/events';
import { applyRichCompost, harvestCropOnTile, plantSeedOnTile } from '../sim/farming';
import {
  type FestivalParticipationResult,
  completeBlossomPicnicMinigame,
  completeFireflyDerbyMinigame,
  completeLanternNightMinigame,
  getActiveFestival,
  getActiveFestivalInZone,
  hasParticipatedInFestival,
  participateBlossomPicnic,
  releaseWinterWishLantern,
  submitFireflyDerbyFish,
  submitHarvestTastingEntry,
  submitHarvestTastingPlatter,
} from '../sim/festivals';
import {
  type FishingSessionState,
  beginFishingCharge,
  cancelFishing,
  completeFishingCatchNow,
  createFishingState,
  dismissFishingResult,
  getFishingCatchBarHeight,
  hookBitingFish,
  releaseFishingCast,
  setFishingReelInput,
  stepFishing,
} from '../sim/fishing';
import {
  type AccessibilitySettings,
  DEFAULT_ACCESSIBILITY_SETTINGS,
  normalizeAccessibilitySettings,
} from '../sim/accessibility';
import { pickupForageOnTile } from '../sim/foraging';
import { gardenProgress } from '../sim/garden';
import {
  createInitialWorldState,
  ensureZone,
  getActiveZone,
  getTile,
  isInBounds,
  usePortal,
} from '../sim/grid';
import {
  completeHeartEvent,
  getNextAvailableHeartEvent,
} from '../sim/heartEvents';
import {
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  addItemToInventory,
  createStarterInventory,
  eatSelectedItem,
  getSelectedItem,
  recordItemDiscovery,
  rotateInventoryRows,
  selectHotbarSlot,
  sortInventoryByCategory,
} from '../sim/inventory';
import { claimMasteryPillar } from '../sim/mastery';
import {
  getNpcHearts,
  giftSelectedItemToNpc,
  resolveNpcDialogue,
  syncNpcsToScheduleImmediate,
  talkToNpc,
  updateNpcsForTime,
} from '../sim/npc';
import {
  acceptBulletinRequest,
  completeBulletinRequest,
  getCompletableRequestForNpc,
} from '../sim/quests';
import { REST_BENCH_ADVANCE_MINUTES, restOnBench } from '../sim/rest';
import {
  collectWindmillOutput,
  completeRestorationStage,
  depositWheatToWindmill,
  offerToShrine,
} from '../sim/restoration';
import {
  buyFromMinaStore,
  commissionToolUpgrade,
  sellInventoryItemToStore,
} from '../sim/shop';
import {
  deletePhotoAlbumEntry,
  ensureDailySketch,
  evaluatePhotoCapture,
} from '../sim/sketches';
import {
  type BarnAnimalSpecies,
  type Direction,
  type NpcExpression,
  type NpcId,
  type Quality,
  type Season,
  type ShrinePillarId,
  type ToolTier,
  type UpgradeableTool,
  type Weather,
  type WorldState,
  type ZoneId,
  type ZoneLayoutProp,
  type ZonePortal,
  type ZoneState,
  createInitialBarnState,
  createInitialCoopState,
  createInitialShrineOfferingsState,
  createInitialWindmillState,
} from '../sim/state';
import {
  DAYS_PER_SEASON,
  LATE_NIGHT_URGENT_MINUTE,
  LATE_NIGHT_WARN_MINUTE,
  MINUTES_PER_DAY,
  advanceClock,
  createCalendarState,
  getCrossedLateNightWarning,
  shouldConfirmBedSleep,
} from '../sim/time';
import { getCrossedStaminaWarning } from '../sim/stamina';
import {
  estimateToolActionStaminaCost,
  getFacingTile,
  getToolFootprint,
  isWithinToolReach,
  refillWateringCan,
  useToolOnFootprint,
} from '../sim/tools';
import { GardenStudio, type GardenCommand } from './GardenStudio';
import { GamepadController } from './GamepadController';
import { pickFieldTarget, type PointerTarget } from './pointerTarget';
import { type GardenPointerAction, type HoveredTileResult, InputController } from './InputController';
import { getPrimaryHoldRepeatInterval } from './holdRepeat';
import { PersistenceDriver, SAVE_SLOT_IDS, type SaveSlotId, type SaveSlotSummary } from './Persistence';
import { QAHarness } from './QAHarness';
import { computeHoverTileInRange, movePlayerWithCollision } from './collision';
import { type CameraYawIndex, QA_PRESETS, type QAPresetName, parseQAQueryParams } from './qaConfig';
import {
  createExhaustionGuardState,
  evaluateExhaustionGuard,
  resetExhaustionGuard,
} from './staminaGuard';
import {
  MAX_SIM_DT_SEC,
  WALLPAPER_FOCUS,
  type WallpaperConfig,
  type WallpaperScene,
  advanceWallpaperCalendar,
  computeWallpaperFrameDelta,
  resolveWallpaperConfig,
  resolveWallpaperScene,
} from './wallpaperConfig';
import { stagePostcard } from '../render/postcardScene';
import {
  type ActiveHeartEventState,
  type ChestModalTarget,
  type ContextualPromptState,
  type DialogueSnapshot,
  type ProjectCommand,
  type FestivalAudioCue,
  type JournalTabKind,
  type ShopModalKind,
  type ToastTone,
  gameStore,
  ledgerSummary,
} from './store';

type ContextualTarget =
  | { kind: 'project'; key: string }
  | { kind: 'guest'; visit: GuestVisit }
  | { kind: 'npc'; npcId: NpcId }
  | { kind: 'festival_stand'; festivalId: FestivalId; promptKey: string }
  | { kind: 'chicken'; chickenId: string; name: string }
  | { kind: 'coop_nest' }
  | { kind: 'coop_trough' }
  | { kind: 'barn_animal'; animalId: string; species: BarnAnimalSpecies; name: string }
  | { kind: 'barn_crate' }
  | { kind: 'barn_trough' }
  | { kind: 'harvest'; x: number; y: number; cropId: string }
  | { kind: 'forage'; x: number; y: number; itemId: string }
  | { kind: 'dig_spot'; x: number; y: number; spotKind: 'sparkle_soil' | 'driftwood' }
  | { kind: 'placeable'; x: number; y: number; placeableId: string }
  | { kind: 'portal'; portal: ZonePortal }
  | { kind: 'prop'; prop: ZoneLayoutProp }
  | { kind: 'water'; x: number; y: number };

const AOE_CHARGE_COPPER_SEC = 0.32;
const AOE_CHARGE_GOLD_SEC = 0.62;

function facingToYawRad(facing: Direction): number {
  switch (facing) {
    case 'east':
      return Math.PI * 0.5;
    case 'north':
      return Math.PI;
    case 'west':
      return Math.PI * 1.5;
    default:
      return 0;
  }
}

function distanceToBox(px: number, pz: number, x: number, y: number, w: number, h: number): number {
  const cx = Math.max(x, Math.min(px, x + w));
  const cz = Math.max(y, Math.min(pz, y + h));
  return Math.hypot(px - cx, pz - cz);
}

function getZoneSpawn(zoneId: ZoneId): { x: number; y: number; facing: Direction } {
  switch (zoneId) {
    case 'farmhouse':
      return { x: FARMHOUSE_ENTRY_X, y: FARMHOUSE_ENTRY_Y, facing: 'north' };
    case 'square':
      return { x: SQUARE_SPAWN_X, y: SQUARE_SPAWN_Y, facing: 'north' };
    case 'riverbank':
      return { x: RIVERBANK_SPAWN_X, y: RIVERBANK_SPAWN_Y, facing: 'east' };
    case 'quarry':
      return { x: QUARRY_SPAWN_X, y: QUARRY_SPAWN_Y, facing: 'south' };
    case 'cavern':
      return { x: CAVERN_SPAWN_X, y: CAVERN_SPAWN_Y, facing: 'north' };
    case 'homestead':
    default:
      return { x: HOMESTEAD_SPAWN_X, y: HOMESTEAD_SPAWN_Y, facing: 'south' };
  }
}

function isInteractivePropKind(kind: ZoneLayoutProp['kind']): boolean {
  return (
    kind === 'shipping_bin' ||
    kind === 'stone_well' ||
    kind === 'workbench' ||
    kind === 'coop_pad' ||
    kind === 'barn_pad' ||
    kind === 'windmill_ruin' ||
    kind === 'broken_bridge' ||
    kind === 'farmhouse_bed' ||
    kind === 'farmhouse_desk' ||
    kind === 'farmhouse_fireplace' ||
    kind === 'farmhouse_kitchen' ||
    kind === 'farmhouse_trophy_shelf' ||
    kind === 'stone_fountain' ||
    kind === 'mina_store' ||
    kind === 'bram_smithy' ||
    kind === 'bulletin_board' ||
    kind === 'sora_easel' ||
    kind === 'glimmer_shrine' ||
    kind === 'cavern_entrance' ||
    kind === 'cavern_ladder_up' ||
    kind === 'cavern_ladder_down' ||
    kind === 'cavern_elevator' ||
    kind === 'rest_bench' ||
    kind === 'signpost' ||
    kind === 'curio_display'
  );
}

const HOMESTEAD_WALLPAPER_PLAYER = { x: 18.5, z: 7.5 } as const;
const WALLPAPER_BED_CROPS: Record<
  Exclude<Season, 'winter'>,
  readonly [CropId, CropId, CropId, CropId]
> = {
  spring: ['tulip', 'strawberry', 'turnip', 'potato'],
  summer: ['sunburst_melon', 'blueberry', 'sweet_corn', 'golden_wheat'],
  autumn: ['golden_pumpkin', 'cranberry', 'sweet_yam', 'golden_wheat'],
};

export class GameApp {
  world: WorldState;
  readonly sceneManager: SceneManager;
  readonly inputController: InputController;
  readonly gamepadController: GamepadController;
  readonly qaHarness: QAHarness;
  readonly persistence: PersistenceDriver;

  private readonly container: HTMLElement;
  private readonly appRootElement: HTMLElement | null;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly qaActive: boolean;
  private readonly qaTelemetryBadge: boolean;
  private readonly wallpaperConfig: WallpaperConfig | null;
  private wallpaperScene: WallpaperScene | null = null;

  private playerX: number;
  private playerZ: number;
  private paused = false;
  private titleScreenOpen = false;
  private arrivalLetterOpen = false;
  private photoModeOpen = false;
  private guest: GuestView | null = null;
  private readonly guestVoice: GuestVoice;
  private readonly scorePlayer: GardenPlayer;
  private garden: GardenStudio | null = null;
  private gardenTargetPinned = false;
  private savedPrePhotoZoom = DEFAULT_CAMERA_WORLD_HEIGHT;
  private restingBench: {
    propId: string;
    zoneId: ZoneId;
    labelKey: string;
    seatX: number;
    seatZ: number;
    savedZoom: number;
  } | null = null;
  private pauseModalOpen = false;
  private worldMapOpen = false;
  private bulletinOpen = false;
  private shopModal: ShopModalKind | null = null;
  private journalOpen = false;
  private journalTab: JournalTabKind = 'inventory';
  private chestModal: ChestModalTarget | null = null;
  private restorationModalStage: 1 | 2 | 3 | 4 | null = null;
  private cavernElevatorOpen = false;
  private lastCrackedGeodeSeq = 0;
  private windmillModalOpen = false;
  private kitchenModalOpen = false;
  private curioDisplayModalOpen = false;
  private celebrationOpen = false;
  private festivalModalOpen = false;
  private activeHeartEvent: ActiveHeartEventState | null = null;
  private activeDialogue: DialogueSnapshot | null = null;
  private dialogueOpenedAtMs = 0;
  private dayEndLedgerOpen = false;
  private sleepConfirmOpen = false;
  private pendingWakeUpgrade: { tool: UpgradeableTool; targetTier: ToolTier } | null = null;
  private pendingWakeFestival: { season: Season; festivalId: string } | null = null;
  private toolChargeState: {
    active: boolean;
    elapsed: number;
    toolKind: 'hoe' | 'watering_can';
    tier: ToolTier;
    targetX: number;
    targetY: number;
    exhaustionOverrideConfirmed?: boolean;
  } | null = null;
  private primaryHoldRepeat: {
    source: 'pointer' | 'keyboard';
    slotIndex: number;
    itemId: string;
    cooldown: number;
  } | null = null;
  private readonly exhaustionGuard = createExhaustionGuardState();
  private activeSaveSlot: SaveSlotId = 'slot-1';
  private zonePortalCooldown = 0;
  private bridgeToastCooldown = 0;
  private rafId: number | null = null;
  private lastTimestampMs: number | null = null;
  private lastStoreTelemetrySyncMs = 0;
  private toastTimerId: number | null = null;
  private toastSeq = 0;
  private fishingState: FishingSessionState = createFishingState();
  private zoneCritters: WorldCritterInstance[] = [];
  private lastCritterSpawnSignature = '';
  private crittersWindowSpawned = false;
  private reelTickTimer = 0;
  private lateNightWarnState = { totalDay: 0, warned: false, urgent: false };
  private accessibility: AccessibilitySettings = { ...DEFAULT_ACCESSIBILITY_SETTINGS };
  private disposed = false;

  constructor(container: HTMLElement, seed = 1024) {
    this.container = container;
    this.appRootElement =
      (container.closest('[data-testid="glimmer-app"]') as HTMLElement | null) ?? container;
    this.world = createInitialWorldState(seed);
    this.playerX = this.world.player.subX ?? this.world.player.x + 0.5;
    this.playerZ = this.world.player.subY ?? this.world.player.y + 0.5;

    this.persistence = new PersistenceDriver();
    this.accessibility = this.persistence.loadAccessibilitySettings();
    this.wallpaperConfig = resolveWallpaperConfig(window.location.search);
    this.sceneManager = new SceneManager(
      container,
      this.world,
      this.wallpaperConfig
        ? {
            logicalHeight: this.wallpaperConfig.logicalHeight,
            maxWorldHeight: this.wallpaperConfig.worldHeight,
          }
        : {},
    );
    this.guestVoice = new GuestVoice(this.sceneManager.audioEngine);
    this.scorePlayer = new GardenPlayer(this.sceneManager.audioEngine, this.sceneManager.musicSequencer);
    document.addEventListener('visibilitychange', this.onScoreVisibility);
    this.inputController = new InputController(
      this.sceneManager.domElement,
      this.sceneManager.cameraRig,
      {
        isPaused: () => this.isGameplayPaused(),
        isGuestOpen: () => this.guest !== null,
        onGuestCommand: (command) => {
          if (this.guest) this.handleGuestCommand(this.guest, command);
        },
        isScoreOpen: () => !!this.garden?.score,
        isGuideOpen: () => this.garden?.guide === true,
        isGardenOpen: () => this.garden !== null,
        onGardenCommand: (command) => this.handleGardenCommand(command),
        onGardenPointer: (action) => this.handleGardenPointer(action),
        isTitleScreenOpen: () => this.titleScreenOpen,
        isArrivalLetterOpen: () => this.arrivalLetterOpen,
        isPhotoModeOpen: () => this.photoModeOpen,
        isDialogueOpen: () =>
          this.activeDialogue !== null &&
          this.activeHeartEvent === null &&
          !this.pauseModalOpen &&
          !this.worldMapOpen &&
          !this.dayEndLedgerOpen,
        onPrimaryAction: (shiftHeld, source) => this.handlePrimaryAction(source, false, shiftHeld),
        onPrimaryRelease: () => this.handlePrimaryRelease(),
        onPointerInteract: () => {
          const target = this.pickMouseTarget();
          if (!target) return false;
          if (target.inRange) this.handleSecondaryInteract(false, target);
          else this.showToast('field.closer', undefined, this.pointerLabel(target));
          return true;
        },
        onSecondaryInteract: (shiftHeld) => this.handleSecondaryInteract(shiftHeld),
        onGiftNpc: () => this.handleGiftNpc(),
        onDialogueAdvance: () => this.handleDialogueAdvance(),
        onDismissArrivalLetter: () => this.dismissArrivalLetter(),
        onCycleView: () => this.cycleView(),
        onTogglePhotoMode: () => this.togglePhotoMode(),
        onSelectSlot: (slotIndex) => this.selectHotbarSlot(slotIndex),
        onCycleSlot: (delta) => this.cycleHotbarSlot(delta),
        onCycleHotbarRow: (direction) => this.cycleHotbarRow(direction),
        onToggleMute: () => this.toggleMute(),
        onTogglePause: () => this.togglePauseModal(),
        onToggleWorldMap: () => this.toggleWorldMap(),
        onToggleJournal: (tab) => this.toggleJournal(tab),
      },
    );
    this.gamepadController = new GamepadController({
      onMoveVector: (x, y, isStrolling) =>
        this.inputController.setVirtualMoveVector(x, y, isStrolling),
      onPrimaryDown: () => this.inputController.triggerVirtualPrimaryDown(),
      onPrimaryUp: () => this.inputController.triggerVirtualPrimaryUp(),
      onSecondaryInteract: () => this.inputController.triggerVirtualSecondary(),
      onCancelOrSecondary: () => this.handleGamepadBButton(),
      onGift: () => this.inputController.triggerVirtualGift(),
      onCycleSlot: (delta) => this.cycleHotbarSlot(delta),
      onRotateCCW: () => {
        if (!this.isGameplayPaused() || this.photoModeOpen) {
          this.sceneManager.cameraRig.rotateCCW();
        }
      },
      onRotateCW: () => {
        if (!this.isGameplayPaused() || this.photoModeOpen) {
          this.sceneManager.cameraRig.rotateCW();
        }
      },
      onTogglePause: () => this.togglePauseModal(),
      onToggleWorldMap: () => this.toggleWorldMap(),
      onConnectionChange: (connected, name) =>
        gameStore.getState().setGamepadStatus(connected, name),
    });

    this.qaHarness = new QAHarness({
      setTime: (minuteOfDay) => this.setTime(minuteOfDay),
      setSeason: (season, day) => this.setSeason(season, day),
      setWeather: (weather) => this.setWeather(weather),
      setCameraYaw: (index) => this.setCameraYaw(index),
      setPlayerPosition: (x, z) => this.setPlayerPosition(x, z),
      setPaused: (paused) => this.setPaused(paused),
      stepFrames: (n) => this.stepFrames(n),
      setHudVisible: (visible) => gameStore.getState().setHudVisible(visible),
      setStamina: (value, triggerWarnings) => this.setStamina(value, triggerWarnings),
      setLocale: (locale) => gameStore.getState().setLocale(locale),
      applyPreset: (name) => this.applyPreset(name),
      triggerSleep: (passedOut) => this.triggerSleep(passedOut),
      enterZone: (zoneId) => this.enterZone(zoneId),
      saveToSlot: (slotId) => this.saveToSlot(slotId),
      loadFromSlot: (slotId) => this.loadFromSlot(slotId),
      startFishingDemo: () => this.startFishingDemo(),
      completeFishingCatch: (perfect) => this.completeFishingCatch(perfect),
      openNpcDialogue: (npcId, expr) => this.openNpcDialogue(npcId, expr),
      openHeartEvent: (eventId, isReplay) => this.startHeartEvent(eventId, isReplay),
      openBulletin: () => this.openBulletin(),
      openShop: (shopId) => this.openShop(shopId),
      openJournal: (tab) => this.openJournal(tab),
      setRestorationStage: (stage) => this.setRestorationStage(stage),
      openWindmill: () => this.openWindmillModal(),
      openKitchen: () => this.openKitchenModal(),
      openShrine: () => this.openRestorationModal(4),
      openFestivalModal: () => this.openFestivalModal(),
      openTitleDiorama: () => this.openTitleDiorama(),
      togglePhotoMode: () => this.togglePhotoMode(),
      openArrivalLetter: () => this.openArrivalLetter(false),
      exportSaveJson: () => this.exportSaveJsonString(),
      importSaveJson: (rawJson) => this.importSaveJsonToActiveSlot(rawJson),
      setAccessibilitySettings: (patch) => this.updateAccessibilitySettings(patch, false),
      getTelemetryBase: () => this.getTelemetryBase(),
    });

    this.registerStoreActions();
    this.syncAudioToStore();
    this.applyAccessibilitySettings(this.accessibility, false);
    this.refreshZoneCritters(true);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    } else {
      this.resizeObserver = null;
      window.addEventListener('resize', this.handleResize);
    }

    const parsedQA = parseQAQueryParams(window.location.search);
    this.qaActive = parsedQA.enabled;
    this.qaTelemetryBadge = parsedQA.enabled && parsedQA.telemetry === true;

    if (this.qaActive) {
      this.qaHarness.applyUrlParams(window.location.search);
    } else if (this.wallpaperConfig) {
      this.enterWallpaperMode(this.wallpaperConfig);
    } else {
      this.openTitleDiorama(false);
      void this.bootNormalTitlePersistence();
    }

    this.resetLateNightWarnState();
    this.renderSingleFrame(0);
    this.startLoop();
  }

  isGameplayPaused(): boolean {
    return this.paused || this.garden !== null || this.hasBlockingOverlay();
  }

  private hasBlockingOverlay(exceptJournal = false): boolean {
    return (
      this.guest !== null ||
      this.wallpaperConfig !== null ||
      this.titleScreenOpen ||
      this.arrivalLetterOpen ||
      this.photoModeOpen ||
      this.pauseModalOpen ||
      this.worldMapOpen ||
      this.bulletinOpen ||
      this.shopModal !== null ||
      (this.journalOpen && !exceptJournal) ||
      this.chestModal !== null ||
      this.restorationModalStage !== null ||
      this.cavernElevatorOpen ||
      this.windmillModalOpen ||
      this.kitchenModalOpen ||
      this.curioDisplayModalOpen ||
      this.celebrationOpen ||
      this.festivalModalOpen ||
      this.activeHeartEvent !== null ||
      this.activeDialogue !== null ||
      this.dayEndLedgerOpen ||
      this.sleepConfirmOpen ||
      this.sceneManager.isTransitioning()
    );
  }

  private openGuest(visit: GuestVisit): void {
    if (!canGreet(this.world, visit)) return;
    this.toolChargeState = null;
    this.primaryHoldRepeat = null;
    this.guest = beginCall(this.world, visit);
    this.inputController.clearHeldKeys();
    resetExhaustionGuard(this.exhaustionGuard);
    this.guestVoice.play(GUESTS[visit.id].call);
    gameStore.setState({ guest: this.guest });
    this.syncStore(null);
  }

  private handleGuestCommand(view: GuestView, command: GuestCommand): void {
    if (view !== this.guest) return;
    if (command === 'close' || !canGreet(this.world, view.visit)) {
      this.closeWildsong();
      this.syncStore(null);
      return;
    }
    if (command === 'concert') {
      if (!view.opening || !view.greeted) return;
      this.closeWildsong();
      this.handleGardenCommand('toggle');
      if (!this.garden) return;
      this.garden.openingConcert = true;
      const score = openScore(this.world);
      const duet = runScore(this.world, score, { voice: 'hare' }, this.scorePlayer);
      this.garden.score = runScore(this.world, duet, 'concert', this.scorePlayer);
      this.syncGarden();
      return;
    }
    const next = { ...view };
    const result = playCall(this.world, next, command, this.guestVoice);
    this.guest = next;
    gameStore.setState({ guest: next });
    if (result) this.applySimResult(result);
  }

  private closeWildsong(): void {
    this.guestVoice.stop();
    if (this.guest) {
      this.guest = null;
      this.inputController.clearHeldKeys();
      gameStore.setState({ guest: null });
    }
    this.closeGarden();
  }

  private handleGardenPointer(action: GardenPointerAction): void {
    if (!this.garden || this.garden.guide || this.garden.score) return;
    if (this.garden.invitation) return;
    if (action === 'hover' && this.gardenTargetPinned) return;
    const zone = this.world.zones.homestead;
    const hit = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
    const x = hit?.x ?? -1;
    const y = hit?.y ?? -1;
    const previous = gameStore.getState().garden;
    const moved = x !== previous?.x || y !== previous.y;
    if (action === 'touch') {
      this.gardenTargetPinned = false;
      const selection = previous?.selection;
      if (moved || x !== selection?.x || y !== selection.y) this.handleGardenCommand({ x, y });
      return;
    }
    if (moved) this.handleGardenCommand({ x, y, hover: action === 'hover' });
    if (action === 'pin' && hit) {
      this.gardenTargetPinned = moved || !this.gardenTargetPinned;
      if (getTile(zone, x, y)?.placeable?.garden) this.handleGardenCommand('sample');
    }
    if (action === 'place' && hit) {
      this.gardenTargetPinned = false;
      this.handleGardenCommand('place');
    }
  }

  private handleGardenCommand(command: GardenCommand): void {
    const rig = this.sceneManager.cameraRig;
    if (command === 'toggle') {
      if (this.garden) {
        this.closeWildsong();
        this.sceneManager.foleySynth.playUiClick();
        this.syncStore(null);
        return;
      }
      if (this.hasBlockingOverlay() || this.restingBench || this.fishingState.phase !== 'idle' ||
          this.world.activeZone !== 'homestead') return;
      this.guestVoice.stop();
      this.garden = new GardenStudio(this.world, rig.azimuthIndex, rig.targetWorldHeight);
      this.toolChargeState = null;
      this.primaryHoldRepeat = null;
      this.inputController.clearHeldKeys();
      resetExhaustionGuard(this.exhaustionGuard);
      void this.sceneManager.audioEngine.unlock();
      this.sceneManager.foleySynth.playUiClick();
      this.syncStore(null);
    } else if (this.garden) {
      if (command === 'score' && !this.garden.guide) {
        if (this.garden.score?.mode === 'concert') {
          this.stopScore();
          return;
        }
        this.scorePlayer.stop();
        this.inputController.clearHeldKeys();
        this.garden.score = this.garden.score ? null : openScore(this.world);
        this.syncGarden();
        return;
      }
      if (this.garden.score) return;
      if (this.garden.guide) {
        this.guestVoice.stop();
        if (typeof command === 'object' && 'listen' in command) {
          if (this.world.guests.records[command.listen]?.trust) {
            this.guestVoice.play(GUESTS[command.listen].call);
          }
          return;
        }
        if (command !== 'guide' && !(typeof command === 'object' && 'locate' in command)) return;
      }
      if (command === 'ccw') rig.rotateCCW();
      if (command === 'cw') rig.rotateCW();
      const guided = this.garden.invitation;
      const result = this.garden.run(this.world, command, rig.azimuthIndex);
      if (result?.changed) {
        this.sceneManager.handleSimEvents(result.events, this.world);
        this.sceneManager.foleySynth.playPlaceablePlace();
        if (guided && result.events.some((event) => event.type === 'GUEST_ARRIVED')) {
          this.closeGarden();
          this.guestVoice.play(GUESTS.hare.call);
          this.syncStore(null);
          return;
        }
      } else if (typeof command !== 'object' || !('x' in command)) {
        this.sceneManager.foleySynth.playUiClick();
      }
    }
    this.syncGarden();
  }

  private readonly onScoreVisibility = (): void => {
    if (document.hidden) this.stopScore();
  };

  private stopScore(curtainCall = false): void {
    this.scorePlayer.stop();
    if (!this.garden?.score?.mode) return;
    if (this.garden.openingConcert) {
      this.closeWildsong();
      this.syncStore(null);
      return;
    }
    this.garden.score = { ...this.garden.score, mode: null, step: -1, curtainCall };
    this.syncGarden();
  }

  private async handleScoreCommand(view: ScoreView, command: ScoreCommand): Promise<void> {
    const garden = this.garden;
    if (garden?.score !== view || view.saving || this.paused || document.hidden) return;
    if (garden.openingConcert && command === 'stop') {
      this.stopScore();
      return;
    }
    void this.sceneManager.audioEngine.unlock();
    const next = runScore(this.world, view, command, this.scorePlayer);
    garden.score = next;
    this.syncGarden();
    if (!next.saving) return;

    const world = this.world;
    const slot = this.activeSaveSlot;
    this.syncPlayerPositionToWorld();
    const snapshot = { ...world, gardenScore: next.draft };
    const saved = isGardenScore(world, next.draft) &&
      (await this.persistence.saveSlot(slot, snapshot, { isMidDay: true })).ok;
    if (this.disposed || this.world !== world || this.activeSaveSlot !== slot) return;
    if (saved) {
      const change = saveFavorite(world, next.draft);
      this.sceneManager.handleSimEvents(change.events, world);
    }
    if (this.garden === garden && garden.score === next) {
      garden.score = {
        ...next, saving: false, failed: !saved, hasFavorite: !!world.gardenScore,
        source: saved ? 'favorite' : next.source,
      };
      this.syncGarden();
    }
    const slots = await this.persistence.listSlots();
    if (!this.disposed && this.world === world) gameStore.getState().setSaveSlots(slots);
  }

  private updateScore(dt: number): void {
    const view = this.garden?.score;
    if (!view || !this.garden) return;
    const pulse = this.scorePlayer.update(dt);
    if (!view.mode) return;
    if (!pulse) {
      if (view.mode === 'concert') {
        const result = finishEnsemble(this.world, view.parts);
        if (result.changed) this.sceneManager.handleSimEvents(result.events, this.world);
      }
      this.stopScore(view.mode === 'concert' && view.parts.length === NPC_IDS.length);
    } else if (pulse.step !== view.step) {
      if (this.garden.openingConcert && view.step < 8 && pulse.step >= 8) {
        this.guestVoice.play(GUESTS.wren.call);
      }
      this.garden.score = { ...view, step: pulse.step };
      const garden = gameStore.getState().garden;
      if (garden) gameStore.setState({ garden: { ...garden, score: this.garden.score } });
    }
  }

  private syncGarden(): void {
    if (!this.garden) return;
    const garden = this.garden.snapshot(this.world);
    gameStore.setState({ garden });
    this.sceneManager.setGardenPreview(this.world, garden, this.accessibility.reducedMotion);
  }

  private closeGarden(): void {
    if (!this.garden) return;
    this.scorePlayer.stop();
    const { savedZoom, savedYaw } = this.garden;
    this.garden = null;
    this.gardenTargetPinned = false;
    this.inputController.clearHeldKeys();
    this.sceneManager.setGardenPreview(this.world, null);
    this.sceneManager.cameraRig.setAzimuthIndex(savedYaw, true);
    this.sceneManager.cameraRig.setZoom(savedZoom, true);
    this.sceneManager.snapCameraToPlayer(this.world, this.playerX, this.playerZ);
    gameStore.setState({ garden: null });
  }

  private isClockPaused(): boolean {
    return this.isGameplayPaused() || this.fishingState.phase === 'caught';
  }

  setTime(minuteOfDay: number): void {
    const clamped = Math.max(0, Math.min(MINUTES_PER_DAY, minuteOfDay));
    this.world.calendar = createCalendarState(
      this.world.calendar.year,
      this.world.calendar.season,
      this.world.calendar.day,
      clamped,
    );
    this.resetLateNightWarnState();
    syncNpcsToScheduleImmediate(this.world);
    const discoveryEvents = refreshTimedWorldDiscoveries(this.world);
    if (discoveryEvents.length > 0) {
      this.sceneManager.handleSimEvents(discoveryEvents, this.world);
    }
    this.sceneManager.syncZoneState(this.world);
    this.syncGarden();
    this.refreshZoneCritters(true);
    this.renderSingleFrame(0);
  }

  private syncGuestDate(): void {
    const { totalDay } = this.world.calendar;
    const { records, today } = this.world.guests;
    if (today.some((visit) => records[visit.id]?.lastVisit !== totalDay)) this.world.guests.today = [];
    for (const id of GUEST_IDS) {
      const record = records[id];
      if (record && record.lastVisit > totalDay) delete records[id];
    }
    const favorite = this.world.gardenScore;
    if (favorite?.voice && !records[favorite.voice]) {
      saveFavorite(this.world, { ...favorite, voice: null });
    }
  }

  private reconcileWardrobeAfterTimeJump(): void {
    const look = this.world.player.appearance;
    if (look.hat !== 'songbird' || hasGuestBond(this.world)) return;
    const change = applyAppearance(this.world, { ...look, hat: DEFAULT_APPEARANCE.hat });
    this.sceneManager.handleSimEvents(change.events, this.world);
  }

  setSeason(season: Season, day?: number): void {
    const targetDay =
      day !== undefined
        ? Math.max(1, Math.min(DAYS_PER_SEASON, Math.round(day)))
        : this.world.calendar.day;
    if (season !== this.world.calendar.season || targetDay !== this.world.calendar.day) {
      this.closeWildsong();
    }
    this.world.calendar = createCalendarState(
      this.world.calendar.year,
      season,
      targetDay,
      this.world.calendar.minuteOfDay,
    );
    this.syncGuestDate();
    this.reconcileWardrobeAfterTimeJump();
    syncNpcsToScheduleImmediate(this.world);
    this.sceneManager.syncSeasonAndWeather(season, this.world.weather);
    this.syncGarden();
    this.refreshZoneCritters(true);
    this.renderSingleFrame(0);
  }

  setWeather(weather: Weather): void {
    this.world.weather = weather;
    syncNpcsToScheduleImmediate(this.world);
    this.sceneManager.syncSeasonAndWeather(this.world.calendar.season, weather);
    this.refreshZoneCritters(true);
    this.renderSingleFrame(0);
  }

  setCameraYaw(index: CameraYawIndex): void {
    const wrapped = (((index % 4) + 4) % 4) as CameraYawIndex;
    this.sceneManager.cameraRig.setAzimuthIndex(wrapped, true);
    this.syncGarden();
    this.renderSingleFrame(0);
  }

  setPlayerPosition(x: number, z: number): void {
    if (this.guest) this.closeWildsong();
    const zone = getActiveZone(this.world);
    const safeX = Math.max(0.3, Math.min(zone.width - 0.3, x));
    const safeZ = Math.max(0.3, Math.min(zone.height - 0.3, z));
    this.playerX = safeX;
    this.playerZ = safeZ;
    this.world.player.x = Math.floor(safeX);
    this.world.player.y = Math.floor(safeZ);
    this.world.player.subX = safeX;
    this.world.player.subY = safeZ;
    this.sceneManager.snapCameraToPlayer(this.world, safeX, safeZ);
    this.syncGarden();
    this.renderSingleFrame(0);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.stopScore();
      if (this.guest) this.closeWildsong();
      this.guestVoice.stop();
      this.primaryHoldRepeat = null;
      this.inputController.clearHeldKeys();
    }
    gameStore.getState().setPaused(paused || this.pauseModalOpen || this.worldMapOpen || this.dayEndLedgerOpen);
    this.syncStore(null);
  }

  setLocale(locale: Locale): void {
    gameStore.getState().setLocale(locale);
  }

  setStamina(value: number, triggerWarnings = false): void {
    const prev = this.world.player.stamina;
    const max = Math.max(0, this.world.player.maxStamina);
    const safeValue = Number.isFinite(value) ? value : prev;
    const next = Math.max(0, Math.min(max, safeValue));
    this.world.player.stamina = next;
    resetExhaustionGuard(this.exhaustionGuard);
    if (triggerWarnings) {
      this.checkStaminaWarningTransition(prev, next);
    }
    this.renderSingleFrame(0);
  }

  enterZone(zoneId: ZoneId): void {
    this.closeWildsong();
    if (this.restingBench !== null) {
      this.exitRestBench(false, true);
    }
    const prevZone = this.world.activeZone;
    this.primaryHoldRepeat = null;
    this.fishingState = createFishingState();
    this.sceneManager.fishingFX.clear();
    if (zoneId === 'cavern') {
      enterCavernFloor(this.world, this.world.cavern.currentFloor || 1);
    } else {
      ensureZone(this.world, zoneId);
      this.world.activeZone = zoneId;
      refreshTimedWorldDiscoveries(this.world);
    }
    if (prevZone !== zoneId) {
      delete this.world.morningNoteKey;
      gameStore.getState().setMorningNoteKey(null);
    }
    const spawn = getZoneSpawn(zoneId);
    this.playerX = spawn.x + 0.5;
    this.playerZ = spawn.y + 0.5;
    this.world.player.x = spawn.x;
    this.world.player.y = spawn.y;
    this.world.player.subX = this.playerX;
    this.world.player.subY = this.playerZ;
    this.world.player.facing = spawn.facing;
    this.zonePortalCooldown = 0.5;
    this.syncBrokenBridgeWalkability();
    this.sceneManager.juiceFX.clear();
    this.sceneManager.characterRig.snapFacingYaw(facingToYawRad(this.world.player.facing));
    this.sceneManager.syncZoneState(this.world);
    this.refreshZoneCritters(true);
    this.syncAudioEnvironment();
    this.sceneManager.snapCameraToPlayer(this.world, this.playerX, this.playerZ);
    this.renderSingleFrame(0);
  }

  triggerSleep(passedOut = false): void {
    this.fishingState = createFishingState();
    this.sceneManager.fishingFX.clear();
    this.syncPlayerPositionToWorld();
    const res = sleepAndAdvanceDay(this.world, passedOut);
    this.openDayEndFromEvents(res.events, passedOut);
    this.renderSingleFrame(0);
  }

  startFishingDemo(): void {
    this.applyPreset('fishing_demo');
  }

  completeFishingCatch(
    perfect = true,
  ): { fishId: string; quality: Quality; perfect: boolean } | null {
    this.syncPlayerPositionToWorld();
    const prevStamina = this.world.player.stamina;
    const res = completeFishingCatchNow(this.fishingState, this.world, perfect);
    this.applySimResult(res);
    this.checkStaminaWarningTransition(prevStamina, this.world.player.stamina);
    this.renderSingleFrame(0);
    if (!this.fishingState.caughtFishId) {
      return null;
    }
    return {
      fishId: this.fishingState.caughtFishId,
      quality: this.fishingState.caughtQuality,
      perfect: this.fishingState.caughtPerfect,
    };
  }

  async saveToSlot(slotId: SaveSlotId, isMidDay = true): Promise<boolean> {
    this.syncPlayerPositionToWorld();
    const world = this.world;
    const active = this.activeSaveSlot;
    let slots: SaveSlotSummary[] | null;
    try {
      const result = await this.persistence.saveSlot(slotId, world, { slotName: slotId, isMidDay });
      slots = result.ok ? await this.persistence.listSlots() : null;
    } catch {
      slots = null;
    }
    if (this.disposed || world !== this.world || active !== this.activeSaveSlot) return false;
    if (!slots) {
      const kind = isMidDay ? 'manual' : 'overnight';
      gameStore.setState({ saveFailure: { slotId, kind }, toast: null });
      return false;
    }
    if (active !== slotId) this.closeWildsong();
    this.activeSaveSlot = slotId;
    gameStore.getState().setSaveSlots(slots, slotId);
    this.showToast('pause.savedSuccess');
    return true;
  }

  async loadFromSlot(slotId: SaveSlotId): Promise<boolean> {
    const res = await this.persistence.loadSlot(slotId);
    if (this.disposed) return false;

    const slots = await this.persistence.listSlots();
    if (this.disposed) return false;

    if (!res.ok) {
      gameStore.getState().setSaveSlots(slots);
      this.showToast(res.reason === 'corrupt' ? 'toasts.corruptRecovery' : 'pause.emptySlot');
      return false;
    }

    this.activeSaveSlot = slotId;
    this.titleScreenOpen = false;
    this.arrivalLetterOpen = false;
    this.photoModeOpen = false;
    this.restingBench = null;
    this.sceneManager.setTitleScreenActive(false);
    this.sceneManager.setPhotoModeActive(false);
    this.sceneManager.cameraRig.setZoom(DEFAULT_CAMERA_WORLD_HEIGHT, true);
    resetExhaustionGuard(this.exhaustionGuard);
    this.applyLoadedWorld(res.saveData.world);
    this.pauseModalOpen = false;
    this.dayEndLedgerOpen = false;
    this.paused = false;
    gameStore.getState().setTitleScreenOpen(false);
    gameStore.getState().setArrivalLetterOpen(false);
    gameStore.getState().setPhotoMode(false, DEFAULT_CAMERA_WORLD_HEIGHT);
    gameStore.getState().setRestBench(false);
    gameStore.getState().setPauseModalOpen(false);
    gameStore.getState().setDayEndLedger(false, null, false);
    gameStore.getState().setPaused(false);
    gameStore.getState().setSaveSlots(slots, slotId);
    this.showToast('pause.loadedSuccess');
    this.renderSingleFrame(0);
    return true;
  }

  applyPreset(name: QAPresetName): void {
    const preset = QA_PRESETS[name];
    const previousStage = this.world.restorationStage;
    this.fishingState = createFishingState();
    this.toolChargeState = null;
    this.primaryHoldRepeat = null;
    resetExhaustionGuard(this.exhaustionGuard);
    this.sceneManager.fishingFX.clear();
    this.titleScreenOpen = false;
    this.arrivalLetterOpen = false;
    this.photoModeOpen = false;
    this.restingBench = null;
    this.sceneManager.setTitleScreenActive(false);
    this.sceneManager.setPhotoModeActive(false);
    this.sceneManager.cameraRig.setZoom(DEFAULT_CAMERA_WORLD_HEIGHT, true);
    this.pauseModalOpen = false;
    this.worldMapOpen = false;
    this.clearOverlayModals();
    this.dayEndLedgerOpen = false;
    gameStore.getState().setTitleScreenOpen(false);
    gameStore.getState().setArrivalLetterOpen(false);
    gameStore.getState().setPhotoMode(false, DEFAULT_CAMERA_WORLD_HEIGHT);
    gameStore.getState().setRestBench(false);
    gameStore.getState().setPauseModalOpen(false);
    gameStore.getState().setWorldMapOpen(false);
    gameStore.getState().setDayEndLedger(false, null, false);
    gameStore.getState().setMorningNoteKey(null);
    gameStore.getState().setToast(null);
    delete this.world.morningNoteKey;

    const wildsong = name === 'wildsong_garden' || name === 'wildsong_score' || name === 'brookside_projects';
    if (wildsong) this.world = createInitialWorldState(1024);
    const targetZone = preset.activeZone ?? 'homestead';
    this.world.calendar = createCalendarState(
      preset.year ?? this.world.calendar.year,
      preset.season,
      preset.day,
      preset.minuteOfDay,
    );
    this.syncGuestDate();
    this.reconcileWardrobeAfterTimeJump();
    this.world.weather = preset.weather;
    if (preset.restorationStage !== undefined) {
      this.world.restorationStage = preset.restorationStage;
    }
    if (name === 'brookside_projects') setupBrookside(this.world);
    if (name === 'wildsong_score') setupScoreGarden(this.world);
    if (name === 'wildsong_garden') setupGuestGarden(this.world);
    ensureZone(this.world, targetZone);
    this.world.activeZone = targetZone;
    syncNpcsToScheduleImmediate(this.world);
    this.syncBrokenBridgeWalkability();
    this.paused = preset.paused;
    this.resetLateNightWarnState();
    gameStore.getState().setPaused(preset.paused);

    if (wildsong) {
      this.world.player.facing = 'south';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    } else if (name === 'farming_showcase') {
      this.setupFarmingShowcaseWorld();
      this.world.player.facing = 'south';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    } else if (name === 'craft_coop_showcase') {
      this.setupCraftCoopShowcaseWorld();
      this.world.player.facing = 'west';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('west'));
    } else if (name === 'ranch_barn_showcase') {
      this.setupRanchBarnShowcaseWorld();
      this.world.player.facing = 'west';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('west'));
    } else if (name === 'winter_automation') {
      this.setupWinterAutomationShowcaseWorld();
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'shop_preview') {
      this.world.player.inventory = createStarterInventory();
      this.world.player.gold = 1850;
      addItemToInventory(this.world.player.inventory, 'copper_bar', 6, 0);
      addItemToInventory(this.world.player.inventory, 'turnip', 4, 1);
      addItemToInventory(this.world.player.inventory, 'strawberry_jam', 2, 0);
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'festival_spring') {
      this.world.participatedFestivals = [];
      this.world.player.inventory = createStarterInventory();
      this.world.player.stamina = 62;
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'festival_summer') {
      this.world.participatedFestivals = [];
      this.world.player.inventory = createStarterInventory();
      addItemToInventory(this.world.player.inventory, 'sun_perch', 1, 1);
      addItemToInventory(this.world.player.inventory, 'raindrop_koi', 1, 0);
      addItemToInventory(this.world.player.inventory, 'brook_minnow', 1, 0);
      this.world.player.facing = 'east';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('east'));
    } else if (name === 'festival_autumn') {
      this.world.participatedFestivals = [];
      this.world.player.inventory = createStarterInventory();
      addItemToInventory(this.world.player.inventory, 'golden_pumpkin', 1, 1);
      addItemToInventory(this.world.player.inventory, 'artisan_jam', 1, 0);
      addItemToInventory(this.world.player.inventory, 'turnip_broth', 1, 0);
      addItemToInventory(this.world.player.inventory, 'sweet_yam', 1, 0);
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'festival_winter') {
      this.world.participatedFestivals = [];
      this.world.player.inventory = createStarterInventory();
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'journal_crafting_preview') {
      this.world.player.inventory = createStarterInventory();
      this.world.player.gold = 1420;
      addItemToInventory(this.world.player.inventory, 'wood', 65, 0);
      addItemToInventory(this.world.player.inventory, 'stone', 55, 0);
      addItemToInventory(this.world.player.inventory, 'coal', 18, 0);
      addItemToInventory(this.world.player.inventory, 'copper_bar', 8, 0);
      addItemToInventory(this.world.player.inventory, 'gold_bar', 4, 0);
      addItemToInventory(this.world.player.inventory, 'fiber', 25, 0);
      this.world.player.facing = 'south';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    } else if (name === 'summer_homestead' || name === 'autumn_homestead') {
      this.setupSeasonalShowcaseWorld(preset.season);
      this.world.player.facing = 'south';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    } else if (name === 'farmhouse_interior') {
      this.world.restorationStage = 2;
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'ledger_preview') {
      const demoItems = [
        { itemId: 'turnip', count: 4, quality: 0 as const },
        { itemId: 'tulip', count: 2, quality: 1 as const },
        { itemId: 'strawberry', count: 3, quality: 1 as const },
        { itemId: 'potato', count: 3, quality: 0 as const },
      ];
      const summary = computeShippingSummary(demoItems, this.world.calendar.totalDay - 1 || 4);
      this.world.lastDaySummary = summary;
      this.world.player.gold += summary.totalGold;
      this.dayEndLedgerOpen = true;
      gameStore.getState().setDayEndLedger(true, summary, false);
    } else if (name === 'fishing_demo') {
      this.setupFishingDemoState(false);
    } else if (name === 'fishing_caught') {
      this.setupFishingDemoState(true);
    } else if (name === 'townsfolk_dialogue') {
      this.world.player.inventory = createStarterInventory();
      addItemToInventory(this.world.player.inventory, 'tulip', 2, 1);
      const tulipSlot = this.world.player.inventory.findIndex((s) => s?.itemId === 'tulip');
      if (tulipSlot >= 0 && tulipSlot < HOTBAR_SIZE) {
        selectHotbarSlot(this.world.player, tulipSlot);
      }
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'heart_event_preview') {
      this.world.npcs.mina.friendshipPoints = 220;
      this.world.seenHeartEvents = [];
      this.world.unlockedRecipes = [];
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'restoration_windmill') {
      this.world.restorationStage = 3;
      this.world.coop = createInitialCoopState();
      buildCoop(this.world, 'Pip', 'chick_starter');
      this.world.windmill = {
        queuedWheat: 3,
        readyFlour: 2,
        readyHay: 2,
        readyAtTotalDay: this.world.calendar.totalDay + 1,
      };
      this.world.shrineOfferings = createInitialShrineOfferingsState();
      this.world.player.inventory = createStarterInventory();
      this.world.player.gold = 2250;
      addItemToInventory(this.world.player.inventory, 'golden_wheat', 6, 0);
      addItemToInventory(this.world.player.inventory, 'artisan_flour', 2, 0);
      this.syncBrokenBridgeWalkability();
      this.world.player.facing = 'west';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('west'));
    } else if (name === 'restoration_finale') {
      this.world.restorationStage = 4;
      this.world.coop = createInitialCoopState();
      buildCoop(this.world, 'Pip', 'chick_starter');
      this.world.windmill = createInitialWindmillState();
      this.world.shrineOfferings = {
        artisan: true,
        fish: true,
        hearth: true,
        harvest: true,
      };
      this.syncBrokenBridgeWalkability();
      const gatherPositions: Record<NpcId, { x: number; y: number }> = {
        mina: { x: 18.2, y: 6.8 },
        bram: { x: 21.8, y: 6.8 },
        sora: { x: 18.6, y: 7.9 },
        oren: { x: 21.4, y: 7.9 },
      };
      for (const npcId of NPC_IDS) {
        const pos = gatherPositions[npcId];
        const npc = this.world.npcs[npcId];
        npc.zone = 'quarry';
        npc.x = pos.x;
        npc.y = pos.y;
        npc.targetX = pos.x;
        npc.targetY = pos.y;
        npc.facing = 'north';
      }
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'title_diorama') {
      this.world.arrivalLetterRead = false;
      this.world.player.facing = 'south';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    } else if (name === 'almanac_preview') {
      this.setupAlmanacPreviewWorld();
      this.world.player.facing = 'south';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    } else if (name === 'photo_mode_preview') {
      this.setupFarmingShowcaseWorld();
      this.world.player.facing = 'south';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    } else if (name === 'kitchen_preview') {
      this.world.restorationStage = 2;
      this.world.unlockedRecipes = [
        'sunlit_berry_tart',
        'hearth_pumpkin_stew',
        'river_trout_medley',
        'windmill_honey_loaf',
      ];
      this.world.cookedRecipes = ['turnip_broth'];
      this.world.activeBuffs = [];
      this.world.player.inventory = createStarterInventory();
      addItemToInventory(this.world.player.inventory, 'turnip', 4, 0);
      addItemToInventory(this.world.player.inventory, 'potato', 3, 0);
      addItemToInventory(this.world.player.inventory, 'egg', 4, 0);
      addItemToInventory(this.world.player.inventory, 'spring_berry', 3, 0);
      addItemToInventory(this.world.player.inventory, 'sweet_corn', 2, 0);
      addItemToInventory(this.world.player.inventory, 'artisan_flour', 4, 0);
      addItemToInventory(this.world.player.inventory, 'strawberry', 3, 0);
      addItemToInventory(this.world.player.inventory, 'golden_pumpkin', 2, 0);
      addItemToInventory(this.world.player.inventory, 'sweet_yam', 2, 0);
      addItemToInventory(this.world.player.inventory, 'rainbow_trout', 2, 0);
      addItemToInventory(this.world.player.inventory, 'sweet_mint', 2, 0);
      addItemToInventory(this.world.player.inventory, 'turnip_broth', 1, 0);
      applyBuffFromItem(this.world, 'turnip_broth');
      applyBuffFromItem(this.world, 'herb_omelette');
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'cavern_strata') {
      this.world.restorationStage = 1;
      enterCavernFloor(this.world, 8);
      this.world.cavern.unlockedElevatorFloors = [1, 4, 7];
      this.world.player.inventory = createStarterInventory();
      this.world.player.toolTiers.pickaxe = 2;
      this.world.player.gold = 950;
      addItemToInventory(this.world.player.inventory, 'geode', 3, 0);
      addItemToInventory(this.world.player.inventory, 'glimmer_crystal', 4, 0);
      addItemToInventory(this.world.player.inventory, 'coal', 4, 0);
      const cavernZone = this.world.zones.cavern!;
      const ladderSpot = getTile(cavernZone, 9, 10);
      if (ladderSpot?.obstacle) {
        delete ladderSpot.obstacle;
      }
      if (!this.world.cavern.ladderDownRevealed) {
        this.world.cavern.ladderDownRevealed = true;
        cavernZone.props.push({
          id: 'cavern_ladder_down',
          kind: 'cavern_ladder_down',
          x: 9,
          y: 10,
          width: 1,
          height: 1,
          walkable: false,
          labelKey: 'cavern.ladderDown',
        });
      }
      const crystalSpot = getTile(cavernZone, 8, 9);
      if (crystalSpot) {
        crystalSpot.obstacle = { kind: 'glimmer_crystal_ore', hp: 5 };
      }
      const geodeSpot = getTile(cavernZone, 7, 10);
      if (geodeSpot) {
        geodeSpot.obstacle = { kind: 'geode_node', hp: 4 };
      }
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    } else if (name === 'mastery_showcase') {
      this.setupMasteryShowcaseWorld();
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
    }

    const { used, capacity } = gardenProgress(this.world);
    if (used > capacity) {
      this.world.restorationStage = previousStage;
      this.syncBrokenBridgeWalkability();
    }
    this.sceneManager.syncSeasonAndWeather(preset.season, preset.weather);
    this.sceneManager.syncZoneState(this.world);
    this.sceneManager.cameraRig.setAzimuthIndex(preset.cameraYawIndex, true);
    this.setPlayerPosition(preset.playerPosition.x, preset.playerPosition.z);

    if (name === 'townsfolk_dialogue') {
      this.openNpcDialogue('mina', 'happy');
    } else if (name === 'heart_event_preview') {
      this.startHeartEvent('mina_2', false);
    } else if (name === 'shop_preview') {
      this.openShop('mina');
    } else if (name === 'journal_crafting_preview') {
      this.openJournal('crafting');
    } else if (name === 'restoration_finale') {
      this.openCelebration(false);
    } else if (name === 'title_diorama') {
      this.titleScreenOpen = true;
      gameStore.getState().setTitleScreenOpen(true);
      this.sceneManager.setTitleScreenActive(true);
      void this.refreshSlotList();
      this.renderSingleFrame(0);
    } else if (name === 'almanac_preview') {
      this.openJournal('almanac');
    } else if (name === 'photo_mode_preview') {
      this.enterPhotoMode(14.5, false);
    }
  }

  stepFrames(count: number): void {
    const steps = Math.max(1, Math.min(600, Math.round(count)));
    for (let i = 0; i < steps; i += 1) {
      this.stepSimulation(1 / 60);
    }
    this.syncQATelemetry(true);
  }

  dispose(): void {
    if (this.disposed) return;
    this.closeWildsong();
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.onScoreVisibility);
    this.scorePlayer.dispose();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
      this.toastTimerId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    gameStore.getState().setActions(null);
    if (this.qaActive) {
      (this.appRootElement ?? this.container).removeAttribute('data-qa-telemetry');
      gameStore.getState().setQATelemetry(false, null);
    }
    this.qaHarness.dispose();
    this.gamepadController.dispose();
    this.inputController.dispose();
    this.sceneManager.dispose();
  }

  private updateAccessibilitySettings(
    patch: Partial<AccessibilitySettings>,
    persist: boolean,
  ): void {
    const next = normalizeAccessibilitySettings({
      ...this.accessibility,
      ...patch,
    });
    this.applyAccessibilitySettings(next, persist);
  }

  private applyAccessibilitySettings(next: AccessibilitySettings, persist: boolean): void {
    this.accessibility = next;
    this.sceneManager.cameraRig.setShakeScale(next.reducedMotion ? 0 : 1);
    if (persist) {
      this.persistence.saveAccessibilitySettings(next);
    }
    gameStore.getState().setAccessibility(next);
    if (this.appRootElement) {
      this.appRootElement.setAttribute('data-font-scale', next.fontScale);
      this.appRootElement.setAttribute('data-high-contrast', next.highContrast ? 'true' : 'false');
      this.appRootElement.setAttribute('data-reduced-motion', next.reducedMotion ? 'true' : 'false');
    }
  }

  private handleGamepadBButton(): void {
    if (this.titleScreenOpen || this.dayEndLedgerOpen) {
      return;
    }
    if (this.arrivalLetterOpen) {
      this.dismissArrivalLetter();
      return;
    }
    if (this.photoModeOpen) {
      this.exitPhotoMode();
      return;
    }
    if (this.restingBench !== null) {
      this.exitRestBench();
      return;
    }
    const hasOpenModal =
      this.sleepConfirmOpen ||
      this.festivalModalOpen ||
      this.celebrationOpen ||
      this.windmillModalOpen ||
      this.cavernElevatorOpen ||
      this.kitchenModalOpen ||
      this.curioDisplayModalOpen ||
      this.restorationModalStage !== null ||
      this.activeHeartEvent !== null ||
      this.activeDialogue !== null ||
      this.shopModal !== null ||
      this.chestModal !== null ||
      this.journalOpen ||
      this.bulletinOpen ||
      this.worldMapOpen ||
      this.pauseModalOpen;
    if (hasOpenModal || this.fishingState.phase !== 'idle') {
      this.togglePauseModal();
      return;
    }
    this.inputController.triggerVirtualSecondary();
  }

  private registerStoreActions(): void {
    gameStore.getState().setActions({
      guestCommand: (view, command) => this.handleGuestCommand(view, command),
      cycleView: () => this.cycleView(),
      gardenCommand: (command) => this.handleGardenCommand(command),
      scoreCommand: (view, command) => this.handleScoreCommand(view, command),
      selectHotbarSlot: (slotIndex) => this.selectHotbarSlot(slotIndex),
      cycleHotbarRow: (direction = 1) => this.cycleHotbarRow(direction),
      togglePauseModal: () => this.togglePauseModal(),
      toggleWorldMap: () => this.toggleWorldMap(),
      closeWorldMap: () => this.closeWorldMap(),
      resumeGame: () => this.closePauseModal(),
      saveNow: () => {
        this.sceneManager.foleySynth.playUiClick();
        return this.saveToSlot(this.activeSaveSlot, true);
      },
      saveToSlot: (slotId) => {
        this.sceneManager.foleySynth.playUiClick();
        return this.saveToSlot(slotId, true);
      },
      loadFromSlot: async (slotId) => {
        this.sceneManager.foleySynth.playUiClick();
        await this.loadFromSlot(slotId);
      },
      beginNewDay: async () => {
        await this.confirmBeginNewDay();
      },
      confirmSleep: () => this.confirmSleep(),
      cancelSleep: () => this.cancelSleep(),
      dismissObjective: () => {
        this.sceneManager.foleySynth.playUiClick();
        this.world.objectiveDismissed = true;
        this.syncStore(null);
      },
      dismissMorningNote: () => {
        this.sceneManager.foleySynth.playUiClick();
        delete this.world.morningNoteKey;
        gameStore.getState().setMorningNoteKey(null);
      },
      dismissFishingCatch: () => this.dismissFishingCatch(),
      projectCommand: (view, command) => this.handleProject(view, command),
      closeDialogue: () => this.closeDialogue(),
      giftInDialogue: () => this.handleGiftNpc(),
      deliverQuestInDialogue: (requestId) => this.handleDeliverQuestInDialogue(requestId),
      performDuskRitual: () => this.handlePerformDuskRitual(),
      openShopFromDialogue: (shop) => {
        this.closeDialogue(false);
        this.openShop(shop);
      },
      startHeartEvent: (eventId, isReplay) => this.startHeartEvent(eventId, isReplay),
      completeHeartEvent: (eventId, choiceIndex) =>
        this.handleCompleteHeartEvent(eventId, choiceIndex),
      closeHeartEvent: () => this.closeHeartEvent(),
      closeShop: () => this.closeShop(),
      buyShopItem: (entryId, quantity) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = buyFromMinaStore(this.world, entryId, quantity);
        if (res.changed) {
          this.sceneManager.syncPlaceablesAndCoop(this.world);
        }
        this.applySimResult(res);
      },
      sellInventorySlot: (slotIndex, count) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = sellInventoryItemToStore(this.world, slotIndex, count);
        this.applySimResult(res);
      },
      commissionUpgrade: (tool) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = commissionToolUpgrade(this.world, tool);
        this.applySimResult(res);
      },
      commissionBarn: () => {
        this.sceneManager.foleySynth.playUiClick();
        const res = commissionBarn(this.world);
        if (res.changed) {
          this.sceneManager.syncPlaceablesAndCoop(this.world);
        }
        this.applySimResult(res);
      },
      openJournal: (tab) => this.openJournal(tab),
      setJournalTab: (tab) => {
        this.sceneManager.foleySynth.playUiClick();
        this.journalTab = tab;
        gameStore.getState().setJournalModal(true, tab);
      },
      closeJournal: () => this.closeJournal(),
      previewAppearance: (look) => {
        if (!this.canUseWardrobe() || (look !== null && !canWear(this.world, look))) return;
        this.sceneManager.foleySynth.playUiClick();
        gameStore.setState({ wardrobeDraft: look && { ...look } });
      },
      applyAppearance: () => {
        const { wardrobeDraft } = gameStore.getState();
        if (!wardrobeDraft || !this.canUseWardrobe()) return;
        this.sceneManager.foleySynth.playUiClick();
        gameStore.setState({ wardrobeDraft: null });
        this.applySimResult(applyAppearance(this.world, wardrobeDraft));
      },
      swapInventorySlots: (fromIndex, toIndex) => this.swapInventorySlots(fromIndex, toIndex),
      sortInventory: () => this.sortInventory(),
      craftItem: (recipeId) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = craftRecipe(this.world, recipeId);
        if (res.changed) {
          this.sceneManager.foleySynth.playPlaceablePlace();
        }
        this.applySimResult(res);
      },
      claimMasteryPillar: (pillarId) => {
        const res = claimMasteryPillar(this.world, pillarId);
        if (res.changed) {
          this.sceneManager.musicSequencer.playFanfare('mastery');
          this.sceneManager.foleySynth.playMasteryBell();
          const pillarDef = MASTERY_PILLARS[pillarId];
          const locale = gameStore.getState().locale;
          const isGrandMaster = this.world.claimedMasteryPillars.length >= MASTERY_PILLAR_IDS.length;
          this.showToast(
            isGrandMaster ? 'mastery.grandMasterClaimedToast' : 'mastery.pillarClaimedToast',
            {
              pillar: translateKey(locale, pillarDef.titleKey),
              maxStamina: this.world.player.maxStamina,
            },
          );
          this.sceneManager.syncZoneState(this.world);
          this.applySimResult({ ...res, toastKey: undefined });
          return;
        }
        this.applySimResult(res);
      },
      closeChest: () => this.closeChest(),
      depositChestSlot: (playerSlotIndex, count) => {
        if (!this.chestModal) return;
        this.sceneManager.foleySynth.playUiClick();
        const res = depositToChest(
          this.world,
          this.chestModal.zone,
          this.chestModal.x,
          this.chestModal.y,
          playerSlotIndex,
          count,
        );
        this.applySimResult(res);
      },
      withdrawChestSlot: (chestIndex, count) => {
        if (!this.chestModal) return;
        this.sceneManager.foleySynth.playUiClick();
        const res = withdrawFromChest(
          this.world,
          this.chestModal.zone,
          this.chestModal.x,
          this.chestModal.y,
          chestIndex,
          count,
        );
        this.applySimResult(res);
      },
      quickStackChest: () => this.quickStackChest(),
      setChestColor: (colorTag) => {
        if (!this.chestModal) return;
        this.sceneManager.foleySynth.playUiClick();
        const res = setChestColorTag(
          this.world,
          this.chestModal.zone,
          this.chestModal.x,
          this.chestModal.y,
          colorTag,
        );
        if (res.changed) {
          this.sceneManager.syncPlaceablesAndCoop(this.world);
        }
        this.applySimResult(res);
      },
      closeBulletin: () => this.closeBulletin(),
      acceptBulletinRequest: (requestId) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = acceptBulletinRequest(this.world, requestId);
        this.applySimResult(res);
      },
      completeBulletinRequest: (requestId) => {
        this.sceneManager.foleySynth.playUiClick();
        const req = this.world.bulletinRequests.find((r) => r.id === requestId);
        const res = completeBulletinRequest(this.world, requestId);
        if (res.changed && req) {
          this.showToast('bulletin.completedToast', { gold: req.rewardGold });
        }
        this.applySimResult(res);
      },
      closeRestorationModal: () => this.closeRestorationModal(),
      completeRestorationStage: (stage) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = completeRestorationStage(this.world, stage);
        if (res.changed) {
          this.syncBrokenBridgeWalkability();
          this.sceneManager.syncPlaceablesAndCoop(this.world);
          this.closeRestorationModal(false);
        }
        this.applySimResult(res);
      },
      offerShrinePillar: (pillar: ShrinePillarId, slotIndex?: number) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = offerToShrine(this.world, pillar, slotIndex);
        this.applySimResult(res);
        if (res.changed && this.world.restorationStage >= 4) {
          this.closeRestorationModal(false);
          this.openCelebration(false);
        }
      },
      closeWindmillModal: () => this.closeWindmillModal(),
      depositWindmillWheat: (count) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = depositWheatToWindmill(this.world, count);
        if (res.changed) {
          this.sceneManager.foleySynth.playPlaceablePlace();
        }
        this.applySimResult(res);
      },
      collectWindmill: () => {
        this.sceneManager.foleySynth.playUiClick();
        const res = collectWindmillOutput(this.world);
        if (res.changed) {
          this.sceneManager.foleySynth.playPickupChime();
        }
        this.applySimResult(res);
      },
      openKitchenModal: () => this.openKitchenModal(),
      closeKitchenModal: () => this.closeKitchenModal(),
      cookRecipe: (recipeId) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = cookRecipe(this.world, recipeId);
        this.applySimResult(res);
        if (res.changed) {
          const def = getItemDef(recipeId);
          if (def) {
            const locale = gameStore.getState().locale;
            this.showToast('kitchen.cookedToast', {
              dish: translateKey(locale, def.nameKey),
            });
          }
        }
      },
      openCurioDisplay: () => this.openCurioDisplayModal(),
      openCurioDisplayFromDialogue: () => {
        this.closeDialogue(false);
        this.openCurioDisplayModal();
      },
      closeCurioDisplay: () => this.closeCurioDisplayModal(),
      donateCurio: (curioId) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = donateCurioToDisplay(this.world, curioId);
        if (res.changed) {
          const locale = gameStore.getState().locale;
          const def = getItemDef(curioId);
          const donatedEv = res.events.find((ev) => ev.type === 'CURIO_DONATED');
          const threshold =
            donatedEv && donatedEv.type === 'CURIO_DONATED'
              ? (donatedEv.milestoneThreshold ?? donatedEv.donatedCount)
              : (this.world.curioDisplay?.donatedCurios.length ?? 0);
          this.showToast(
            donatedEv && donatedEv.type === 'CURIO_DONATED' && donatedEv.milestoneThreshold
              ? 'toasts.curioMilestoneReached'
              : 'toasts.curioDonated',
            {
              item: def ? translateKey(locale, def.nameKey) : curioId,
              threshold,
            },
          );
          this.applySimResult({ ...res, toastKey: undefined });
          return;
        }
        this.applySimResult(res);
      },
      openCelebration: () => {
        this.closeRestorationModal(false);
        this.openCelebration(true);
      },
      closeCelebration: () => this.closeCelebration(),
      openFestivalModal: () => this.openFestivalModal(),
      openFestivalFromDialogue: () => {
        this.closeDialogue(false);
        this.openFestivalModal();
      },
      closeFestivalModal: () => this.closeFestivalModal(),
      participateFestivalPicnic: () => {
        this.sceneManager.foleySynth.playUiClick();
        const res = participateBlossomPicnic(this.world);
        this.handleFestivalActionResult(res);
      },
      submitFestivalDerbyFish: (slotIndex) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = submitFireflyDerbyFish(this.world, slotIndex);
        this.handleFestivalActionResult(res);
      },
      submitFestivalHarvestEntry: (slotIndex) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = submitHarvestTastingEntry(this.world, slotIndex);
        this.handleFestivalActionResult(res);
      },
      releaseFestivalWishLantern: (wishId) => {
        this.sceneManager.foleySynth.playUiClick();
        const res = releaseWinterWishLantern(this.world, wishId);
        this.handleFestivalActionResult(res);
      },
      completeFestivalPicnicMinigame: (score) => {
        const res = completeBlossomPicnicMinigame(this.world, score);
        this.handleFestivalActionResult(res);
      },
      completeFestivalDerbyMinigame: (totalScore) => {
        const res = completeFireflyDerbyMinigame(this.world, totalScore);
        this.handleFestivalActionResult(res);
      },
      submitFestivalHarvestPlatter: (slotIndices) => {
        const res = submitHarvestTastingPlatter(this.world, slotIndices);
        if (res.changed && (res.tier === 'gold' || res.tier === 'silver' || res.tier === 'bronze')) {
          this.sceneManager.foleySynth.playFestivalJudgeVerdict(res.tier);
        } else {
          this.sceneManager.foleySynth.playUiClick();
        }
        this.handleFestivalActionResult(res);
      },
      completeFestivalLanternMinigame: (wishId, harmonyScore) => {
        const res = completeLanternNightMinigame(this.world, wishId, harmonyScore);
        this.handleFestivalActionResult(res);
      },
      playFestivalAudioCue: (cue) => this.playFestivalAudioCue(cue),
      toggleMute: () => this.toggleMute(),
      setMasterVolume: (value) => {
        this.sceneManager.audioEngine.setMasterVolume(value);
        this.syncAudioToStore();
      },
      setMusicVolume: (value) => {
        this.sceneManager.audioEngine.setMusicVolume(value);
        this.syncAudioToStore();
      },
      setSfxVolume: (value) => {
        this.sceneManager.audioEngine.setSfxVolume(value);
        this.syncAudioToStore();
      },
      playUiClick: () => {
        void this.sceneManager.audioEngine.unlock();
        this.sceneManager.foleySynth.playUiClick();
      },
      continueFromTitle: async () => {
        await this.continueFromTitle();
      },
      startNewValley: async (slotId) => {
        await this.startNewValley(slotId);
      },
      loadSlotFromTitle: async (slotId) => {
        await this.loadSlotFromTitle(slotId);
      },
      deleteSaveSlot: (slotId) => this.deleteSaveSlot(slotId),
      returnToTitle: () => {
        this.sceneManager.foleySynth.playUiClick();
        this.openTitleDiorama();
      },
      dismissArrivalLetter: () => {
        this.dismissArrivalLetter();
      },
      togglePhotoMode: () => {
        this.togglePhotoMode();
      },
      exitPhotoMode: () => {
        this.exitPhotoMode();
      },
      setPhotoZoom: (zoom) => {
        this.setPhotoZoom(zoom);
      },
      rotateCameraCCW: () => {
        void this.sceneManager.audioEngine.unlock();
        this.sceneManager.foleySynth.playUiClick();
        this.sceneManager.cameraRig.rotateCCW();
      },
      rotateCameraCW: () => {
        void this.sceneManager.audioEngine.unlock();
        this.sceneManager.foleySynth.playUiClick();
        this.sceneManager.cameraRig.rotateCW();
      },
      togglePhotoFrame: () => {
        this.sceneManager.foleySynth.playUiClick();
        const next = !gameStore.getState().photoFrameEnabled;
        gameStore.getState().setPhotoFrameEnabled(next);
      },
      capturePhoto: (downloadPng = true) => {
        this.capturePhoto(downloadPng);
      },
      deletePhotoAlbumEntry: (entryId) => {
        this.handleDeletePhotoAlbumEntry(entryId);
      },
      openPhotoModeFromJournal: () => {
        this.closeJournal(false);
        this.togglePhotoMode();
      },
      openArrivalLetterFromDesk: () => {
        this.closeJournal(false);
        this.openArrivalLetter(true);
      },
      restOnBench: () => {
        this.restOnBenchAction();
      },
      standUpFromBench: () => {
        this.exitRestBench();
      },
      exportActiveSaveJson: () => this.exportActiveSaveJson(),
      importSaveJsonToActiveSlot: (rawJson) => this.importSaveJsonToActiveSlot(rawJson),
      closeCavernElevator: () => this.closeCavernElevator(),
      selectCavernElevatorFloor: (floor) => this.selectCavernElevatorFloor(floor),
      exitCavernToQuarry: () => this.exitCavernToQuarry(),
      crackSmithyGeode: () => this.handleCrackSmithyGeode(),
      setAccessibilitySettings: (patch) => {
        void this.sceneManager.audioEngine.unlock();
        this.sceneManager.foleySynth.playUiClick();
        this.updateAccessibilitySettings(patch, true);
      },
      setVirtualMoveVector: (x, y, isStrolling) =>
        this.inputController.setVirtualMoveVector(x, y, isStrolling),
      triggerVirtualPrimaryDown: () => this.inputController.triggerVirtualPrimaryDown(),
      triggerVirtualPrimaryUp: () => this.inputController.triggerVirtualPrimaryUp(),
      triggerVirtualSecondary: () => this.inputController.triggerVirtualSecondary(),
      triggerVirtualGift: () => this.inputController.triggerVirtualGift(),
    });
  }

  private async bootNormalTitlePersistence(): Promise<void> {
    const slots = await this.persistence.listSlots();
    if (this.disposed) return;

    const latest = await this.persistence.loadLatestValidSave();
    if (this.disposed) return;

    if (latest) {
      this.activeSaveSlot = latest.slotId;
      gameStore.getState().setSaveSlots(slots, latest.slotId);
    } else {
      gameStore.getState().setSaveSlots(slots, this.activeSaveSlot);
    }
  }

  openTitleDiorama(refreshSlots = true): void {
    this.fishingState = createFishingState();
    this.toolChargeState = null;
    resetExhaustionGuard(this.exhaustionGuard);
    this.sceneManager.fishingFX.clear();
    this.pauseModalOpen = false;
    this.worldMapOpen = false;
    this.dayEndLedgerOpen = false;
    this.arrivalLetterOpen = false;
    this.photoModeOpen = false;
    this.restingBench = null;
    this.paused = false;
    this.clearOverlayModals();
    this.inputController.clearHeldKeys();

    this.world = createInitialWorldState(1024);
    this.world.calendar = createCalendarState(1, 'spring', 1, 570);
    this.world.weather = 'sunny';
    stagePostcard(this.world);
    this.world.activeZone = 'homestead';
    this.playerX = this.world.player.x + 0.5;
    this.playerZ = this.world.player.y + 0.5;
    this.world.player.subX = this.playerX;
    this.world.player.subY = this.playerZ;
    this.world.player.facing = 'south';
    syncNpcsToScheduleImmediate(this.world);
    this.syncBrokenBridgeWalkability();

    this.titleScreenOpen = true;
    this.sceneManager.setPhotoModeActive(false);
    this.sceneManager.syncSeasonAndWeather('spring', 'sunny');
    this.sceneManager.syncZoneState(this.world);
    this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    this.sceneManager.setTitleScreenActive(true);

    gameStore.getState().setPauseModalOpen(false);
    gameStore.getState().setWorldMapOpen(false);
    gameStore.getState().setDayEndLedger(false, null, false);
    gameStore.getState().setArrivalLetterOpen(false);
    gameStore.getState().setPhotoMode(false, DEFAULT_CAMERA_WORLD_HEIGHT);
    gameStore.getState().setMorningNoteKey(null);
    gameStore.getState().setPaused(false);
    gameStore.getState().setTitleScreenOpen(true);

    this.syncStore(null);
    this.renderSingleFrame(0);
    if (refreshSlots) {
      void this.refreshSlotList();
    }
  }

  private async continueFromTitle(): Promise<void> {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    const latest = await this.persistence.loadLatestValidSave();
    if (this.disposed) return;
    if (!latest) {
      await this.startNewValley();
      return;
    }
    await this.loadSlotFromTitle(latest.slotId);
  }

  private async loadSlotFromTitle(slotId: SaveSlotId): Promise<void> {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    const res = await this.persistence.loadSlot(slotId);
    if (this.disposed) return;

    const slots = await this.persistence.listSlots();
    if (this.disposed) return;

    if (!res.ok) {
      gameStore.getState().setSaveSlots(slots);
      this.showToast(res.reason === 'corrupt' ? 'toasts.corruptRecovery' : 'pause.emptySlot');
      return;
    }

    const sameHomesteadZone = res.saveData.world.activeZone === 'homestead';
    this.activeSaveSlot = slotId;
    this.titleScreenOpen = false;
    gameStore.getState().setTitleScreenOpen(false);
    this.applyLoadedWorld(res.saveData.world, { skipCameraSnap: sameHomesteadZone });
    this.sceneManager.beginTitleSwoopToPlayer(
      this.world,
      this.playerX,
      this.playerZ,
      sameHomesteadZone ? undefined : 17.5,
    );
    gameStore.getState().setSaveSlots(slots, slotId);

    if (!this.world.arrivalLetterRead) {
      this.openArrivalLetter(false, false);
    }
    this.renderSingleFrame(0);
  }

  private async startNewValley(explicitSlotId?: SaveSlotId): Promise<void> {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();

    const slots = await this.persistence.listSlots();
    if (this.disposed) return;

    const targetSlot =
      explicitSlotId ??
      slots.find((slot) => slot.status === 'empty')?.slotId ??
      SAVE_SLOT_IDS[0];

    this.activeSaveSlot = targetSlot;
    const freshWorld = createInitialWorldState(1024);
    freshWorld.arrivalLetterRead = false;

    this.titleScreenOpen = false;
    gameStore.getState().setTitleScreenOpen(false);
    resetExhaustionGuard(this.exhaustionGuard);
    this.applyLoadedWorld(freshWorld, { skipCameraSnap: true });
    this.sceneManager.beginTitleSwoopToPlayer(this.world, this.playerX, this.playerZ);
    gameStore.getState().setSaveSlots(slots, targetSlot);
    this.openArrivalLetter(false, false);
    this.renderSingleFrame(0);
  }

  private async deleteSaveSlot(slotId: SaveSlotId): Promise<boolean> {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    let slots: SaveSlotSummary[] | null;
    try {
      await this.persistence.deleteSlot(slotId);
      slots = await this.persistence.listSlots();
    } catch {
      slots = null;
    }
    if (this.disposed || !this.titleScreenOpen) return false;
    if (!slots?.some((slot) => slot.slotId === slotId && slot.status === 'empty')) {
      gameStore.setState({ saveFailure: { slotId, kind: 'delete' }, toast: null });
      return false;
    }
    gameStore.getState().setSaveSlots(slots, this.activeSaveSlot);
    this.showToast('title.slotDeletedToast');
    return true;
  }

  openArrivalLetter(fromDesk = false, playClick = true): void {
    void this.sceneManager.audioEngine.unlock();
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.arrivalLetterOpen = true;
    this.inputController.clearHeldKeys();
    gameStore.getState().setArrivalLetterOpen(true, fromDesk);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private dismissArrivalLetter(): void {
    if (!this.arrivalLetterOpen) return;
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.arrivalLetterOpen = false;
    this.world.arrivalLetterRead = true;
    gameStore.getState().setArrivalLetterOpen(false, false);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private cycleView(): void {
    if (this.isGameplayPaused() || this.restingBench || this.fishingState.phase !== 'idle') return;
    const rig = this.sceneManager.cameraRig;
    const views = [DEFAULT_CAMERA_WORLD_HEIGHT, 10, 21];
    const next = views[views.indexOf(rig.targetWorldHeight) + 1] ?? DEFAULT_CAMERA_WORLD_HEIGHT;
    rig.setZoom(next, this.accessibility.reducedMotion);
    this.sceneManager.foleySynth.playUiClick();
  }

  togglePhotoMode(): void {
    if (this.garden || this.guest) return;
    if (this.photoModeOpen) {
      this.exitPhotoMode();
      return;
    }
    if (this.restingBench !== null) {
      this.exitRestBench();
      return;
    }
    if (
      this.titleScreenOpen ||
      this.arrivalLetterOpen ||
      this.dayEndLedgerOpen ||
      this.pauseModalOpen ||
      this.worldMapOpen ||
      this.bulletinOpen ||
      this.shopModal !== null ||
      this.journalOpen ||
      this.chestModal !== null ||
      this.restorationModalStage !== null ||
      this.cavernElevatorOpen ||
      this.windmillModalOpen ||
      this.kitchenModalOpen ||
      this.curioDisplayModalOpen ||
      this.celebrationOpen ||
      this.festivalModalOpen ||
      this.activeHeartEvent !== null ||
      this.activeDialogue !== null ||
      this.fishingState.phase !== 'idle'
    ) {
      return;
    }
    this.enterPhotoMode();
  }

  private enterPhotoMode(initialZoom?: number, playClick = true): void {
    void this.sceneManager.audioEngine.unlock();
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.savedPrePhotoZoom = this.sceneManager.cameraRig.targetWorldHeight;
    this.photoModeOpen = true;
    this.toolChargeState = null;
    this.primaryHoldRepeat = null;
    this.inputController.clearHeldKeys();
    this.sceneManager.setPhotoModeActive(true);
    const targetZoom = initialZoom ?? this.savedPrePhotoZoom;
    if (initialZoom !== undefined) {
      this.sceneManager.cameraRig.setZoom(initialZoom, true);
    }
    gameStore.getState().setPhotoMode(true, targetZoom);
    this.syncStore(null);
    this.renderSingleFrame(0);
  }

  private exitPhotoMode(playClick = true): void {
    if (!this.photoModeOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.photoModeOpen = false;
    this.sceneManager.setPhotoModeActive(false);
    this.sceneManager.cameraRig.setZoom(this.savedPrePhotoZoom, this.accessibility.reducedMotion);
    gameStore.getState().setPhotoMode(false, this.savedPrePhotoZoom);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private setPhotoZoom(zoom: number): void {
    const clamped = Math.max(9, Math.min(22, zoom));
    this.sceneManager.cameraRig.setZoom(clamped, this.accessibility.reducedMotion);
    gameStore.getState().setPhotoZoom(clamped);
  }

  private capturePhoto(downloadPng = true): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playCameraShutter();
    gameStore.getState().triggerPhotoShutter();

    const state = gameStore.getState();
    const locale = state.locale;
    const seasonName = translateKey(locale, `seasons.${this.world.calendar.season}`);
    const caption = translateKey(locale, 'photo.postcardStamp', {
      season: seasonName,
      day: this.world.calendar.day,
    });
    ensureDailySketch(this.world);
    const thumbnailDataUrl = this.sceneManager.captureThumbnailDataUrl(
      state.photoFrameEnabled,
      caption,
      240,
      135,
    );
    if (downloadPng) {
      const dataUrl = this.sceneManager.captureScreenshotDataUrl(state.photoFrameEnabled, caption);
      const filename = `glimmerbrook-y${this.world.calendar.year}-${this.world.calendar.season}-d${this.world.calendar.day}.png`;
      this.triggerBrowserDownload(dataUrl, filename);
    }

    const focus = this.sceneManager.cameraRig.getFocusTarget();
    const evalRes = evaluatePhotoCapture(this.world, {
      zone: this.world.activeZone,
      focusX: focus.x,
      focusY: focus.z,
      minuteOfDay: this.world.calendar.minuteOfDay,
      weather: this.world.weather,
      cameraZoom: this.sceneManager.cameraRig.worldHeight,
      thumbnailDataUrl,
      captionKey: 'photo.postcardStamp',
    });

    if (evalRes.events.length > 0) {
      this.sceneManager.handleSimEvents(evalRes.events, this.world);
    }

    if (evalRes.isFirstCompletionToday) {
      this.showToast('photo.commissionToast', {
        stars: evalRes.stars,
        gold: evalRes.goldAwarded,
        friendship: evalRes.friendshipAwarded,
      });
    } else if (evalRes.isStarUpgrade) {
      this.showToast('photo.commissionUpgradeToast', {
        stars: evalRes.stars,
        gold: evalRes.goldAwarded,
      });
    } else {
      this.showToast(downloadPng ? 'photo.capturedToast' : 'photo.savedToAlbumToast');
    }

    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private handleDeletePhotoAlbumEntry(entryId: string): void {
    this.sceneManager.foleySynth.playUiClick();
    const res = deletePhotoAlbumEntry(this.world, entryId);
    this.applySimResult(res);
  }

  private triggerBrowserDownload(href: string, filename: string): void {
    try {
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Ignore download errors in headless environments
    }
  }

  private exportSaveJsonString(): string {
    this.syncPlayerPositionToWorld();
    return this.persistence.exportWorldJson(this.world, this.activeSaveSlot).json;
  }

  private exportActiveSaveJson(): {
    ok: boolean;
    json?: string;
    filename?: string;
    error?: string;
  } {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    try {
      this.syncPlayerPositionToWorld();
      const exported = this.persistence.exportWorldJson(this.world, this.activeSaveSlot);
      const blob = new Blob([exported.json], { type: 'application/json;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      this.triggerBrowserDownload(blobUrl, exported.filename);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      this.showToast('pause.exportSuccess');
      return { ok: true, json: exported.json, filename: exported.filename };
    } catch (err) {
      this.showToast('pause.exportFailed');
      return { ok: false, error: err instanceof Error ? err.message : 'Export failed' };
    }
  }

  private async importSaveJsonToActiveSlot(
    rawJson: string,
  ): Promise<{ ok: boolean; error?: string }> {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    const res = await this.persistence.importSlotJson(this.activeSaveSlot, rawJson);
    if (this.disposed) {
      return { ok: false, error: 'Disposed' };
    }
    if (!res.ok) {
      return { ok: false, error: res.error ?? 'Invalid save JSON' };
    }

    const slots = await this.persistence.listSlots();
    if (this.disposed) {
      return { ok: false, error: 'Disposed' };
    }

    this.titleScreenOpen = false;
    this.arrivalLetterOpen = false;
    this.photoModeOpen = false;
    this.restingBench = null;
    this.pauseModalOpen = false;
    this.dayEndLedgerOpen = false;
    this.paused = false;
    this.sceneManager.setTitleScreenActive(false);
    this.sceneManager.setPhotoModeActive(false);
    this.sceneManager.cameraRig.setZoom(DEFAULT_CAMERA_WORLD_HEIGHT, true);
    resetExhaustionGuard(this.exhaustionGuard);
    this.applyLoadedWorld(res.saveData.world);
    gameStore.getState().setTitleScreenOpen(false);
    gameStore.getState().setArrivalLetterOpen(false);
    gameStore.getState().setPhotoMode(false, DEFAULT_CAMERA_WORLD_HEIGHT);
    gameStore.getState().setRestBench(false);
    gameStore.getState().setPauseModalOpen(false);
    gameStore.getState().setDayEndLedger(false, null, false);
    gameStore.getState().setPaused(false);
    gameStore.getState().setSaveSlots(slots, this.activeSaveSlot);
    this.showToast('pause.importSuccess');
    this.renderSingleFrame(0);
    return { ok: true };
  }

  private setupAlmanacPreviewWorld(): void {
    this.world.discoveredItems = [];
    this.world.discoveredStarItems = [];
    const sampleDiscoveries: Array<[string, Quality]> = [
      ['turnip', 1],
      ['potato', 0],
      ['tulip', 1],
      ['strawberry', 1],
      ['sunburst_melon', 0],
      ['blueberry', 0],
      ['golden_wheat', 0],
      ['golden_pumpkin', 1],
      ['starlight_root', 0],
      ['brook_minnow', 0],
      ['silver_carp', 0],
      ['rainbow_trout', 1],
      ['sun_perch', 0],
      ['raindrop_koi', 1],
      ['glimmer_sturgeon', 1],
      ['wild_daffodil', 1],
      ['spring_berry', 0],
      ['chanterelle', 1],
      ['frost_truffle', 0],
      ['wood', 0],
      ['hardwood', 0],
      ['stone', 0],
      ['coal', 0],
      ['copper_ore', 0],
      ['copper_bar', 0],
      ['gold_bar', 0],
      ['fiber', 0],
      ['egg', 1],
      ['golden_egg', 1],
      ['hay', 0],
      ['artisan_flour', 0],
      ['strawberry_jam', 1],
      ['starlight_jam', 0],
      ['artisan_mayo', 0],
      ['golden_mayo', 1],
      ['honey_bun', 0],
    ];
    for (const [itemId, quality] of sampleDiscoveries) {
      recordItemDiscovery(this.world, itemId, quality);
    }
    this.world.player.gold = 2480;
    this.world.restorationStage = 3;
  }

  private applyLoadedWorld(
    loaded: WorldState,
    options: { skipCameraSnap?: boolean } = {},
  ): void {
    this.fishingState = createFishingState();
    this.toolChargeState = null;
    resetExhaustionGuard(this.exhaustionGuard);
    this.sceneManager.fishingFX.clear();
    this.world = loaded;
    this.resetLateNightWarnState();
    this.clearOverlayModals();
    this.syncBrokenBridgeWalkability();
    ensureZone(this.world, this.world.activeZone);
    const zone = getActiveZone(this.world);
    const targetX = this.world.player.subX ?? this.world.player.x + 0.5;
    const targetZ = this.world.player.subY ?? this.world.player.y + 0.5;
    this.playerX = Math.max(0.3, Math.min(zone.width - 0.3, targetX));
    this.playerZ = Math.max(0.3, Math.min(zone.height - 0.3, targetZ));
    this.world.player.x = Math.floor(this.playerX);
    this.world.player.y = Math.floor(this.playerZ);
    this.world.player.subX = this.playerX;
    this.world.player.subY = this.playerZ;

    this.sceneManager.juiceFX.clear();
    this.sceneManager.syncSeasonAndWeather(this.world.calendar.season, this.world.weather);
    this.sceneManager.syncZoneState(this.world);
    this.refreshZoneCritters(true);
    this.syncAudioEnvironment();
    this.sceneManager.characterRig.snapFacingYaw(facingToYawRad(this.world.player.facing));
    if (!options.skipCameraSnap) {
      this.sceneManager.snapCameraToPlayer(this.world, this.playerX, this.playerZ);
    }
    gameStore.getState().setMorningNoteKey(this.world.morningNoteKey ?? null);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private setupFishingDemoState(caughtImmediate = false): void {
    this.world.player.inventory = createStarterInventory();
    selectHotbarSlot(this.world.player, 5);
    this.world.player.facing = 'east';
    this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('east'));

    this.fishingState = createFishingState();
    this.fishingState.phase = 'reeling';
    this.fishingState.zone = 'riverbank';
    this.fishingState.originX = 16.5;
    this.fishingState.originZ = 12.5;
    this.fishingState.targetX = 19;
    this.fishingState.targetY = 12;
    this.fishingState.bobberX = 19.6;
    this.fishingState.bobberZ = 12.5;
    this.fishingState.isDeepCast = true;
    this.fishingState.waterDepth = 1.0;
    this.fishingState.hookedFishId = 'rainbow_trout';
    this.fishingState.barHeight = getFishingCatchBarHeight(
      this.world.player.toolTiers.fishingRod,
      0,
      this.accessibility.fishingAssist,
    );
    this.fishingState.barPos = 0.34;
    this.fishingState.fishPos = 0.45;
    this.fishingState.progress = 0.56;
    this.fishingState.perfectCatch = true;
    this.sceneManager.fishingFX.seedSplashRipples(19.6, 12.5);

    if (caughtImmediate) {
      const res = completeFishingCatchNow(this.fishingState, this.world, true);
      this.sceneManager.handleSimEvents(res.events, this.world);
    }
  }

  private setupFarmingShowcaseWorld(): void {
    const zone = this.world.zones.homestead;
    this.world.player.inventory = createStarterInventory();
    addItemToInventory(this.world.player.inventory, 'turnip', 3, 1);
    addItemToInventory(this.world.player.inventory, 'wood', 12, 0);
    selectHotbarSlot(this.world.player, 0);
    this.world.player.gold = 340;
    this.world.player.stamina = 76;
    this.world.player.wateringCanWater = 18;
    this.world.objectiveStep = 2;
    this.world.objectiveDismissed = false;

    const showcasePlots: Array<{
      x: number;
      y: number;
      watered: boolean;
      crop?: { id: string; growthDays: number; harvestable: boolean };
    }> = [
      { x: 13, y: 10, watered: true, crop: { id: 'turnip', growthDays: 3, harvestable: true } },
      { x: 14, y: 10, watered: true, crop: { id: 'turnip', growthDays: 3, harvestable: true } },
      { x: 15, y: 10, watered: false, crop: { id: 'turnip', growthDays: 1, harvestable: false } },
      { x: 16, y: 10, watered: true, crop: { id: 'potato', growthDays: 2, harvestable: false } },
      { x: 13, y: 11, watered: true, crop: { id: 'tulip', growthDays: 4, harvestable: true } },
      { x: 14, y: 11, watered: true, crop: { id: 'tulip', growthDays: 3, harvestable: false } },
      { x: 15, y: 11, watered: true, crop: { id: 'strawberry', growthDays: 5, harvestable: true } },
      { x: 16, y: 11, watered: false, crop: { id: 'strawberry', growthDays: 3, harvestable: false } },
      { x: 13, y: 12, watered: false },
      { x: 14, y: 12, watered: true },
      { x: 15, y: 12, watered: true, crop: { id: 'blueberry', growthDays: 6, harvestable: true } },
      { x: 16, y: 12, watered: true, crop: { id: 'sweet_corn', growthDays: 4, harvestable: false } },

      { x: 19, y: 10, watered: true, crop: { id: 'sunburst_melon', growthDays: 6, harvestable: true } },
      { x: 20, y: 10, watered: true, crop: { id: 'golden_pumpkin', growthDays: 6, harvestable: true } },
      { x: 21, y: 10, watered: true, crop: { id: 'golden_wheat', growthDays: 3, harvestable: true } },
      { x: 22, y: 10, watered: false, crop: { id: 'golden_wheat', growthDays: 3, harvestable: true } },
      { x: 19, y: 11, watered: true, crop: { id: 'starlight_root', growthDays: 6, harvestable: true } },
      { x: 20, y: 11, watered: true, crop: { id: 'snowdrop_herb', growthDays: 4, harvestable: true } },
      { x: 21, y: 11, watered: true, crop: { id: 'sweet_yam', growthDays: 4, harvestable: true } },
      { x: 22, y: 11, watered: true, crop: { id: 'cranberry', growthDays: 5, harvestable: true } },
      { x: 19, y: 12, watered: true, crop: { id: 'frost_radish', growthDays: 3, harvestable: true } },
      { x: 20, y: 12, watered: false },
      { x: 21, y: 12, watered: true },
      { x: 22, y: 12, watered: true, crop: { id: 'potato', growthDays: 4, harvestable: true } },
    ];

    this.applyShowcasePlots(zone, showcasePlots);
  }

  private setupSeasonalShowcaseWorld(season: Season): void {
    const zone = this.world.zones.homestead;
    const plots =
      season === 'summer'
        ? [
            { x: 13, y: 10, watered: true, crop: { id: 'sunburst_melon', growthDays: 6, harvestable: true } },
            { x: 14, y: 10, watered: true, crop: { id: 'sunburst_melon', growthDays: 4, harvestable: false } },
            { x: 15, y: 10, watered: true, crop: { id: 'blueberry', growthDays: 6, harvestable: true } },
            { x: 16, y: 10, watered: true, crop: { id: 'blueberry', growthDays: 6, harvestable: true } },
            { x: 13, y: 11, watered: true, crop: { id: 'sweet_corn', growthDays: 6, harvestable: true } },
            { x: 14, y: 11, watered: true, crop: { id: 'sweet_corn', growthDays: 4, harvestable: false } },
            { x: 15, y: 11, watered: true, crop: { id: 'golden_wheat', growthDays: 3, harvestable: true } },
            { x: 16, y: 11, watered: true, crop: { id: 'golden_wheat', growthDays: 3, harvestable: true } },
            { x: 19, y: 10, watered: true, crop: { id: 'sunburst_melon', growthDays: 6, harvestable: true } },
            { x: 20, y: 10, watered: true, crop: { id: 'blueberry', growthDays: 6, harvestable: true } },
            { x: 21, y: 10, watered: true, crop: { id: 'sweet_corn', growthDays: 6, harvestable: true } },
            { x: 22, y: 10, watered: true, crop: { id: 'golden_wheat', growthDays: 3, harvestable: true } },
          ]
        : [
            { x: 13, y: 10, watered: true, crop: { id: 'golden_pumpkin', growthDays: 6, harvestable: true } },
            { x: 14, y: 10, watered: true, crop: { id: 'golden_pumpkin', growthDays: 6, harvestable: true } },
            { x: 15, y: 10, watered: true, crop: { id: 'sweet_yam', growthDays: 4, harvestable: true } },
            { x: 16, y: 10, watered: true, crop: { id: 'cranberry', growthDays: 5, harvestable: true } },
            { x: 13, y: 11, watered: true, crop: { id: 'golden_wheat', growthDays: 3, harvestable: true } },
            { x: 14, y: 11, watered: true, crop: { id: 'golden_wheat', growthDays: 3, harvestable: true } },
            { x: 15, y: 11, watered: true, crop: { id: 'sweet_corn', growthDays: 6, harvestable: true } },
            { x: 16, y: 11, watered: true, crop: { id: 'cranberry', growthDays: 5, harvestable: true } },
            { x: 19, y: 10, watered: true, crop: { id: 'golden_pumpkin', growthDays: 6, harvestable: true } },
            { x: 20, y: 10, watered: true, crop: { id: 'golden_pumpkin', growthDays: 4, harvestable: false } },
            { x: 21, y: 10, watered: true, crop: { id: 'golden_wheat', growthDays: 3, harvestable: true } },
            { x: 22, y: 10, watered: true, crop: { id: 'sweet_yam', growthDays: 4, harvestable: true } },
          ];
    this.applyShowcasePlots(zone, plots);
  }

  private setupCraftCoopShowcaseWorld(): void {
    const zone = this.world.zones.homestead;
    this.world.player.inventory = createStarterInventory();
    this.world.player.toolTiers = {
      hoe: 2,
      wateringCan: 1,
      axe: 1,
      pickaxe: 1,
      fishingRod: 1,
    };
    this.world.player.wateringCanMax = 40;
    this.world.player.wateringCanWater = 40;
    this.world.player.gold = 1850;
    this.world.player.stamina = 92;
    this.world.objectiveDismissed = true;
    addItemToInventory(this.world.player.inventory, 'copper_ore', 6, 0);
    addItemToInventory(this.world.player.inventory, 'coal', 10, 0);
    addItemToInventory(this.world.player.inventory, 'egg', 2, 1);
    addItemToInventory(this.world.player.inventory, 'hay', 8, 0);
    selectHotbarSlot(this.world.player, 0);

    this.world.coop = createInitialCoopState();
    this.world.restorationStage = 2;
    buildCoop(this.world);
    addChickenToCoop(this.world, 'chestnut', 'Pebble');
    addChickenToCoop(this.world, 'silkie', 'Ash');
    addChickenToCoop(this.world, 'golden', 'Buttercup');
    this.world.coop.chickens[3]!.friendshipPoints = 420;
    this.world.coop.chickens[3]!.hearts = 4;
    this.world.coop.hayInTrough = 10;
    this.world.coop.nestEggs = [
      { itemId: 'egg', count: 2, quality: 0 },
      { itemId: 'golden_egg', count: 1, quality: 1 },
    ];

    // Clear showcase courtyard rectangle cleanly before placing all 12 craftables + crops
    for (let y = 9; y <= 15; y += 1) {
      for (let x = 9; x <= 16; x += 1) {
        const tile = getTile(zone, x, y);
        if (!tile) continue;
        delete tile.obstacle;
        delete tile.crop;
        delete tile.forage;
        delete tile.placeable;
        tile.ground = 'grass';
        tile.tilled = false;
        tile.watered = false;
      }
    }

    const place = (
      x: number,
      y: number,
      placeable: NonNullable<ReturnType<typeof getTile>>['placeable'],
    ) => {
      const tile = getTile(zone, x, y);
      if (tile) {
        tile.placeable = placeable;
      }
    };

    // Cobblestone & Wood paths
    for (const [px, py] of [
      [10, 10],
      [10, 11],
      [10, 12],
      [11, 13],
      [12, 13],
    ] as const) {
      place(px, py, { id: 'path_stone' });
    }
    for (const [px, py] of [
      [13, 9],
      [14, 9],
      [15, 9],
    ] as const) {
      place(px, py, { id: 'path_wood' });
    }

    // Connected Cedar Fences
    for (const [fx, fy] of [
      [9, 10],
      [9, 11],
      [9, 12],
      [9, 13],
      [10, 14],
    ] as const) {
      place(fx, fy, { id: 'fence' });
    }

    // Warm Lanterns, Seasonal Planter, Chest, Scarecrow
    place(10, 9, { id: 'lantern' });
    place(16, 12, { id: 'lantern' });
    place(11, 10, { id: 'planter' });
    place(11, 11, {
      id: 'chest',
      colorTag: 'azure',
      inventory: [
        { itemId: 'copper_bar', count: 6, quality: 0 },
        { itemId: 'turnip', count: 5, quality: 1 },
      ],
    });
    place(13, 12, { id: 'scarecrow' });

    // Active Furnace (smelting), Preserve Jar (fermenting), Mayo Maker (churning)
    const nowMin = this.world.calendar.totalMinutes;
    place(12, 10, {
      id: 'furnace',
      processing: {
        inputItemId: 'copper_ore',
        inputQuality: 0,
        outputItemId: 'copper_bar',
        outputCount: 1,
        readyAtTotalMinutes: nowMin + 180,
      },
    });
    place(13, 10, {
      id: 'preserve_jar',
      processing: {
        inputItemId: 'strawberry',
        inputQuality: 1,
        outputItemId: 'strawberry_jam',
        outputCount: 1,
        readyAtTotalMinutes: nowMin + 720,
      },
    });
    place(14, 10, {
      id: 'mayo_maker',
      processing: {
        inputItemId: 'egg',
        inputQuality: 0,
        outputItemId: 'artisan_mayo',
        outputCount: 1,
        readyAtTotalMinutes: nowMin + 240,
      },
    });

    // Basic & Quality Sprinklers surrounded by watered spring crops
    this.applyShowcasePlots(zone, [
      { x: 12, y: 11, watered: true, crop: { id: 'turnip', growthDays: 3, harvestable: true } },
      { x: 11, y: 12, watered: true, crop: { id: 'turnip', growthDays: 3, harvestable: true } },
      { x: 13, y: 12, watered: true, crop: { id: 'potato', growthDays: 3, harvestable: false } },
      { x: 12, y: 13, watered: true, crop: { id: 'tulip', growthDays: 4, harvestable: true } },

      { x: 14, y: 13, watered: true, crop: { id: 'tulip', growthDays: 4, harvestable: true } },
      { x: 15, y: 13, watered: true, crop: { id: 'strawberry', growthDays: 5, harvestable: true } },
      { x: 16, y: 13, watered: true, crop: { id: 'strawberry', growthDays: 5, harvestable: true } },
      { x: 14, y: 14, watered: true, crop: { id: 'turnip', growthDays: 3, harvestable: true } },
      { x: 16, y: 14, watered: true, crop: { id: 'tulip', growthDays: 4, harvestable: true } },
      { x: 14, y: 15, watered: true, crop: { id: 'potato', growthDays: 4, harvestable: true } },
      { x: 15, y: 15, watered: true, crop: { id: 'strawberry', growthDays: 5, harvestable: true } },
      { x: 16, y: 15, watered: true, crop: { id: 'tulip', growthDays: 4, harvestable: true } },
    ]);

    const bSprink = getTile(zone, 12, 12)!;
    delete bSprink.crop;
    bSprink.tilled = false;
    bSprink.watered = false;
    bSprink.placeable = { id: 'sprinkler_basic' };

    const qSprink = getTile(zone, 15, 14)!;
    delete qSprink.crop;
    qSprink.tilled = false;
    qSprink.watered = false;
    qSprink.placeable = { id: 'sprinkler_quality' };
    // Keep Scarecrow on (13, 12) instead of potato plot
    const scareTile = getTile(zone, 13, 12)!;
    delete scareTile.crop;
    scareTile.tilled = false;
    scareTile.watered = false;
    scareTile.placeable = { id: 'scarecrow' };
  }

  private setupRanchBarnShowcaseWorld(): void {
    const zone = this.world.zones.homestead;
    this.world.player.inventory = createStarterInventory();
    this.world.player.gold = 2400;
    this.world.player.stamina = 95;
    this.world.objectiveDismissed = true;
    addItemToInventory(this.world.player.inventory, 'hay', 8, 0);
    addItemToInventory(this.world.player.inventory, 'goat_milk', 2, 1);
    addItemToInventory(this.world.player.inventory, 'wool', 2, 1);
    selectHotbarSlot(this.world.player, 0);

    this.world.coop = createInitialCoopState();
    this.world.restorationStage = 2;
    buildCoop(this.world);

    this.world.barn = createInitialBarnState();
    buildBarn(this.world, 'Bramble');
    addBarnAnimal(this.world, 'goat', 'Clover');
    addBarnAnimal(this.world, 'sheep', 'Pippin');
    addBarnAnimal(this.world, 'goat', 'Hazel');
    this.world.barn.hayInTrough = 10;
    this.world.barn.collectedGoods = [
      { itemId: 'goat_milk', count: 2, quality: 1 },
      { itemId: 'wool', count: 1, quality: 0 },
    ];

    for (let y = 18; y <= 21; y += 1) {
      for (let x = 9; x <= 11; x += 1) {
        const tile = getTile(zone, x, y);
        if (!tile) continue;
        delete tile.obstacle;
        delete tile.crop;
        delete tile.forage;
        delete tile.placeable;
        tile.tilled = false;
        tile.watered = false;
      }
    }

    const nowMin = this.world.calendar.totalMinutes;
    const pressTile = getTile(zone, 10, 19);
    if (pressTile) {
      pressTile.placeable = {
        id: 'cheese_press',
        processing: {
          inputItemId: 'goat_milk',
          inputQuality: 1,
          outputItemId: 'artisan_cheese',
          outputCount: 1,
          readyAtTotalMinutes: nowMin + 240,
        },
      };
    }
    const loomTile = getTile(zone, 10, 20);
    if (loomTile) {
      loomTile.placeable = {
        id: 'loom',
        processing: {
          inputItemId: 'wool',
          inputQuality: 1,
          outputItemId: 'woven_cloth',
          outputCount: 1,
          readyAtTotalMinutes: nowMin + 240,
        },
      };
    }
  }

  private setupWinterAutomationShowcaseWorld(): void {
    const zone = this.world.zones.homestead;
    this.world.player.inventory = createStarterInventory();
    this.world.player.toolTiers = {
      hoe: 2,
      wateringCan: 2,
      axe: 2,
      pickaxe: 2,
      fishingRod: 1,
    };
    this.world.player.wateringCanMax = 64;
    this.world.player.wateringCanWater = 64;
    this.world.player.gold = 4200;
    this.world.player.stamina = 96;
    this.world.objectiveDismissed = true;
    addItemToInventory(this.world.player.inventory, 'rich_compost', 8, 0);
    addItemToInventory(this.world.player.inventory, 'sprinkler_glimmer', 1, 0);
    addItemToInventory(this.world.player.inventory, 'winter_brazier', 1, 0);
    addItemToInventory(this.world.player.inventory, 'auto_collector', 1, 0);
    addItemToInventory(this.world.player.inventory, 'seed_sunburst_melon', 4, 0);
    addItemToInventory(this.world.player.inventory, 'seed_strawberry', 4, 0);
    selectHotbarSlot(this.world.player, 7);

    this.world.coop = createInitialCoopState();
    this.world.restorationStage = 3;
    buildCoop(this.world);
    addChickenToCoop(this.world, 'golden', 'Buttercup');
    this.world.coop.hayInTrough = 10;

    this.world.barn = createInitialBarnState();
    buildBarn(this.world, 'Bramble');
    addBarnAnimal(this.world, 'goat', 'Clover');
    this.world.barn.hayInTrough = 10;

    for (let y = 11; y <= 18; y += 1) {
      for (let x = 9; x <= 16; x += 1) {
        const tile = getTile(zone, x, y);
        if (!tile) continue;
        delete tile.obstacle;
        delete tile.crop;
        delete tile.forage;
        delete tile.placeable;
        delete tile.fertilized;
        tile.ground = 'grass';
        tile.tilled = false;
        tile.watered = false;
      }
    }

    for (let y = 12; y <= 16; y += 1) {
      for (let x = 11; x <= 15; x += 1) {
        const tile = getTile(zone, x, y);
        if (!tile) continue;
        tile.tilled = true;
        tile.watered = true;
        tile.fertilized = true;
        const cropId =
          y <= 13 ? 'sunburst_melon' : y === 14 ? 'strawberry' : x >= 14 ? 'starlight_root' : 'strawberry';
        const growthDays = cropId === 'strawberry' ? 5 : 6;
        tile.crop = { id: cropId, growthDays, harvestable: true, regrowCountdown: 0 };
      }
    }

    const sprinklerTile = getTile(zone, 13, 14)!;
    delete sprinklerTile.crop;
    sprinklerTile.tilled = false;
    sprinklerTile.watered = false;
    delete sprinklerTile.fertilized;
    sprinklerTile.placeable = { id: 'sprinkler_glimmer' };

    for (const bx of [12, 14]) {
      const brazierTile = getTile(zone, bx, 14)!;
      delete brazierTile.crop;
      brazierTile.tilled = false;
      brazierTile.watered = false;
      delete brazierTile.fertilized;
      brazierTile.placeable = { id: 'winter_brazier' };
    }

    const collectorTile = getTile(zone, 9, 17)!;
    collectorTile.placeable = {
      id: 'auto_collector',
      inventory: [
        { itemId: 'egg', count: 4, quality: 1 },
        { itemId: 'golden_egg', count: 2, quality: 1 },
        { itemId: 'goat_milk', count: 3, quality: 1 },
        { itemId: 'wool', count: 3, quality: 0 },
      ],
    };
  }

  private enterWallpaperMode(config: WallpaperConfig): void {
    const scene = resolveWallpaperScene(config, new Date());
    this.wallpaperScene = scene;
    this.clearOverlayModals();
    this.inputController.clearHeldKeys();

    this.world = createInitialWorldState(1024);
    this.world.calendar = createCalendarState(2, scene.season, scene.day, scene.minuteOfDay);
    this.world.weather = scene.weather;
    this.world.activeZone = 'homestead';
    this.world.arrivalLetterRead = true;
    this.setupWallpaperWorld(scene.season);
    this.setPlayerPosition(HOMESTEAD_WALLPAPER_PLAYER.x, HOMESTEAD_WALLPAPER_PLAYER.z);
    this.world.player.facing = 'south';
    this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));
    syncNpcsToScheduleImmediate(this.world);
    this.syncBrokenBridgeWalkability();
    refreshTimedWorldDiscoveries(this.world);

    this.sceneManager.syncSeasonAndWeather(scene.season, scene.weather);
    this.sceneManager.syncZoneState(this.world);
    this.sceneManager.setWallpaperView({
      focusX: WALLPAPER_FOCUS.x,
      focusY: WALLPAPER_FOCUS.y,
      focusZ: WALLPAPER_FOCUS.z,
      worldHeight: config.worldHeight,
      drift: config.drift,
    });
    this.refreshZoneCritters(true);
    this.renderSingleFrame(0);
  }

  private setupWallpaperWorld(season: Season): void {
    if (season === 'winter') {
      this.setupWinterAutomationShowcaseWorld();
    } else {
      this.setupWallpaperCropBed(WALLPAPER_BED_CROPS[season]);
    }
    this.setupRanchBarnShowcaseWorld();
    addChickenToCoop(this.world, 'golden', 'Buttercup');
    addChickenToCoop(this.world, 'chestnut', 'Pebble');
    this.world.coop.hayInTrough = 10;
    this.world.restorationStage = 4;
    this.world.objectiveDismissed = true;
  }

  private setupWallpaperCropBed(crops: readonly [CropId, CropId, CropId, CropId]): void {
    const zone = this.world.zones.homestead;
    for (let y = 11; y <= 18; y += 1) {
      for (let x = 9; x <= 16; x += 1) {
        const tile = getTile(zone, x, y);
        if (!tile) continue;
        delete tile.obstacle;
        delete tile.crop;
        delete tile.forage;
        delete tile.placeable;
        delete tile.fertilized;
        tile.ground = 'grass';
        tile.tilled = false;
        tile.watered = false;
      }
    }
    const [back, middle, frontLeft, frontRight] = crops;
    for (let y = 12; y <= 16; y += 1) {
      for (let x = 11; x <= 15; x += 1) {
        const tile = getTile(zone, x, y);
        if (!tile) continue;
        if (x === 13 && y === 14) {
          tile.placeable = { id: 'sprinkler_glimmer' };
          continue;
        }
        const cropId = y <= 13 ? back : y === 14 ? middle : x >= 14 ? frontRight : frontLeft;
        const def = getCropDef(cropId);
        tile.tilled = true;
        tile.watered = true;
        tile.fertilized = true;
        tile.crop = {
          id: cropId,
          growthDays: def?.daysToGrow ?? 6,
          harvestable: true,
          regrowCountdown: 0,
        };
      }
    }
  }

  private syncWallpaperClock(): void {
    const config = this.wallpaperConfig;
    const current = this.wallpaperScene;
    if (!config || !current) return;
    const next = resolveWallpaperScene(config, new Date());

    if (next.season !== current.season) {
      this.enterWallpaperMode(config);
      return;
    }
    if (next.day !== current.day || next.minuteOfDay !== current.minuteOfDay) {
      this.world.calendar = advanceWallpaperCalendar(this.world.calendar, next);
      syncNpcsToScheduleImmediate(this.world);
      const discoveryEvents = refreshTimedWorldDiscoveries(this.world);
      if (discoveryEvents.length > 0) {
        this.sceneManager.handleSimEvents(discoveryEvents, this.world);
      }
    }
    if (next.weather !== current.weather) {
      this.world.weather = next.weather;
    }
    this.wallpaperScene = next;
    this.refreshZoneCritters(false);
  }

  private setupMasteryShowcaseWorld(): void {
    this.world.objectiveDismissed = true;
    this.world.restorationStage = 4;
    this.world.shrineOfferings = {
      artisan: true,
      fish: true,
      hearth: true,
      harvest: true,
    };

    this.world.coop = createInitialCoopState();
    buildCoop(this.world, 'Pip', 'golden');
    this.world.barn = createInitialBarnState();
    buildBarn(this.world, 'Bramble');

    this.world.discoveredItems = [];
    this.world.discoveredStarItems = [];
    for (const crop of CROP_LIST) {
      this.world.discoveredItems.push(crop.id);
    }
    for (const crop of CROP_LIST.slice(0, 6)) {
      this.world.discoveredStarItems.push(crop.id);
    }
    for (const fish of FISH_LIST) {
      this.world.discoveredItems.push(fish.id);
    }
    for (const fish of FISH_LIST.slice(0, 4)) {
      this.world.discoveredStarItems.push(fish.id);
    }
    for (const itemId of [
      'glimmer_bar',
      'quartz_crystal',
      'amber_relic',
      'moonstone_gem',
      'glimmer_shard',
      'golden_egg',
      'artisan_cheese',
      'woven_cloth',
      'artisan_flour',
    ]) {
      this.world.discoveredItems.push(itemId);
    }

    for (const npcId of NPC_IDS) {
      this.world.npcs[npcId].friendshipPoints = 450;
    }
    this.world.seenHeartEvents = HEART_EVENT_LIST.map((evt) => evt.id);
    this.world.unlockedRecipes = COOKING_RECIPES.map((r) => r.id);
    this.world.cookedRecipes = COOKING_RECIPES.map((r) => r.id);
    this.world.cavern.deepestFloor = 10;
    this.world.cavern.unlockedElevatorFloors = [1, 4, 7, 10];

    this.world.claimedMasteryPillars = [
      'farming',
      'fishing',
      'community',
      'culinary',
      'cavern',
    ];
    this.world.totalCropsHarvested = 48;
    this.world.totalFishCaught = 16;
    this.world.totalGoldEarned = 14800;
    this.world.player.maxStamina = 150;
    this.world.player.stamina = 150;
    this.world.player.gold = 6500;
    this.world.player.toolTiers = {
      hoe: 2,
      wateringCan: 2,
      axe: 2,
      pickaxe: 2,
      fishingRod: 1,
    };
    this.world.player.wateringCanMax = 64;
    this.world.player.wateringCanWater = 64;
  }

  private applyShowcasePlots(
    zone: ZoneState,
    showcasePlots: ReadonlyArray<{
      x: number;
      y: number;
      watered: boolean;
      crop?: { id: string; growthDays: number; harvestable: boolean };
    }>,
  ): void {
    for (const plot of showcasePlots) {
      const tile = getTile(zone, plot.x, plot.y);
      if (!tile) continue;
      delete tile.obstacle;
      delete tile.placeable;
      delete tile.forage;
      tile.ground = 'grass';
      tile.tilled = true;
      tile.watered = plot.watered;
      if (plot.crop) {
        tile.crop = {
          id: plot.crop.id,
          growthDays: plot.crop.growthDays,
          harvestable: plot.crop.harvestable,
          regrowCountdown: 0,
        };
      } else {
        delete tile.crop;
      }
    }
  }

  private syncBrokenBridgeWalkability(): void {
    const homestead = this.world.zones.homestead;
    const hasBrokenBridge = homestead.props.some((p) => p.kind === 'broken_bridge');
    if (this.world.restorationStage >= 1 && hasBrokenBridge) {
      homestead.props = homestead.props.filter((p) => p.kind !== 'broken_bridge');
    } else if (this.world.restorationStage < 1 && !hasBrokenBridge) {
      homestead.props.push({
        id: 'homestead_broken_bridge',
        kind: 'broken_bridge',
        x: 16,
        y: 28,
        width: 4,
        height: 1,
        walkable: false,
        labelKey: 'landmarks.brokenBridge',
      });
    }
  }

  setRestorationStage(stage: number): void {
    const clamped = Math.max(0, Math.min(4, Math.round(stage)));
    const { used, capacity } = gardenProgress({ ...this.world, restorationStage: clamped });
    if (used > capacity) return;
    this.world.restorationStage = clamped;
    if (clamped >= 2) {
      if (!this.world.coop.built) {
        buildCoop(this.world, 'Pip', 'chick_starter');
      }
    } else {
      this.world.coop = createInitialCoopState();
    }
    if (clamped === 4) {
      this.world.shrineOfferings = {
        artisan: true,
        fish: true,
        hearth: true,
        harvest: true,
      };
    } else {
      this.world.shrineOfferings = createInitialShrineOfferingsState();
    }
    this.syncBrokenBridgeWalkability();
    this.sceneManager.syncZoneState(this.world);
    this.syncGarden();
    this.syncStore(null);
    this.syncQATelemetry(true);
    this.renderSingleFrame(0);
  }

  private clearOverlayModals(): void {
    this.closeWildsong();
    this.primaryHoldRepeat = null;
    if (this.restingBench !== null) {
      this.sceneManager.cameraRig.setZoom(this.restingBench.savedZoom, true);
      this.restingBench = null;
      gameStore.getState().setRestBench(false);
    }
    this.activeHeartEvent = null;
    this.activeDialogue = null;
    this.bulletinOpen = false;
    this.shopModal = null;
    this.journalOpen = false;
    this.chestModal = null;
    this.restorationModalStage = null;
    this.cavernElevatorOpen = false;
    this.windmillModalOpen = false;
    this.kitchenModalOpen = false;
    this.curioDisplayModalOpen = false;
    this.celebrationOpen = false;
    this.festivalModalOpen = false;
    this.sleepConfirmOpen = false;
    this.sceneManager.setCelebrationActive(false);
    gameStore.getState().setActiveHeartEvent(null);
    gameStore.getState().setDialogue(null);
    gameStore.getState().setBulletinOpen(false);
    gameStore.getState().setShopModal(null);
    gameStore.getState().setJournalModal(false);
    gameStore.getState().setChestModal(null);
    gameStore.getState().setRestorationModalStage(null);
    gameStore.getState().setCavernElevatorOpen(false);
    gameStore.getState().setWindmillModalOpen(false);
    gameStore.getState().setKitchenModalOpen(false);
    gameStore.getState().setCurioDisplayModalOpen(false);
    gameStore.getState().setCelebrationOpen(false);
    gameStore.getState().setFestivalModal(false, null);
    gameStore.getState().setSleepConfirmOpen(false);
  }

  private syncPlayerPositionToWorld(): void {
    this.world.player.x = Math.floor(this.playerX);
    this.world.player.y = Math.floor(this.playerZ);
    this.world.player.subX = this.playerX;
    this.world.player.subY = this.playerZ;
  }

  private facePlayerTowardTile(tx: number, ty: number): void {
    const dx = tx + 0.5 - this.playerX;
    const dz = ty + 0.5 - this.playerZ;
    if (Math.hypot(dx, dz) > 0.05) {
      this.sceneManager.characterRig.snapFacingYaw(Math.atan2(dx, dz));
      this.world.player.facing = this.sceneManager.characterRig.getFacingDirection();
    }
  }

  private selectHotbarSlot(slotIndex: number): void {
    if (this.isGameplayPaused() || this.restingBench !== null) return;
    this.primaryHoldRepeat = null;
    if (this.fishingState.phase !== 'idle' && this.fishingState.phase !== 'charging') {
      return;
    }
    if (this.fishingState.phase === 'charging') {
      cancelFishing(this.fishingState, this.world);
    }
    if (selectHotbarSlot(this.world.player, slotIndex)) {
      resetExhaustionGuard(this.exhaustionGuard);
      void this.sceneManager.audioEngine.unlock();
      this.sceneManager.foleySynth.playUiClick();
      const zone = getActiveZone(this.world);
      const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
      this.syncStore(hovered);
      this.syncQATelemetry(true);
    }
  }

  private cycleHotbarSlot(delta: number): void {
    if (this.isGameplayPaused() || this.restingBench !== null) return;
    if (this.fishingState.phase !== 'idle' && this.fishingState.phase !== 'charging') {
      return;
    }
    const next = ((this.world.player.selectedSlot + delta) % HOTBAR_SIZE + HOTBAR_SIZE) % HOTBAR_SIZE;
    this.selectHotbarSlot(next);
  }

  private cycleHotbarRow(direction: 1 | -1 = 1): void {
    if (this.isGameplayPaused() || this.restingBench !== null) return;
    if (this.fishingState.phase !== 'idle' && this.fishingState.phase !== 'charging') {
      return;
    }
    if (this.fishingState.phase === 'charging') {
      cancelFishing(this.fishingState, this.world);
    }
    this.toolChargeState = null;
    this.primaryHoldRepeat = null;
    if (rotateInventoryRows(this.world.player.inventory, direction)) {
      resetExhaustionGuard(this.exhaustionGuard);
      void this.sceneManager.audioEngine.unlock();
      this.sceneManager.foleySynth.playUiClick();
      const zone = getActiveZone(this.world);
      const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
      this.syncStore(hovered);
      this.syncQATelemetry(true);
    }
  }

  private toggleMute(): void {
    void this.sceneManager.audioEngine.unlock();
    this.guestVoice.stop();
    this.sceneManager.audioEngine.toggleMute();
    this.updateScore(0);
    this.sceneManager.foleySynth.playUiClick();
    this.syncAudioToStore();
  }

  private syncAudioToStore(): void {
    const engine = this.sceneManager.audioEngine;
    gameStore.getState().setAudioState({
      muted: engine.isMuted(),
      masterVolume: engine.getMasterVolume(),
      musicVolume: engine.getMusicVolume(),
      sfxVolume: engine.getSfxVolume(),
    });
  }

  private togglePauseModal(): void {
    if (this.garden || this.guest) return;
    if (this.dayEndLedgerOpen) {
      return;
    }
    if (this.restingBench !== null) {
      this.exitRestBench();
      return;
    }
    if (this.sleepConfirmOpen) {
      this.cancelSleep();
      return;
    }
    if (this.fishingState.phase === 'caught') {
      this.dismissFishingCatch();
      return;
    }
    if (this.fishingState.phase !== 'idle') {
      this.sceneManager.foleySynth.playUiClick();
      const res = cancelFishing(this.fishingState, this.world);
      this.applySimResult(res);
      return;
    }
    if (this.festivalModalOpen) {
      this.closeFestivalModal();
      return;
    }
    if (this.celebrationOpen) {
      this.closeCelebration();
      return;
    }
    if (this.windmillModalOpen) {
      this.closeWindmillModal();
      return;
    }
    if (this.cavernElevatorOpen) {
      this.closeCavernElevator();
      return;
    }
    if (this.kitchenModalOpen) {
      this.closeKitchenModal();
      return;
    }
    if (this.curioDisplayModalOpen) {
      this.closeCurioDisplayModal();
      return;
    }
    if (this.restorationModalStage !== null) {
      this.closeRestorationModal();
      return;
    }
    if (this.activeHeartEvent !== null) {
      this.closeHeartEvent();
      return;
    }
    if (this.activeDialogue) {
      this.closeDialogue();
      return;
    }
    if (this.shopModal !== null) {
      this.closeShop();
      return;
    }
    if (this.chestModal !== null) {
      this.closeChest();
      return;
    }
    if (this.journalOpen) {
      this.closeJournal();
      return;
    }
    if (this.bulletinOpen) {
      this.closeBulletin();
      return;
    }
    if (this.worldMapOpen) {
      this.closeWorldMap();
      return;
    }
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    if (this.pauseModalOpen) {
      this.closePauseModal();
    } else {
      this.openPauseModal();
    }
  }

  private dismissFishingCatch(): void {
    if (this.fishingState.phase !== 'caught') {
      return;
    }
    this.sceneManager.foleySynth.playUiClick();
    dismissFishingResult(this.fishingState);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private toggleWorldMap(): void {
    if (this.garden || this.guest) return;
    if (
      this.titleScreenOpen ||
      this.arrivalLetterOpen ||
      this.photoModeOpen ||
      this.restingBench !== null ||
      this.dayEndLedgerOpen ||
      this.pauseModalOpen ||
      this.bulletinOpen ||
      this.shopModal !== null ||
      this.journalOpen ||
      this.chestModal !== null ||
      this.restorationModalStage !== null ||
      this.cavernElevatorOpen ||
      this.windmillModalOpen ||
      this.kitchenModalOpen ||
      this.curioDisplayModalOpen ||
      this.celebrationOpen ||
      this.festivalModalOpen ||
      this.sleepConfirmOpen ||
      this.activeHeartEvent !== null ||
      this.activeDialogue
    ) {
      return;
    }
    if (this.fishingState.phase !== 'idle' && this.fishingState.phase !== 'charging') {
      return;
    }
    if (this.fishingState.phase === 'charging') {
      cancelFishing(this.fishingState, this.world);
    }
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    if (this.worldMapOpen) {
      this.closeWorldMap();
    } else {
      this.openWorldMap();
    }
  }

  private openWorldMap(): void {
    this.worldMapOpen = true;
    this.primaryHoldRepeat = null;
    this.inputController.clearHeldKeys();
    gameStore.getState().setWorldMapOpen(true);
    gameStore.getState().setPaused(true);
    this.syncStore(null);
  }

  private closeWorldMap(): void {
    this.worldMapOpen = false;
    gameStore.getState().setWorldMapOpen(false);
    gameStore.getState().setPaused(this.paused || this.pauseModalOpen || this.dayEndLedgerOpen);
    this.syncStore(null);
  }

  private openPauseModal(): void {
    this.guestVoice.stop();
    this.pauseModalOpen = true;
    this.primaryHoldRepeat = null;
    this.inputController.clearHeldKeys();
    gameStore.getState().setPauseModalOpen(true);
    gameStore.getState().setPaused(true);
    void this.refreshSlotList();
  }

  private closePauseModal(): void {
    this.pauseModalOpen = false;
    gameStore.getState().setPauseModalOpen(false);
    gameStore.getState().setPaused(this.paused || this.worldMapOpen || this.dayEndLedgerOpen);
  }

  private openSleepConfirm(): void {
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.sleepConfirmOpen = true;
    this.inputController.clearHeldKeys();
    gameStore.getState().setSleepConfirmOpen(true);
    this.syncStore(null);
  }

  private confirmSleep(): void {
    if (!this.sleepConfirmOpen) return;
    this.sceneManager.foleySynth.playUiClick();
    this.sleepConfirmOpen = false;
    gameStore.getState().setSleepConfirmOpen(false);
    this.triggerSleep(false);
  }

  private cancelSleep(): void {
    if (!this.sleepConfirmOpen) return;
    this.sceneManager.foleySynth.playUiClick();
    this.sleepConfirmOpen = false;
    gameStore.getState().setSleepConfirmOpen(false);
    this.syncStore(null);
  }

  private enterRestBench(prop: ZoneLayoutProp): void {
    if (this.isGameplayPaused() || this.fishingState.phase !== 'idle') {
      return;
    }
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.primaryHoldRepeat = null;
    this.clearOverlayModals();
    this.inputController.clearHeldKeys();

    const savedZoom = this.sceneManager.cameraRig.targetWorldHeight;
    const benchZoom = Math.max(9, savedZoom - 2.5);
    this.sceneManager.cameraRig.setZoom(benchZoom, this.accessibility.reducedMotion);
    this.world.player.facing = 'south';
    this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('south'));

    this.restingBench = {
      propId: prop.id,
      zoneId: this.world.activeZone,
      labelKey: prop.labelKey ?? 'landmarks.restBench',
      seatX: prop.x + prop.width * 0.5,
      seatZ: prop.y + 0.54,
      savedZoom,
    };
    gameStore.getState().setRestBench(true, this.restingBench.labelKey);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private exitRestBench(playClick = true, immediateZoom = false): void {
    if (!this.restingBench) return;
    const savedZoom = this.restingBench.savedZoom;
    this.restingBench = null;
    this.sceneManager.cameraRig.setZoom(savedZoom, immediateZoom || this.accessibility.reducedMotion);
    gameStore.getState().setRestBench(false);
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private restOnBenchAction(): void {
    if (!this.restingBench) return;
    void this.sceneManager.audioEngine.unlock();
    this.syncPlayerPositionToWorld();
    const prevStamina = this.world.player.stamina;
    const res = restOnBench(this.world, REST_BENCH_ADVANCE_MINUTES);
    if (!res.changed) {
      this.sceneManager.foleySynth.playUiClick();
      if (res.toastKey) {
        this.showToast(res.toastKey);
      }
      this.syncStore(null);
      return;
    }

    this.resetLateNightWarnState();
    this.sceneManager.syncPlaceablesAndCoop(this.world);
    this.refreshZoneCritters(true);
    this.applySimResult(res);
    this.checkStaminaWarningTransition(prevStamina, this.world.player.stamina);
    gameStore.getState().triggerRestFadePulse();
    this.renderSingleFrame(0);
  }

  openShop(shop: ShopModalKind): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.shopModal = shop;
    this.inputController.clearHeldKeys();
    gameStore.getState().setShopModal(shop);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeShop(playClick = true): void {
    if (this.shopModal === null) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.shopModal = null;
    gameStore.getState().setShopModal(null);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private canUseWardrobe(): boolean {
    return !this.disposed && this.journalOpen && this.journalTab === 'inventory' &&
      !this.garden && !this.hasBlockingOverlay(true) &&
      gameStore.getState().activeSaveSlot === this.activeSaveSlot;
  }

  openJournal(tab: JournalTabKind = 'inventory'): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.journalOpen = true;
    this.journalTab = tab;
    this.inputController.clearHeldKeys();
    gameStore.getState().setJournalModal(true, tab);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private toggleJournal(tab: 'inventory' | 'crafting' = 'inventory'): void {
    if (
      this.titleScreenOpen ||
      this.arrivalLetterOpen ||
      this.photoModeOpen ||
      this.restingBench !== null ||
      this.dayEndLedgerOpen ||
      this.pauseModalOpen ||
      this.worldMapOpen ||
      this.bulletinOpen ||
      this.shopModal !== null ||
      this.chestModal !== null ||
      this.restorationModalStage !== null ||
      this.cavernElevatorOpen ||
      this.windmillModalOpen ||
      this.kitchenModalOpen ||
      this.curioDisplayModalOpen ||
      this.celebrationOpen ||
      this.festivalModalOpen ||
      this.sleepConfirmOpen ||
      this.activeHeartEvent !== null ||
      this.activeDialogue
    ) {
      return;
    }
    if (this.fishingState.phase !== 'idle' && this.fishingState.phase !== 'caught') {
      return;
    }
    if (this.journalOpen) {
      if (tab !== this.journalTab && tab === 'crafting') {
        this.sceneManager.foleySynth.playUiClick();
        this.journalTab = tab;
        gameStore.getState().setJournalModal(true, tab);
      } else {
        this.closeJournal();
      }
    } else {
      this.openJournal(tab);
    }
  }

  private closeJournal(playClick = true): void {
    if (!this.journalOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.journalOpen = false;
    gameStore.getState().setJournalModal(false);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private openChest(target: ChestModalTarget): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.chestModal = target;
    this.inputController.clearHeldKeys();
    gameStore.getState().setChestModal(target);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeChest(playClick = true): void {
    if (!this.chestModal) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.chestModal = null;
    gameStore.getState().setChestModal(null);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  openRestorationModal(stage: 1 | 2 | 3 | 4): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.restorationModalStage = stage;
    this.inputController.clearHeldKeys();
    gameStore.getState().setRestorationModalStage(stage);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeRestorationModal(playClick = true): void {
    if (this.restorationModalStage === null) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.restorationModalStage = null;
    gameStore.getState().setRestorationModalStage(null);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  openCavernElevator(): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.cavernElevatorOpen = true;
    this.inputController.clearHeldKeys();
    gameStore.getState().setCavernElevatorOpen(true);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeCavernElevator(playClick = true): void {
    if (!this.cavernElevatorOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.cavernElevatorOpen = false;
    gameStore.getState().setCavernElevatorOpen(false);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private enterCavernAtFloor(floor: number): void {
    const targetFloor = Math.max(1, Math.min(CAVERN_MAX_FLOOR, floor));
    this.zonePortalCooldown = 0.8;
    this.inputController.clearHeldKeys();
    this.sceneManager.startZoneTransition(() => {
      const res = enterCavernFloor(this.world, targetFloor);
      this.fishingState = createFishingState();
      this.sceneManager.fishingFX.clear();
      delete this.world.morningNoteKey;
      gameStore.getState().setMorningNoteKey(null);
      this.playerX = this.world.player.subX ?? this.world.player.x + 0.5;
      this.playerZ = this.world.player.subY ?? this.world.player.y + 0.5;
      this.world.player.facing = 'north';
      this.sceneManager.characterRig.snapFacingYaw(facingToYawRad('north'));
      this.sceneManager.handleSimEvents(res.events, this.world);
      this.syncAudioEnvironment();
      this.syncStore(null);
      this.syncQATelemetry(true);
    });
  }

  private selectCavernElevatorFloor(floor: number): void {
    if (!this.world.cavern.unlockedElevatorFloors.includes(floor)) {
      return;
    }
    this.sceneManager.foleySynth.playUiClick();
    this.closeCavernElevator(false);
    this.enterCavernAtFloor(floor);
  }

  private exitCavernToQuarry(): void {
    this.closeCavernElevator(false);
    const cavern = this.world.zones.cavern;
    const quarryPortal = cavern?.portals.find((p) => p.targetZone === 'quarry');
    if (quarryPortal) {
      this.activatePortal(quarryPortal);
    }
  }

  private handleCrackSmithyGeode(): void {
    this.sceneManager.foleySynth.playUiClick();
    const res = crackGeode(this.world);
    if (res.changed && res.rewardItemId) {
      this.lastCrackedGeodeSeq += 1;
      gameStore.getState().setLastCrackedGeode({
        itemId: res.rewardItemId,
        count: res.rewardCount ?? 1,
        seq: this.lastCrackedGeodeSeq,
      });
      const def = getItemDef(res.rewardItemId);
      if (def) {
        const locale = gameStore.getState().locale;
        this.showToast('toasts.geodeCracked', {
          item: translateKey(locale, def.nameKey),
          count: res.rewardCount ?? 1,
        });
      }
    }
    this.applySimResult(res);
  }

  openWindmillModal(): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.windmillModalOpen = true;
    this.inputController.clearHeldKeys();
    gameStore.getState().setWindmillModalOpen(true);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeWindmillModal(playClick = true): void {
    if (!this.windmillModalOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.windmillModalOpen = false;
    gameStore.getState().setWindmillModalOpen(false);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  openKitchenModal(): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.kitchenModalOpen = true;
    this.inputController.clearHeldKeys();
    gameStore.getState().setKitchenModalOpen(true);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeKitchenModal(playClick = true): void {
    if (!this.kitchenModalOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.kitchenModalOpen = false;
    gameStore.getState().setKitchenModalOpen(false);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  openCelebration(playClick = true): void {
    void this.sceneManager.audioEngine.unlock();
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.celebrationOpen = true;
    this.sceneManager.setCelebrationActive(true);
    this.inputController.clearHeldKeys();
    gameStore.getState().setCelebrationOpen(true);
    this.renderSingleFrame(0);
  }

  openCurioDisplayModal(): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.curioDisplayModalOpen = true;
    this.inputController.clearHeldKeys();
    gameStore.getState().setCurioDisplayModalOpen(true);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeCurioDisplayModal(playClick = true): void {
    if (!this.curioDisplayModalOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.curioDisplayModalOpen = false;
    gameStore.getState().setCurioDisplayModalOpen(false);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeCelebration(playClick = true): void {
    if (!this.celebrationOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.celebrationOpen = false;
    this.sceneManager.setCelebrationActive(false);
    gameStore.getState().setCelebrationOpen(false);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  openFestivalModal(): void {
    const activeFest = getActiveFestivalInZone(this.world);
    if (!activeFest) {
      this.sceneManager.foleySynth.playUiClick();
      const locale = gameStore.getState().locale;
      const dayFest = getActiveFestival(this.world);
      if (dayFest) {
        this.showToast('festivals.headToVenueToast', {
          festival: translateKey(locale, dayFest.nameKey),
          venue: translateKey(locale, `zones.${dayFest.venue}`),
        });
      } else if (
        this.world.calendar.day === FESTIVAL_DAY &&
        this.world.calendar.minuteOfDay < FESTIVAL_START_MINUTE
      ) {
        const todayFest = getFestivalForSeason(this.world.calendar.season);
        this.showToast('festivals.startsAtTenToast', {
          festival: translateKey(locale, todayFest.nameKey),
          venue: translateKey(locale, `zones.${todayFest.venue}`),
        });
      } else {
        this.showToast('festivals.notActiveNow');
      }
      return;
    }
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.festivalModalOpen = true;
    this.inputController.clearHeldKeys();
    gameStore.getState().setFestivalModal(true, null);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeFestivalModal(playClick = true): void {
    if (!this.festivalModalOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.festivalModalOpen = false;
    gameStore.getState().setFestivalModal(false, null);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private handleFestivalActionResult(res: FestivalParticipationResult): void {
    if (res.changed) {
      if (res.festivalId === 'lantern_night') {
        this.sceneManager.triggerFestivalLanterns(14.0);
      }
      gameStore.getState().setFestivalModal(true, res);
    }
    this.applySimResult(res);
  }

  private playFestivalAudioCue(cue: FestivalAudioCue): void {
    void this.sceneManager.audioEngine.unlock();
    const foley = this.sceneManager.foleySynth;
    if (cue.kind === 'petal_catch') {
      foley.playFestivalPetalCatch(cue.itemKind);
    } else if (cue.kind === 'derby_cast') {
      foley.playFestivalDerbyCast(cue.caught);
    } else if (cue.kind === 'judge_verdict') {
      foley.playFestivalJudgeVerdict(cue.tier);
    } else if (cue.kind === 'lantern_release') {
      foley.playFestivalLanternRelease(cue.rating);
    }
  }

  private swapInventorySlots(fromIndex: number, toIndex: number): void {
    if (
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      fromIndex >= INVENTORY_SIZE ||
      toIndex < 0 ||
      toIndex >= INVENTORY_SIZE ||
      fromIndex === toIndex
    ) {
      return;
    }
    this.sceneManager.foleySynth.playUiClick();
    const a = this.world.player.inventory[fromIndex] ?? null;
    const b = this.world.player.inventory[toIndex] ?? null;
    this.world.player.inventory[fromIndex] = b;
    this.world.player.inventory[toIndex] = a;
    this.syncStore(null);
  }

  private sortInventory(): void {
    const changed = sortInventoryByCategory(this.world.player.inventory);
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.syncStore(null);
    this.syncQATelemetry(true);
    this.showToast(changed ? 'journal.inventorySorted' : 'journal.inventoryAlreadySorted');
  }

  private quickStackChest(): void {
    if (!this.chestModal) return;
    const res = quickStackToChest(
      this.world,
      this.chestModal.zone,
      this.chestModal.x,
      this.chestModal.y,
    );
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    if (res.movedCount > 0) {
      this.syncStore(null);
      this.syncQATelemetry(true);
      this.showToast('chest.quickStackDone', { count: res.movedCount });
      return;
    }
    this.applySimResult(res);
  }

  private async refreshSlotList(): Promise<void> {
    const slots = await this.persistence.listSlots();
    if (!this.disposed) {
      gameStore.getState().setSaveSlots(slots);
    }
  }

  private resetLateNightWarnState(): void {
    this.lateNightWarnState = {
      totalDay: this.world.calendar.totalDay,
      warned: this.world.calendar.minuteOfDay >= LATE_NIGHT_WARN_MINUTE,
      urgent: this.world.calendar.minuteOfDay >= LATE_NIGHT_URGENT_MINUTE,
    };
  }

  private checkLateNightWarning(prevMinute: number, nextMinute: number): void {
    if (this.lateNightWarnState.totalDay !== this.world.calendar.totalDay) {
      this.resetLateNightWarnState();
    }
    const level = getCrossedLateNightWarning(prevMinute, nextMinute);
    if (level === 'urgent' && !this.lateNightWarnState.urgent) {
      this.lateNightWarnState.urgent = true;
      this.lateNightWarnState.warned = true;
      this.showToast('toasts.lateNightUrgent', undefined, undefined, 'danger');
    } else if (level === 'warn' && !this.lateNightWarnState.warned) {
      this.lateNightWarnState.warned = true;
      this.showToast('toasts.lateNightWarn', undefined, undefined, 'warn');
    }
  }

  private checkStaminaWarningTransition(prevStamina: number, nextStamina: number): void {
    if (nextStamina > prevStamina) {
      resetExhaustionGuard(this.exhaustionGuard);
    }
    const crossed = getCrossedStaminaWarning(
      prevStamina,
      nextStamina,
      this.world.player.maxStamina,
    );
    if (crossed === 'low') {
      this.sceneManager.foleySynth.playStaminaLowWarn();
      this.showToast('toasts.lowStaminaWarn', undefined, undefined, 'warn');
    } else if (crossed === 'critical') {
      this.primaryHoldRepeat = null;
      this.sceneManager.foleySynth.playStaminaCriticalWarn();
      this.sceneManager.spawnFatigueSweat(this.world, this.playerX, this.playerZ);
      this.showToast('toasts.criticalStaminaWarn', undefined, undefined, 'danger');
    }
  }

  private triggerExhaustionGuardFeedback(): void {
    this.primaryHoldRepeat = null;
    this.sceneManager.foleySynth.playStaminaCriticalWarn();
    this.sceneManager.spawnFatigueSweat(this.world, this.playerX, this.playerZ);
    gameStore.getState().bumpStaminaGuardPulse();
    this.showToast('toasts.staminaExhaustionGuard', undefined, undefined, 'danger');
  }

  private showToast(
    messageKey: string,
    params?: Record<string, string | number>,
    titleKey?: string,
    tone: ToastTone = 'default',
  ): void {
    this.toastSeq += 1;
    const toastId = this.toastSeq;
    gameStore.getState().setToast({
      id: toastId,
      messageKey,
      ...(params ? { params } : {}),
      ...(titleKey ? { titleKey } : {}),
      ...(tone !== 'default' ? { tone } : {}),
    });

    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
    }
    this.toastTimerId = window.setTimeout(() => {
      this.toastTimerId = null;
      if (gameStore.getState().toast?.id === toastId) {
        gameStore.getState().setToast(null);
      }
    }, 3200);
  }

  private maybeStartPrimaryHoldRepeat(
    source: 'pointer' | 'keyboard',
    isRepeat: boolean,
    slotIndex: number,
    itemId: string,
    interval: number | null,
  ): void {
    if (
      isRepeat ||
      interval === null ||
      this.isGameplayPaused() ||
      this.toolChargeState?.active ||
      this.fishingState.phase !== 'idle' ||
      this.world.player.selectedSlot !== slotIndex ||
      getSelectedItem(this.world.player)?.itemId !== itemId
    ) {
      return;
    }
    this.primaryHoldRepeat = {
      source,
      slotIndex,
      itemId,
      cooldown: interval,
    };
  }

  private handlePrimaryAction(
    source: 'pointer' | 'keyboard' = 'keyboard',
    isRepeat = false,
    shiftHeld = false,
  ): void {
    if (this.isGameplayPaused() || this.restingBench !== null) return;
    if (!isRepeat) {
      this.primaryHoldRepeat = null;
    }
    void this.sceneManager.audioEngine.unlock();
    this.syncPlayerPositionToWorld();

    if (isRepeat) {
      if (this.fishingState.phase !== 'idle') {
        return;
      }
    } else {
      if (this.fishingState.phase === 'caught') {
        this.dismissFishingCatch();
        return;
      }
      if (this.fishingState.phase === 'bite_alert') {
        const res = hookBitingFish(
          this.fishingState,
          this.world,
          this.accessibility.fishingAssist,
        );
        setFishingReelInput(this.fishingState, true);
        this.reelTickTimer = 0.09;
        this.applySimResult(res);
        return;
      }
      if (this.fishingState.phase === 'reeling') {
        setFishingReelInput(this.fishingState, true);
        return;
      }
      if (this.fishingState.phase === 'waiting_bite') {
        if (this.fishingState.phaseElapsed > 0.35) {
          const res = cancelFishing(this.fishingState, this.world);
          this.applySimResult(res);
        }
        return;
      }
      if (this.fishingState.phase === 'charging' || this.fishingState.phase === 'casting') {
        return;
      }
      if (this.fishingState.phase === 'escaped') {
        dismissFishingResult(this.fishingState);
      }
    }

    const selected = getSelectedItem(this.world.player);
    if (!selected) return;
    const itemDef = getItemDef(selected.itemId);
    if (!itemDef) return;
    const repeatInterval = getPrimaryHoldRepeatInterval(itemDef, this.world.player.toolTiers);
    if (isRepeat && repeatInterval === null) {
      return;
    }

    if (isEdibleItem(selected.itemId)) {
      const prevStamina = this.world.player.stamina;
      const res = eatSelectedItem(this.world);
      this.applySimResult(res);
      this.checkStaminaWarningTransition(prevStamina, this.world.player.stamina);
      return;
    }

    const zone = getActiveZone(this.world);
    const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);

    if (itemDef.toolKind === 'fishing_rod') {
      let castTarget: { x: number; y: number };
      if (hovered && isInBounds(zone, hovered.x, hovered.y)) {
        const hoveredTile = getTile(zone, hovered.x, hovered.y);
        const dist = Math.hypot(hovered.x + 0.5 - this.playerX, hovered.y + 0.5 - this.playerZ);
        if (source === 'pointer' || (hoveredTile?.ground === 'water' && dist <= 5.0)) {
          castTarget = { x: hovered.x, y: hovered.y };
        } else {
          castTarget = getFacingTile(this.world.player, zone);
        }
      } else {
        castTarget = getFacingTile(this.world.player, zone);
      }
      if (getTile(zone, castTarget.x, castTarget.y)?.placeable?.id === 'garden') {
        this.showToast('garden.editHint');
        return;
      }
      const res = beginFishingCharge(this.fishingState, this.world, castTarget.x, castTarget.y);
      if (res.changed) {
        this.sceneManager.characterRig.snapFacingYaw(facingToYawRad(this.world.player.facing));
      }
      this.applySimResult(res);
      return;
    }

    const planting = itemDef.category === 'seed' || itemDef.toolKind === 'hoe' || itemDef.toolKind === 'watering_can';
    const fallback = planting ? fieldTarget(this.world) : getFacingTile(this.world.player, zone);
    const target = hovered?.inRange ? hovered : fallback;
    if (getTile(zone, target.x, target.y)?.placeable?.id === 'garden') {
      this.primaryHoldRepeat = null;
      this.showToast('garden.editHint');
      return;
    }

    if (itemDef.id === 'rich_compost') {
      const res = applyRichCompost(this.world, target.x, target.y);
      if (isRepeat && !res.changed) {
        return;
      }
      this.facePlayerTowardTile(target.x, target.y);
      this.applySimResult(res);
      this.maybeStartPrimaryHoldRepeat(
        source,
        isRepeat,
        this.world.player.selectedSlot,
        selected.itemId,
        repeatInterval,
      );
      return;
    }

    if (itemDef.category === 'seed') {
      const res = plantSeedOnTile(this.world, target.x, target.y);
      if (isRepeat && !res.changed) {
        return;
      }
      this.facePlayerTowardTile(target.x, target.y);
      this.applySimResult(res);
      this.maybeStartPrimaryHoldRepeat(
        source,
        isRepeat,
        this.world.player.selectedSlot,
        selected.itemId,
        repeatInterval,
      );
      return;
    }

    if (itemDef.category === 'placeable') {
      this.facePlayerTowardTile(target.x, target.y);
      const res = placeCraftableOnTile(this.world, target.x, target.y);
      if (res.changed) {
        this.sceneManager.foleySynth.playPlaceablePlace();
        this.sceneManager.syncPlaceablesAndCoop(this.world);
      }
      this.applySimResult(res);
      return;
    }

    if (itemDef.category === 'tool') {
      const toolKind = itemDef.toolKind;
      if (toolKind === 'bug_net') {
        if (isRepeat) {
          return;
        }
        const { isStrolling } = this.inputController.getMovementVelocity();
        this.facePlayerTowardTile(target.x, target.y);
        const catchRes = attemptCatchCritter(
          this.world,
          this.zoneCritters,
          target.x + 0.5,
          target.y + 0.5,
          isStrolling || shiftHeld,
        );
        this.applySimResult(catchRes);
        const caughtEv = catchRes.events.find((ev) => ev.type === 'CRITTER_CAUGHT');
        if (caughtEv && caughtEv.type === 'CRITTER_CAUGHT') {
          const def = getCritterDef(caughtEv.critterId);
          if (def) {
            const locale = gameStore.getState().locale;
            this.showToast(
              caughtEv.quality === 1 ? 'toasts.critterCaughtStar' : 'toasts.critterCaught',
              { item: translateKey(locale, def.nameKey) },
            );
          }
        }
        return;
      }

      let effectiveTarget = target;
      let effectiveTile = getTile(zone, effectiveTarget.x, effectiveTarget.y);
      let isWellTile = zone.props.some(
        (p) =>
          p.kind === 'stone_well' &&
          effectiveTarget.x >= p.x &&
          effectiveTarget.x < p.x + p.width &&
          effectiveTarget.y >= p.y &&
          effectiveTarget.y < p.y + p.height,
      );

      if (
        toolKind === 'watering_can' &&
        effectiveTile?.ground !== 'water' &&
        !isWellTile &&
        !(effectiveTile?.tilled && !effectiveTile.watered)
      ) {
        const nearbyWell = zone.props.find(
          (p) =>
            p.kind === 'stone_well' &&
            distanceToBox(this.playerX, this.playerZ, p.x, p.y, p.width, p.height) <= 1.55,
        );
        if (nearbyWell) {
          effectiveTarget = { x: nearbyWell.x, y: nearbyWell.y };
          effectiveTile = getTile(zone, effectiveTarget.x, effectiveTarget.y);
          isWellTile = true;
        }
      }

      const isRefillTarget =
        toolKind === 'watering_can' && (effectiveTile?.ground === 'water' || isWellTile);

      if (isRepeat && isRefillTarget) {
        return;
      }

      if (toolKind === 'hoe' || toolKind === 'watering_can') {
        const tier =
          toolKind === 'hoe'
            ? this.world.player.toolTiers.hoe
            : this.world.player.toolTiers.wateringCan;

        if (
          tier >= 1 &&
          !isRefillTarget &&
          zone.id !== 'farmhouse' &&
          isWithinToolReach(this.world.player, effectiveTarget.x, effectiveTarget.y)
        ) {
          if (isRepeat) {
            return;
          }
          const chargeCost = estimateToolActionStaminaCost(
            this.world,
            effectiveTarget.x,
            effectiveTarget.y,
            tier,
          );
          let exhaustionOverrideConfirmed = false;
          if (chargeCost > 0 && this.world.player.stamina <= chargeCost) {
            const decision = evaluateExhaustionGuard({
              currentStamina: this.world.player.stamina,
              actionStaminaCost: chargeCost,
              isRepeat: false,
              nowMs: Date.now(),
              state: this.exhaustionGuard,
            });
            if (!decision.allow) {
              this.triggerExhaustionGuardFeedback();
              return;
            }
            exhaustionOverrideConfirmed = true;
          }
          this.facePlayerTowardTile(effectiveTarget.x, effectiveTarget.y);
          this.toolChargeState = {
            active: true,
            elapsed: 0,
            toolKind,
            tier,
            targetX: effectiveTarget.x,
            targetY: effectiveTarget.y,
            exhaustionOverrideConfirmed,
          };
          return;
        }
      }

      const actionCost = estimateToolActionStaminaCost(
        this.world,
        effectiveTarget.x,
        effectiveTarget.y,
        0,
      );
      const decision = evaluateExhaustionGuard({
        currentStamina: this.world.player.stamina,
        actionStaminaCost: actionCost,
        isRepeat,
        nowMs: Date.now(),
        state: this.exhaustionGuard,
      });
      if (!decision.allow) {
        this.triggerExhaustionGuardFeedback();
        return;
      }
      if (decision.stopHoldRepeat) {
        this.primaryHoldRepeat = null;
      }

      const prevStamina = this.world.player.stamina;
      const res = useToolOnFootprint(this.world, effectiveTarget.x, effectiveTarget.y, 0);
      if (isRepeat && !res.changed) {
        return;
      }
      this.facePlayerTowardTile(effectiveTarget.x, effectiveTarget.y);
      if (!res.changed && !res.toastKey) {
        this.sceneManager.characterRig.triggerToolSwing(
          itemDef.id,
          effectiveTarget.x + 0.5,
          effectiveTarget.y + 0.5,
          0,
        );
        if (itemDef.toolKind === 'sickle') {
          this.sceneManager.foleySynth.playSickleSwish();
        }
      } else {
        this.applySimResult(res);
        if (isRefillTarget && res.changed) {
          this.showToast('toasts.wateringCanRefilled');
        }
      }
      if (!isRefillTarget && !decision.stopHoldRepeat) {
        this.maybeStartPrimaryHoldRepeat(
          source,
          isRepeat,
          this.world.player.selectedSlot,
          selected.itemId,
          repeatInterval,
        );
      }
      this.checkStaminaWarningTransition(prevStamina, this.world.player.stamina);
    }
  }

  private handlePrimaryRelease(): void {
    this.primaryHoldRepeat = null;
    if (this.toolChargeState?.active) {
      const charge = this.toolChargeState;
      this.toolChargeState = null;
      const chargeTier: ToolTier =
        charge.elapsed >= AOE_CHARGE_GOLD_SEC && charge.tier >= 2
          ? 2
          : charge.elapsed >= AOE_CHARGE_COPPER_SEC
            ? 1
            : 0;
      if (!charge.exhaustionOverrideConfirmed) {
        const releaseCost = estimateToolActionStaminaCost(
          this.world,
          charge.targetX,
          charge.targetY,
          chargeTier,
        );
        const decision = evaluateExhaustionGuard({
          currentStamina: this.world.player.stamina,
          actionStaminaCost: releaseCost,
          isRepeat: false,
          nowMs: Date.now(),
          state: this.exhaustionGuard,
        });
        if (!decision.allow) {
          this.triggerExhaustionGuardFeedback();
          return;
        }
      }
      this.facePlayerTowardTile(charge.targetX, charge.targetY);
      const prevStamina = this.world.player.stamina;
      const res = useToolOnFootprint(this.world, charge.targetX, charge.targetY, chargeTier);
      if (!res.changed && !res.toastKey) {
        this.sceneManager.characterRig.triggerToolSwing(
          charge.toolKind === 'hoe' ? 'tool_hoe' : 'tool_watering_can',
          charge.targetX + 0.5,
          charge.targetY + 0.5,
          chargeTier,
        );
        return;
      }
      this.applySimResult(res);
      this.checkStaminaWarningTransition(prevStamina, this.world.player.stamina);
      return;
    }
    if (this.fishingState.phase === 'charging') {
      const res = releaseFishingCast(this.fishingState, this.world);
      this.applySimResult(res);
      return;
    }
    if (this.fishingState.phase === 'reeling') {
      setFishingReelInput(this.fishingState, false);
    }
  }

  private pickMouseTarget(): PointerTarget | null {
    if (this.world.activeZone !== 'farmhouse') {
      if (this.world.activeZone !== 'homestead' || !this.world.guests.today.length) return null;
    }
    const ray = this.inputController.getMouseRay();
    if (!ray || this.restingBench || this.fishingState.phase !== 'idle' || this.isGameplayPaused()) {
      return null;
    }
    return pickFieldTarget(this.world, ray, this.sceneManager.guestRenderer);
  }

  private pointerLabel(target: PointerTarget): string {
    if (target.kind === 'guest') return `guests.species.${target.visit.id}.name`;
    return 'farmhouse.bed';
  }

  private handleSecondaryInteract(shiftHeld = false, direct?: PointerTarget): void {
    if (this.isGameplayPaused()) return;
    if (this.restingBench !== null) {
      this.exitRestBench();
      return;
    }
    if (this.fishingState.phase !== 'idle') return;
    void this.sceneManager.audioEngine.unlock();
    this.syncPlayerPositionToWorld();

    const zone = getActiveZone(this.world);
    const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
    const target = direct ?? this.findContextualTarget(zone, hovered);
    if (!target) {
      return;
    }

    if (target.kind === 'project') {
      this.showToast(`${target.key}.moment`);
      return;
    }

    if (target.kind === 'guest') {
      this.openGuest(target.visit);
      return;
    }

    if (target.kind === 'npc') {
      this.talkToNpcAndOpenDialogue(target.npcId);
      return;
    }

    if (target.kind === 'festival_stand') {
      this.openFestivalModal();
      return;
    }

    if (target.kind === 'chicken') {
      const res = petChicken(this.world, target.chickenId);
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'coop_nest') {
      const res = collectNestEggs(this.world);
      if (res.changed) {
        this.sceneManager.syncPlaceablesAndCoop(this.world);
      }
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'coop_trough') {
      const res = addHayToTrough(this.world);
      if (res.changed) {
        this.sceneManager.foleySynth.playPlaceablePlace();
        this.sceneManager.syncPlaceablesAndCoop(this.world);
      }
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'barn_animal') {
      const res = petBarnAnimal(this.world, target.animalId);
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'barn_crate') {
      const res = collectBarnGoods(this.world);
      if (res.changed) {
        this.sceneManager.syncPlaceablesAndCoop(this.world);
      }
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'barn_trough') {
      const res = addHayToBarnTrough(this.world);
      if (res.changed) {
        this.sceneManager.foleySynth.playPlaceablePlace();
        this.sceneManager.syncPlaceablesAndCoop(this.world);
      }
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'placeable') {
      const res = interactPlaceableAt(this.world, target.x, target.y);
      if (res.openChest) {
        this.openChest(res.openChest);
        return;
      }
      if (res.changed) {
        this.sceneManager.foleySynth.playUiClick();
        this.sceneManager.syncPlaceablesAndCoop(this.world);
      }
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'harvest') {
      this.facePlayerTowardTile(target.x, target.y);
      const res = harvestCropOnTile(this.world, target.x, target.y);
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'forage') {
      this.facePlayerTowardTile(target.x, target.y);
      const res = pickupForageOnTile(this.world, target.x, target.y);
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'dig_spot') {
      this.facePlayerTowardTile(target.x, target.y);
      const res = excavateDigSpot(this.world, target.x, target.y, 'interact');
      this.applySimResult(res);
      return;
    }

    if (target.kind === 'water') {
      const res = refillWateringCan(this.world, target.x, target.y);
      this.applySimResult(res);
      if (res.changed) {
        this.showToast('toasts.wateringCanRefilled');
      }
      return;
    }

    if (target.kind === 'portal') {
      this.activatePortal(target.portal);
      return;
    }

    const { prop } = target;
    switch (prop.kind) {
      case 'shipping_bin': {
        const selected = getSelectedItem(this.world.player);
        if (!selected) {
          this.sceneManager.foleySynth.playUiClick();
          this.showToast('toasts.shippingBinEmptyHand');
          return;
        }
        const res = addToShippingBin(
          this.world,
          this.world.player.selectedSlot,
          shiftHeld ? undefined : 1,
        );
        this.applySimResult(res);
        if (res.changed) {
          this.sceneManager.foleySynth.playUiClick();
          this.showToast('shipping.shippedToast');
        }
        break;
      }
      case 'stone_well': {
        const res = refillWateringCan(this.world, prop.x, prop.y);
        this.applySimResult(res);
        if (res.changed) {
          this.showToast('toasts.wateringCanRefilled');
        }
        break;
      }
      case 'farmhouse_bed': {
        this.sceneManager.foleySynth.playUiClick();
        if (shouldConfirmBedSleep(this.world.calendar.minuteOfDay)) {
          this.openSleepConfirm();
        } else {
          this.triggerSleep(false);
        }
        break;
      }
      case 'farmhouse_desk': {
        if (!this.world.arrivalLetterRead) {
          this.openArrivalLetter(true);
        } else {
          this.openJournal('album');
        }
        break;
      }
      case 'farmhouse_fireplace':
        this.sceneManager.foleySynth.playUiClick();
        this.showToast('toasts.hearthWarm');
        break;
      case 'farmhouse_kitchen':
        this.openKitchenModal();
        break;
      case 'farmhouse_trophy_shelf':
        this.openJournal('mastery');
        break;
      case 'workbench':
        this.openJournal('crafting');
        break;
      case 'coop_pad':
        this.openRestorationModal(2);
        break;
      case 'barn_pad':
        this.sceneManager.foleySynth.playUiClick();
        this.showToast('toasts.barnCommissionAtSmithy');
        break;
      case 'windmill_ruin':
        if (this.world.restorationStage >= 3) {
          this.openWindmillModal();
        } else {
          this.openRestorationModal(3);
        }
        break;
      case 'broken_bridge':
        this.openRestorationModal(1);
        break;
      case 'stone_fountain':
        this.sceneManager.foleySynth.playUiClick();
        this.showToast('toasts.fountainCool');
        break;
      case 'mina_store':
        this.openShop('mina');
        break;
      case 'bram_smithy':
        this.openShop('bram');
        break;
      case 'bulletin_board':
        this.openBulletin();
        break;
      case 'sora_easel':
        this.sceneManager.foleySynth.playUiClick();
        this.showToast('toasts.easelView');
        break;
      case 'glimmer_shrine':
        this.openRestorationModal(4);
        break;
      case 'cavern_entrance':
        this.enterCavernAtFloor(1);
        break;
      case 'cavern_ladder_up':
        this.exitCavernToQuarry();
        break;
      case 'cavern_ladder_down':
        this.enterCavernAtFloor(this.world.cavern.currentFloor + 1);
        break;
      case 'cavern_elevator':
        this.openCavernElevator();
        break;
      case 'rest_bench':
        this.enterRestBench(prop);
        break;
      case 'curio_display':
        this.openCurioDisplayModal();
        break;
      case 'signpost':
        this.sceneManager.foleySynth.playUiClick();
        if (prop.id === 'homestead_signpost_north') {
          this.showToast('toasts.homesteadNorthSign');
        } else if (prop.id === 'homestead_signpost_east') {
          this.showToast('toasts.homesteadEastSign');
        } else {
          this.showToast('toasts.riverbankSign');
        }
        break;
      default:
        break;
    }
  }

  private activatePortal(portal: ZonePortal): void {
    if (
      portal.gatedByRestorationStage !== undefined &&
      this.world.restorationStage < portal.gatedByRestorationStage
    ) {
      this.openRestorationModal(1);
      return;
    }
    if (portal.targetZone === 'cavern') {
      this.enterCavernAtFloor(1);
      return;
    }

    this.zonePortalCooldown = 0.8;
    this.inputController.clearHeldKeys();
    const targetFacing: Direction =
      portal.targetZone === 'farmhouse'
        ? 'north'
        : portal.targetZone === 'square' && portal.targetY > 20
          ? 'north'
          : portal.targetZone === 'riverbank' && portal.targetX <= 2
            ? 'east'
            : portal.targetZone === 'homestead' && portal.targetX >= 33
              ? 'west'
              : portal.targetZone === 'square' && portal.targetX >= 28
                ? 'west'
                : portal.targetZone === 'homestead' && portal.targetY >= 28
                  ? 'north'
                  : 'south';

    this.guestVoice.stop();
    this.sceneManager.startZoneTransition(() => {
      const res = usePortal(this.world, portal);
      if (res.changed) {
        const discoveryEvents = refreshTimedWorldDiscoveries(this.world);
        if (discoveryEvents.length > 0) {
          res.events.push(...discoveryEvents);
        }
        this.fishingState = createFishingState();
        this.sceneManager.fishingFX.clear();
        delete this.world.morningNoteKey;
        gameStore.getState().setMorningNoteKey(null);
        this.playerX = this.world.player.subX ?? this.world.player.x + 0.5;
        this.playerZ = this.world.player.subY ?? this.world.player.y + 0.5;
        this.world.player.facing = targetFacing;
        this.sceneManager.characterRig.snapFacingYaw(facingToYawRad(this.world.player.facing));
        this.sceneManager.handleSimEvents(res.events, this.world);
        this.refreshZoneCritters(true);
        this.syncAudioEnvironment();
        this.syncStore(null);
        this.syncQATelemetry(true);
      } else if (res.toastKey) {
        this.showToast(res.toastKey);
      }
    });
  }

  private findContextualTarget(
    zone: ZoneState,
    hovered: HoveredTileResult | null,
  ): ContextualTarget | null {
    // Priority 0: Directly hovered villager within generous reach
    if (hovered) {
      let bestHoveredNpc: NpcId | null = null;
      let bestHoverDist = Infinity;
      for (const npcId of NPC_IDS) {
        const npc = this.world.npcs[npcId];
        if (npc.zone !== zone.id) continue;
        const nx = npc.x + 0.5;
        const nz = npc.y + 0.5;
        const hoverDist = Math.hypot(hovered.x + 0.5 - nx, hovered.y + 0.5 - nz);
        const playerDist = Math.hypot(this.playerX - nx, this.playerZ - nz);
        if (hoverDist <= 0.9 && playerDist <= 2.4 && hoverDist < bestHoverDist) {
          bestHoverDist = hoverDist;
          bestHoveredNpc = npcId;
        }
      }
      if (bestHoveredNpc) {
        return { kind: 'npc', npcId: bestHoveredNpc };
      }
    }

    const visits = this.world.guests.today;
    if (this.world.calendar.totalDay === 1 && !this.world.guests.records.hare?.lastGreeting) {
      const hare = visits.find((visit) => visit.id === 'hare');
      if (hare && canGreet(this.world, hare)) return { kind: 'guest', visit: hare };
    }
    let hoveredGuest: GuestVisit | undefined;
    if (hovered?.inRange && getTile(zone, hovered.x, hovered.y)?.placeable?.id === 'garden') {
      hoveredGuest = visits.find((v) => v.x === hovered.x && v.y === hovered.y);
      if (!hoveredGuest) return { kind: 'placeable', x: hovered.x, y: hovered.y, placeableId: 'garden' };
    }

    // Priority 1: Ripe crop or ground forageable on hovered (in-range) tile, facing tile, or underfoot tile
    const cropCandidates: Array<{ x: number; y: number }> = [];
    if (hovered && hovered.inRange) {
      cropCandidates.push({ x: hovered.x, y: hovered.y });
    }
    cropCandidates.push(getFacingTile(this.world.player, zone));
    cropCandidates.push({ x: this.world.player.x, y: this.world.player.y });

    for (const pos of cropCandidates) {
      const tile = getTile(zone, pos.x, pos.y);
      if (tile?.crop?.harvestable && !tile.crop.withered) {
        return { kind: 'harvest', x: pos.x, y: pos.y, cropId: tile.crop.id };
      }
      if (tile?.forage) {
        return { kind: 'forage', x: pos.x, y: pos.y, itemId: tile.forage.itemId };
      }
      if (tile?.digSpot) {
        return { kind: 'dig_spot', x: pos.x, y: pos.y, spotKind: tile.digSpot.kind };
      }
    }

    // Priority 1b: Chickens, Coop Porch Nest Box, Coop Hay Trough in Homestead
    if (zone.id === 'homestead' && this.world.coop.built) {
      const liveChickens = this.sceneManager.animalRenderer.getChickenWorldPositions();
      if (hovered) {
        let bestHoveredChicken: { id: string; dist: number } | null = null;
        for (const ch of liveChickens) {
          const hDist = Math.hypot(hovered.x + 0.5 - ch.x, hovered.y + 0.5 - ch.z);
          const pDist = Math.hypot(this.playerX - ch.x, this.playerZ - ch.z);
          if (hDist <= 0.85 && pDist <= 2.4 && (!bestHoveredChicken || hDist < bestHoveredChicken.dist)) {
            bestHoveredChicken = { id: ch.id, dist: hDist };
          }
        }
        if (bestHoveredChicken) {
          const name =
            this.world.coop.chickens.find((c) => c.id === bestHoveredChicken.id)?.name ?? '';
          return { kind: 'chicken', chickenId: bestHoveredChicken.id, name };
        }
      }

      if (
        hovered &&
        hovered.inRange &&
        hovered.x === COOP_NEST_BOX_TILE.x &&
        hovered.y === COOP_NEST_BOX_TILE.y
      ) {
        return { kind: 'coop_nest' };
      }
      if (
        hovered &&
        hovered.inRange &&
        hovered.x === COOP_TROUGH_TILE.x &&
        hovered.y === COOP_TROUGH_TILE.y
      ) {
        return { kind: 'coop_trough' };
      }
    }

    if (zone.id === 'homestead' && this.world.barn.built) {
      const liveBarnAnimals = this.sceneManager.animalRenderer.getBarnAnimalWorldPositions();
      if (hovered) {
        let bestHoveredBarn: { id: string; species: BarnAnimalSpecies; dist: number } | null = null;
        for (const animal of liveBarnAnimals) {
          const hDist = Math.hypot(hovered.x + 0.5 - animal.x, hovered.y + 0.5 - animal.z);
          const pDist = Math.hypot(this.playerX - animal.x, this.playerZ - animal.z);
          if (hDist <= 0.9 && pDist <= 2.4 && (!bestHoveredBarn || hDist < bestHoveredBarn.dist)) {
            bestHoveredBarn = { id: animal.id, species: animal.species, dist: hDist };
          }
        }
        if (bestHoveredBarn) {
          const name =
            this.world.barn.animals.find((a) => a.id === bestHoveredBarn.id)?.name ?? '';
          return {
            kind: 'barn_animal',
            animalId: bestHoveredBarn.id,
            species: bestHoveredBarn.species,
            name,
          };
        }
      }

      if (
        hovered &&
        hovered.inRange &&
        hovered.x === BARN_CRATE_TILE.x &&
        hovered.y === BARN_CRATE_TILE.y
      ) {
        return { kind: 'barn_crate' };
      }
      if (
        hovered &&
        hovered.inRange &&
        hovered.x === BARN_TROUGH_TILE.x &&
        hovered.y === BARN_TROUGH_TILE.y
      ) {
        return { kind: 'barn_trough' };
      }
    }

    // Priority 2a: Direct hovered interactive portal/prop/placeable/water/festival stand in reach
    const activeFestival = getActiveFestivalInZone(this.world);
    const festivalStandInteractive =
      activeFestival !== null && !hasParticipatedInFestival(this.world);
    if (hovered && hovered.inRange) {
      if (festivalStandInteractive) {
        const stand = activeFestival.stand;
        if (
          hovered.x >= stand.x &&
          hovered.x < stand.x + stand.width &&
          hovered.y >= stand.y &&
          hovered.y < stand.y + stand.height &&
          computeHoverTileInRange(this.playerX, this.playerZ, hovered.x, hovered.y)
        ) {
          return {
            kind: 'festival_stand',
            festivalId: activeFestival.id,
            promptKey: stand.promptKey,
          };
        }
      }

      const hoveredTile = getTile(zone, hovered.x, hovered.y);
      if (
        hoveredTile?.placeable &&
        (isMachinePlaceableId(hoveredTile.placeable.id) ||
          hoveredTile.placeable.id === 'chest' ||
          hoveredTile.placeable.id === 'auto_collector' ||
          hoveredTile.placeable.id === 'winter_brazier')
      ) {
        return {
          kind: 'placeable',
          x: hovered.x,
          y: hovered.y,
          placeableId: hoveredTile.placeable.id,
        };
      }

      for (const portal of zone.portals) {
        const hitDoorFacade =
          portal.id === 'portal_homestead_to_farmhouse' &&
          hovered.x >= 17 &&
          hovered.x <= 18 &&
          hovered.y === 5;
        const hitPortal =
          hovered.x >= portal.x &&
          hovered.x < portal.x + portal.width &&
          hovered.y >= portal.y &&
          hovered.y < portal.y + portal.height;
        if (
          (hitPortal || hitDoorFacade) &&
          distanceToBox(this.playerX, this.playerZ, portal.x, portal.y, portal.width, portal.height) <=
            2.3
        ) {
          return { kind: 'portal', portal };
        }
      }

      for (const prop of zone.props) {
        if (!isInteractivePropKind(prop.kind)) continue;
        if (prop.kind === 'coop_pad' && (this.world.coop.built || this.world.restorationStage >= 2)) {
          continue;
        }
        if (prop.kind === 'barn_pad' && this.world.barn.built) {
          continue;
        }
        if (
          hovered.x >= prop.x &&
          hovered.x < prop.x + prop.width &&
          hovered.y >= prop.y &&
          hovered.y < prop.y + prop.height &&
          computeHoverTileInRange(this.playerX, this.playerZ, hovered.x, hovered.y)
        ) {
          return { kind: 'prop', prop };
        }
      }

      const selected = getSelectedItem(this.world.player);
      if (selected?.itemId === 'tool_watering_can' && hoveredTile?.ground === 'water') {
        return { kind: 'water', x: hovered.x, y: hovered.y };
      }
    }

    // Priority 2b: Adjacent villager, chicken, coop station, placeable, prop, or portal within snug interaction range
    let bestTarget: ContextualTarget | null = null;
    let bestDist = Infinity;

    for (const npcId of NPC_IDS) {
      const npc = this.world.npcs[npcId];
      if (npc.zone !== zone.id) continue;
      const dist = Math.hypot(this.playerX - (npc.x + 0.5), this.playerZ - (npc.y + 0.5));
      if (dist <= 1.5 && dist < bestDist) {
        bestDist = dist;
        bestTarget = { kind: 'npc', npcId };
      }
    }

    if (zone.id === 'homestead' && this.world.coop.built) {
      for (const ch of this.sceneManager.animalRenderer.getChickenWorldPositions()) {
        const dist = Math.hypot(this.playerX - ch.x, this.playerZ - ch.z);
        if (dist <= 1.45 && dist < bestDist) {
          bestDist = dist;
          const name = this.world.coop.chickens.find((c) => c.id === ch.id)?.name ?? '';
          bestTarget = { kind: 'chicken', chickenId: ch.id, name };
        }
      }
      if (this.world.coop.nestEggs.length > 0) {
        const nestDist = Math.hypot(
          this.playerX - (COOP_NEST_BOX_TILE.x + 0.5),
          this.playerZ - (COOP_NEST_BOX_TILE.y + 0.5),
        );
        if (nestDist <= 1.45 && nestDist < bestDist) {
          bestDist = nestDist;
          bestTarget = { kind: 'coop_nest' };
        }
      }
      if (getSelectedItem(this.world.player)?.itemId === 'hay') {
        const troughDist = Math.hypot(
          this.playerX - (COOP_TROUGH_TILE.x + 0.5),
          this.playerZ - (COOP_TROUGH_TILE.y + 0.5),
        );
        if (troughDist <= 1.45 && troughDist < bestDist) {
          bestDist = troughDist;
          bestTarget = { kind: 'coop_trough' };
        }
      }
    }

    if (zone.id === 'homestead' && this.world.barn.built) {
      for (const animal of this.sceneManager.animalRenderer.getBarnAnimalWorldPositions()) {
        const dist = Math.hypot(this.playerX - animal.x, this.playerZ - animal.z);
        if (dist <= 1.55 && dist < bestDist) {
          bestDist = dist;
          const name = this.world.barn.animals.find((a) => a.id === animal.id)?.name ?? '';
          bestTarget = {
            kind: 'barn_animal',
            animalId: animal.id,
            species: animal.species,
            name,
          };
        }
      }
      if (this.world.barn.collectedGoods.length > 0) {
        const crateDist = Math.hypot(
          this.playerX - (BARN_CRATE_TILE.x + 0.5),
          this.playerZ - (BARN_CRATE_TILE.y + 0.5),
        );
        if (crateDist <= 1.5 && crateDist < bestDist) {
          bestDist = crateDist;
          bestTarget = { kind: 'barn_crate' };
        }
      }
      if (getSelectedItem(this.world.player)?.itemId === 'hay') {
        const troughDist = Math.hypot(
          this.playerX - (BARN_TROUGH_TILE.x + 0.5),
          this.playerZ - (BARN_TROUGH_TILE.y + 0.5),
        );
        if (troughDist <= 1.5 && troughDist < bestDist) {
          bestDist = troughDist;
          bestTarget = { kind: 'barn_trough' };
        }
      }
    }

    const facing = getFacingTile(this.world.player, zone);
    const facingTile = getTile(zone, facing.x, facing.y);
    if (
      facingTile?.placeable &&
      (isMachinePlaceableId(facingTile.placeable.id) ||
        facingTile.placeable.id === 'chest' ||
        facingTile.placeable.id === 'auto_collector' ||
        (facingTile.placeable.id === 'garden' && !visits.some((v) => v.x === facing.x && v.y === facing.y)) ||
        facingTile.placeable.id === 'winter_brazier')
    ) {
      const dist = Math.hypot(this.playerX - (facing.x + 0.5), this.playerZ - (facing.y + 0.5));
      if (dist <= 1.45 && dist < bestDist) {
        bestDist = dist;
        bestTarget = {
          kind: 'placeable',
          x: facing.x,
          y: facing.y,
          placeableId: facingTile.placeable.id,
        };
      }
    }

    for (const portal of zone.portals) {
      const dist = distanceToBox(
        this.playerX,
        this.playerZ,
        portal.x,
        portal.y,
        portal.width,
        portal.height,
      );
      if (dist <= 1.25 && dist < bestDist) {
        bestDist = dist;
        bestTarget = { kind: 'portal', portal };
      }
    }

    for (const prop of zone.props) {
      if (!isInteractivePropKind(prop.kind)) continue;
      if (prop.kind === 'coop_pad' && (this.world.coop.built || this.world.restorationStage >= 2)) {
        continue;
      }
      if (prop.kind === 'barn_pad' && this.world.barn.built) {
        continue;
      }
      const dist = distanceToBox(this.playerX, this.playerZ, prop.x, prop.y, prop.width, prop.height);
      const maxPropDist = prop.kind === 'stone_well' ? 1.55 : 1.25;
      if (dist <= maxPropDist && dist < bestDist) {
        bestDist = dist;
        bestTarget = { kind: 'prop', prop };
      }
    }

    if (festivalStandInteractive) {
      const stand = activeFestival.stand;
      const dist = distanceToBox(
        this.playerX,
        this.playerZ,
        stand.x,
        stand.y,
        stand.width,
        stand.height,
      );
      if (dist <= 1.4 && dist < bestDist) {
        bestTarget = {
          kind: 'festival_stand',
          festivalId: activeFestival.id,
          promptKey: stand.promptKey,
        };
      }
    }

    if (hoveredGuest && bestTarget?.kind !== 'portal' && canGreet(this.world, hoveredGuest)) {
      return { kind: 'guest', visit: hoveredGuest };
    }
    if (!bestTarget && zone.id === 'homestead') {
      for (const visit of visits) {
        if (!canGreet(this.world, visit)) continue;
        if (visit.x === facing.x && visit.y === facing.y) return { kind: 'guest', visit };
        const distance = Math.hypot(this.playerX - visit.x - 0.5, this.playerZ - visit.y - 0.5);
        if (distance < bestDist) {
          bestDist = distance;
          bestTarget = { kind: 'guest', visit };
        }
      }
    }
    if (!bestTarget && zone.id === 'square') {
      const key = nearbyProject(this.world);
      if (key) return { kind: 'project', key };
    }
    return bestTarget;
  }

  private buildContextualPrompt(
    zone: ZoneState,
    hovered: HoveredTileResult | null,
  ): ContextualPromptState | null {
    if (
      this.titleScreenOpen ||
      this.arrivalLetterOpen ||
      this.photoModeOpen ||
      this.restingBench !== null ||
      this.pauseModalOpen ||
      this.worldMapOpen ||
      this.bulletinOpen ||
      this.shopModal !== null ||
      this.journalOpen ||
      this.chestModal !== null ||
      this.restorationModalStage !== null ||
      this.cavernElevatorOpen ||
      this.windmillModalOpen ||
      this.kitchenModalOpen ||
      this.curioDisplayModalOpen ||
      this.celebrationOpen ||
      this.festivalModalOpen ||
      this.activeHeartEvent !== null ||
      this.activeDialogue !== null ||
      this.dayEndLedgerOpen ||
      this.sleepConfirmOpen
    ) {
      return null;
    }
    const target = this.findContextualTarget(zone, hovered);
    if (!target) {
      return null;
    }

    if (target.kind === 'project') {
      return { actionKey: 'projects.inspect', itemKey: `${target.key}.name` };
    }
    if (target.kind === 'guest') {
      return { actionKey: 'guests.greet', itemKey: `guests.species.${target.visit.id}.name` };
    }

    if (target.kind === 'festival_stand') {
      return {
        actionKey: target.promptKey,
      };
    }

    if (target.kind === 'npc') {
      return {
        actionKey: 'prompts.talkTo',
        itemKey: NPCS[target.npcId].nameKey,
      };
    }

    if (target.kind === 'chicken') {
      return {
        actionKey: 'prompts.petChicken',
      };
    }

    if (target.kind === 'coop_nest') {
      return {
        actionKey:
          this.world.coop.nestEggs.length > 0 ? 'prompts.collectEggs' : 'prompts.nestBox',
      };
    }

    if (target.kind === 'coop_trough') {
      return {
        actionKey: 'prompts.addHay',
      };
    }

    if (target.kind === 'barn_animal') {
      return {
        actionKey: target.species === 'sheep' ? 'prompts.petSheep' : 'prompts.petGoat',
      };
    }

    if (target.kind === 'barn_crate') {
      return {
        actionKey:
          this.world.barn.collectedGoods.length > 0 ? 'prompts.collectBarnGoods' : 'prompts.barnCrate',
      };
    }

    if (target.kind === 'barn_trough') {
      return {
        actionKey: 'prompts.fillBarnTrough',
      };
    }

    if (target.kind === 'placeable') {
      if (target.placeableId === 'garden') return { actionKey: 'garden.editHint' };
      const def = getItemDef(target.placeableId);
      if (target.placeableId === 'chest') {
        return { actionKey: 'prompts.openChest' };
      }
      if (target.placeableId === 'auto_collector') {
        return { actionKey: 'prompts.openAutoCollector' };
      }
      if (target.placeableId === 'winter_brazier') {
        return { actionKey: 'prompts.inspectBrazier' };
      }
      const tile = getTile(zone, target.x, target.y);
      if (tile?.placeable?.processing) {
        return {
          actionKey:
            this.world.calendar.totalMinutes >= tile.placeable.processing.readyAtTotalMinutes
              ? 'prompts.collectMachine'
              : 'prompts.machineWorking',
          ...(def ? { itemKey: def.nameKey } : {}),
        };
      }
      return {
        actionKey: 'prompts.useMachine',
        ...(def ? { itemKey: def.nameKey } : {}),
      };
    }

    if (target.kind === 'harvest') {
      const def = getCropDef(target.cropId);
      if (!def) return null;
      return {
        actionKey: 'prompts.harvest',
        itemKey: def.nameKey,
      };
    }

    if (target.kind === 'forage') {
      const def = getItemDef(target.itemId);
      if (!def) return null;
      return {
        actionKey: 'prompts.forage',
        itemKey: def.nameKey,
      };
    }

    if (target.kind === 'dig_spot') {
      return {
        actionKey:
          target.spotKind === 'driftwood' ? 'prompts.gatherDriftwood' : 'prompts.unearthDigSpot',
      };
    }

    if (target.kind === 'water') {
      return { actionKey: 'prompts.refillWater' };
    }

    if (target.kind === 'portal') {
      if (target.portal.targetZone === 'farmhouse') {
        return { actionKey: 'prompts.enterFarmhouse' };
      }
      if (target.portal.targetZone === 'homestead' && zone.id === 'farmhouse') {
        return { actionKey: 'prompts.exitFarmhouse' };
      }
      if (target.portal.targetZone === 'quarry' && this.world.restorationStage < 1) {
        return { actionKey: 'prompts.repairBridge' };
      }
      if (target.portal.targetZone === 'cavern') {
        return { actionKey: 'prompts.enterCavern' };
      }
      if (zone.id === 'cavern' && target.portal.targetZone === 'quarry') {
        return { actionKey: 'prompts.exitCavern' };
      }
      return {
        actionKey: 'prompts.travelTo',
        itemKey: `zones.${target.portal.targetZone}`,
      };
    }

    switch (target.prop.kind) {
      case 'shipping_bin':
        return { actionKey: 'prompts.shipItem' };
      case 'stone_well':
        return { actionKey: 'prompts.refillWell' };
      case 'farmhouse_bed':
        return { actionKey: 'prompts.sleep' };
      case 'farmhouse_desk':
        return { actionKey: 'prompts.readDesk' };
      case 'farmhouse_trophy_shelf':
        return { actionKey: 'prompts.inspectTrophy' };
      case 'farmhouse_fireplace':
        return { actionKey: 'prompts.warmHearth' };
      case 'farmhouse_kitchen':
        return { actionKey: 'prompts.cookKitchen' };
      case 'workbench':
        return { actionKey: 'landmarks.workbench' };
      case 'coop_pad':
        return { actionKey: 'prompts.commissionCoop' };
      case 'barn_pad':
        return { actionKey: 'prompts.barnPadCommission' };
      case 'windmill_ruin':
        return {
          actionKey:
            this.world.restorationStage >= 3 ? 'prompts.useWindmill' : 'prompts.restoreWindmill',
        };
      case 'broken_bridge':
        return { actionKey: 'prompts.repairBridge' };
      case 'stone_fountain':
        return { actionKey: 'landmarks.stoneFountain' };
      case 'mina_store':
        return { actionKey: 'landmarks.minaStore' };
      case 'bram_smithy':
        return { actionKey: 'landmarks.bramSmithy' };
      case 'bulletin_board':
        return { actionKey: 'prompts.readBulletin' };
      case 'sora_easel':
        return { actionKey: 'landmarks.soraEasel' };
      case 'glimmer_shrine':
        return { actionKey: 'prompts.offerShrine' };
      case 'cavern_entrance':
        return { actionKey: 'prompts.enterCavern' };
      case 'cavern_ladder_up':
        return { actionKey: 'prompts.exitCavern' };
      case 'cavern_ladder_down':
        return { actionKey: 'prompts.descendCavern' };
      case 'cavern_elevator':
        return { actionKey: 'prompts.useElevator' };
      case 'rest_bench':
        return { actionKey: 'prompts.sitRestBench' };
      case 'curio_display':
        return { actionKey: 'prompts.inspectCurioDisplay' };
      case 'signpost':
        return { actionKey: target.prop.labelKey ?? 'landmarks.signpost' };
      default:
        return null;
    }
  }

  private findGiftTargetNpcId(): NpcId | null {
    const zone = getActiveZone(this.world);
    const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
    if (hovered) {
      let bestNpc: NpcId | null = null;
      let bestHoverDist = Infinity;
      for (const npcId of NPC_IDS) {
        const npc = this.world.npcs[npcId];
        if (npc.zone !== zone.id) continue;
        const nx = npc.x + 0.5;
        const nz = npc.y + 0.5;
        const hoverDist = Math.hypot(hovered.x + 0.5 - nx, hovered.y + 0.5 - nz);
        const playerDist = Math.hypot(this.playerX - nx, this.playerZ - nz);
        if (hoverDist <= 0.9 && playerDist <= 2.4 && hoverDist < bestHoverDist) {
          bestHoverDist = hoverDist;
          bestNpc = npcId;
        }
      }
      if (bestNpc) {
        return bestNpc;
      }
    }

    let nearestNpc: NpcId | null = null;
    let nearestDist = Infinity;
    for (const npcId of NPC_IDS) {
      const npc = this.world.npcs[npcId];
      if (npc.zone !== zone.id) continue;
      const dist = Math.hypot(this.playerX - (npc.x + 0.5), this.playerZ - (npc.y + 0.5));
      if (dist <= 1.65 && dist < nearestDist) {
        nearestDist = dist;
        nearestNpc = npcId;
      }
    }
    return nearestNpc;
  }

  private talkToNpcAndOpenDialogue(npcId: NpcId): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.syncPlayerPositionToWorld();
    const res = talkToNpc(this.world, npcId);
    if (res.events.length) this.sceneManager.handleSimEvents(res.events, this.world);
    this.activeDialogue = {
      npcId,
      expression: res.expression,
      textKey: res.dialogueKey,
      friendshipPoints: res.friendshipPoints,
      giftedToday: this.world.npcs[npcId].giftedToday,
      giftGainPoints: null,
      completableQuest: getCompletableRequestForNpc(this.world, npcId),
      availableHeartEventId: getNextAvailableHeartEvent(this.world, npcId)?.id ?? null,
      duskRitualAvailable: isDuskCompanionshipAvailable(this.world, npcId),
      instantReveal: false,
    };
    this.dialogueOpenedAtMs = performance.now();
    this.inputController.clearHeldKeys();
    gameStore.getState().setDialogue(this.activeDialogue);
    this.renderSingleFrame(0);
  }

  openNpcDialogue(
    npcId: NpcId,
    expressionOverride?: NpcExpression,
    instantReveal = true,
  ): void {
    this.closeWildsong();
    this.bulletinOpen = false;
    gameStore.getState().setBulletinOpen(false);
    this.syncPlayerPositionToWorld();
    const res = talkToNpc(this.world, npcId);
    if (res.events.length) this.sceneManager.handleSimEvents(res.events, this.world);
    this.activeDialogue = {
      npcId,
      expression: expressionOverride ?? res.expression,
      textKey: res.dialogueKey,
      friendshipPoints: res.friendshipPoints,
      giftedToday: this.world.npcs[npcId].giftedToday,
      giftGainPoints: null,
      completableQuest: getCompletableRequestForNpc(this.world, npcId),
      availableHeartEventId: getNextAvailableHeartEvent(this.world, npcId)?.id ?? null,
      duskRitualAvailable: isDuskCompanionshipAvailable(this.world, npcId),
      instantReveal,
    };
    this.dialogueOpenedAtMs = performance.now();
    this.inputController.clearHeldKeys();
    gameStore.getState().setDialogue(this.activeDialogue);
    this.renderSingleFrame(0);
  }

  startHeartEvent(eventId: string, isReplay = false): void {
    const eventDef = getHeartEventById(eventId);
    if (!eventDef) return;
    const alreadySeen = this.world.seenHeartEvents.includes(eventDef.id);
    const replay = isReplay || alreadySeen;
    if (!replay && getNpcHearts(this.world.npcs[eventDef.npcId].friendshipPoints) < eventDef.requiredHearts) {
      return;
    }

    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.toolChargeState = null;
    this.clearOverlayModals();
    this.activeHeartEvent = { eventId: eventDef.id, isReplay: replay };
    this.syncAudioEnvironment();
    this.inputController.clearHeldKeys();
    gameStore.getState().setActiveHeartEvent(this.activeHeartEvent);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private handleCompleteHeartEvent(eventId: string, choiceIndex: number): void {
    const eventDef = getHeartEventById(eventId);
    if (!eventDef) return;
    const isReplay =
      this.activeHeartEvent?.eventId === eventId
        ? this.activeHeartEvent.isReplay
        : this.world.seenHeartEvents.includes(eventId);
    const res = completeHeartEvent(this.world, eventId, choiceIndex, isReplay);
    if (res.changed) {
      this.sceneManager.musicSequencer.playFanfare('heart_event');
      this.sceneManager.foleySynth.playMasteryBell();
      const locale = gameStore.getState().locale;
      const recipeName = translateKey(locale, `heartEvents.recipes.${eventDef.unlockedRecipeId}`);
      this.showToast('heartEvents.completedToast', { recipe: recipeName });
      this.applySimResult(res);
      return;
    }
    this.sceneManager.foleySynth.playUiClick();
    this.syncStore(null);
  }

  private closeHeartEvent(playClick = true): void {
    if (!this.activeHeartEvent) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.activeHeartEvent = null;
    this.syncAudioEnvironment();
    gameStore.getState().setActiveHeartEvent(null);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeDialogue(playClick = true): void {
    if (!this.activeDialogue) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.activeDialogue = null;
    gameStore.getState().setDialogue(null);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private handleDialogueAdvance(): void {
    if (!this.activeDialogue) return;
    const locale = gameStore.getState().locale;
    const fullText = translateKey(locale, this.activeDialogue.textKey);
    const typeDurationMs = fullText.length * 18;
    if (
      !this.activeDialogue.instantReveal &&
      performance.now() - this.dialogueOpenedAtMs < typeDurationMs
    ) {
      this.sceneManager.foleySynth.playUiClick();
      this.activeDialogue = { ...this.activeDialogue, instantReveal: true };
      gameStore.getState().setDialogue(this.activeDialogue);
      return;
    }
    this.closeDialogue();
  }

  private handleGiftNpc(): void {
    if (
      this.titleScreenOpen ||
      this.arrivalLetterOpen ||
      this.photoModeOpen ||
      this.restingBench !== null ||
      this.pauseModalOpen ||
      this.worldMapOpen ||
      this.bulletinOpen ||
      this.activeHeartEvent !== null ||
      this.dayEndLedgerOpen
    ) {
      return;
    }
    const npcId = this.activeDialogue?.npcId ?? this.findGiftTargetNpcId();
    if (!npcId) {
      return;
    }

    void this.sceneManager.audioEngine.unlock();
    this.syncPlayerPositionToWorld();
    const res = giftSelectedItemToNpc(this.world, npcId);
    if (!res.changed) {
      this.sceneManager.foleySynth.playUiClick();
      if (res.toastKey) {
        this.showToast(res.toastKey);
      }
      return;
    }

    this.activeDialogue = {
      npcId,
      expression: res.expression ?? 'happy',
      textKey: res.dialogueKey ?? resolveNpcDialogue(this.world, npcId).dialogueKey,
      friendshipPoints: res.friendshipPoints,
      giftedToday: this.world.npcs[npcId].giftedToday,
      giftGainPoints: res.pointsAwarded,
      completableQuest: getCompletableRequestForNpc(this.world, npcId),
      availableHeartEventId: getNextAvailableHeartEvent(this.world, npcId)?.id ?? null,
      duskRitualAvailable: isDuskCompanionshipAvailable(this.world, npcId),
      instantReveal: true,
    };
    this.dialogueOpenedAtMs = performance.now();
    this.inputController.clearHeldKeys();
    gameStore.getState().setDialogue(this.activeDialogue);

    const npcName = translateKey(gameStore.getState().locale, NPCS[npcId].nameKey);
    const itemDef = res.itemId ? getItemDef(res.itemId) : undefined;
    const itemName = itemDef
      ? translateKey(gameStore.getState().locale, itemDef.nameKey)
      : '';
    this.showToast('toasts.giftGiven', {
      npc: npcName,
      item: itemName,
      points: res.pointsAwarded,
    });
    this.applySimResult(res);
  }

  private handleProject(view: DialogueSnapshot, command: ProjectCommand): void {
    const { npcId } = view;
    if (this.activeDialogue !== view || !projectAvailable(this.world, npcId)) return;
    if (command !== 'open') {
      if (!view.projectOpen) return;
      const result = 'plan' in command
        ? changePlan(this.world, npcId, command.plan)
        : contribute(this.world, npcId, command);
      this.applySimResult(result);
      if (!result.changed) return;
    }
    this.sceneManager.foleySynth.playUiClick();
    this.activeDialogue = {
      ...view, projectOpen: true, instantReveal: true, giftGainPoints: null, textParamKeys: undefined,
      expression: 'happy', textKey: projectStory(npcId, this.world.projects[npcId]),
      completableQuest: getCompletableRequestForNpc(this.world, npcId),
    };
    gameStore.getState().setDialogue(this.activeDialogue);
  }

  private handleDeliverQuestInDialogue(requestId: string): void {
    if (!this.activeDialogue) return;
    this.sceneManager.foleySynth.playUiClick();
    const req = this.world.bulletinRequests.find((r) => r.id === requestId);
    const res = completeBulletinRequest(this.world, requestId);
    if (!res.changed) {
      if (res.toastKey) {
        this.showToast(res.toastKey);
      }
      return;
    }

    const npcId = this.activeDialogue.npcId;
    this.activeDialogue = {
      npcId,
      expression: 'happy',
      textKey: `npcs.giftReactions.${npcId}.love`,
      friendshipPoints: this.world.npcs[npcId].friendshipPoints,
      giftedToday: this.world.npcs[npcId].giftedToday,
      giftGainPoints: req?.rewardFriendship ?? null,
      completableQuest: getCompletableRequestForNpc(this.world, npcId),
      availableHeartEventId: getNextAvailableHeartEvent(this.world, npcId)?.id ?? null,
      duskRitualAvailable: isDuskCompanionshipAvailable(this.world, npcId),
      instantReveal: true,
    };
    this.dialogueOpenedAtMs = performance.now();
    gameStore.getState().setDialogue(this.activeDialogue);
    if (req) {
      this.showToast('bulletin.completedToast', { gold: req.rewardGold });
    }
    this.applySimResult(res);
  }

  private handlePerformDuskRitual(): void {
    if (!this.activeDialogue) return;
    const npcId = this.activeDialogue.npcId;
    void this.sceneManager.audioEngine.unlock();
    this.syncPlayerPositionToWorld();
    const prevStamina = this.world.player.stamina;
    const res = performDuskCompanionship(this.world, npcId);
    if (!res.changed) {
      this.sceneManager.foleySynth.playUiClick();
      if (res.toastKey) {
        this.showToast(res.toastKey);
      }
      this.syncStore(null);
      return;
    }

    const promptDef = res.sketchPromptId ? getSketchPromptDef(res.sketchPromptId) : undefined;
    const textParamKeys = promptDef
      ? {
          prompt: promptDef.titleKey,
          zone: `zones.${promptDef.targetZone}`,
        }
      : undefined;

    this.activeDialogue = {
      npcId,
      expression: res.expression,
      textKey: res.dialogueKey,
      ...(textParamKeys ? { textParamKeys } : {}),
      friendshipPoints: res.friendshipPoints,
      giftedToday: this.world.npcs[npcId].giftedToday,
      giftGainPoints: res.pointsAwarded,
      completableQuest: getCompletableRequestForNpc(this.world, npcId),
      availableHeartEventId: getNextAvailableHeartEvent(this.world, npcId)?.id ?? null,
      duskRitualAvailable: false,
      instantReveal: true,
    };
    this.dialogueOpenedAtMs = performance.now();
    this.inputController.clearHeldKeys();
    gameStore.getState().setDialogue(this.activeDialogue);

    const locale = gameStore.getState().locale;
    this.showToast('companionship.completedToast', {
      npc: translateKey(locale, NPCS[npcId].nameKey),
      friendship: res.pointsAwarded,
      stamina: res.staminaRestored,
      buff: translateKey(locale, `kitchen.buffs.${res.buffKind}`),
    });
    this.applySimResult({ ...res, toastKey: undefined });
    this.checkStaminaWarningTransition(prevStamina, this.world.player.stamina);
  }

  openBulletin(): void {
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();
    this.clearOverlayModals();
    this.bulletinOpen = true;
    this.inputController.clearHeldKeys();
    gameStore.getState().setBulletinOpen(true);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private closeBulletin(playClick = true): void {
    if (!this.bulletinOpen) return;
    if (playClick) {
      this.sceneManager.foleySynth.playUiClick();
    }
    this.bulletinOpen = false;
    gameStore.getState().setBulletinOpen(false);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private applySimResult(res: SimActionResult): void {
    if (res.toastKey) {
      this.showToast(res.toastKey);
    }
    const zone = getActiveZone(this.world);
    const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
    if (res.events.length === 0) {
      this.syncStore(hovered);
      return;
    }

    const dayEnded = res.events.some(
      (ev) => ev.type === 'DAY_ENDED' || ev.type === 'PLAYER_PASSED_OUT',
    );
    if (dayEnded) {
      this.openDayEndFromEvents(res.events);
      return;
    }

    if (!res.toastKey && res.events.some((ev) => ev.type === 'DRIFT_NOTE_FOUND')) {
      this.showToast('toasts.driftNoteFound');
    } else if (!res.toastKey && res.events.some((ev) => ev.type === 'NIGHT_FORAGE_BLOOMED')) {
      this.showToast('toasts.nightForageBloomed');
    } else if (!res.toastKey && res.events.some((ev) => ev.type === 'AFTERNOON_SPOTS_APPEARED')) {
      this.showToast('toasts.afternoonSpotsAppeared');
    } else if (!res.toastKey && res.events.some((ev) => ev.type === 'CAVERN_LADDER_FOUND')) {
      this.showToast('toasts.cavernLadderFound');
    }

    this.sceneManager.handleSimEvents(res.events, this.world);
    this.syncStore(hovered);
    this.syncQATelemetry(true);
  }

  private openDayEndFromEvents(events: readonly SimEvent[], passedOutHint = false): void {
    const passedOut =
      passedOutHint || events.some((ev) => ev.type === 'PLAYER_PASSED_OUT');
    const upgradeEv = events.find((ev) => ev.type === 'TOOL_UPGRADED');
    this.pendingWakeUpgrade =
      upgradeEv && upgradeEv.type === 'TOOL_UPGRADED'
        ? { tool: upgradeEv.tool, targetTier: upgradeEv.targetTier }
        : null;
    const festivalEv = events.find((ev) => ev.type === 'FESTIVAL_STARTED');
    this.pendingWakeFestival =
      festivalEv && festivalEv.type === 'FESTIVAL_STARTED'
        ? { season: festivalEv.season, festivalId: festivalEv.festivalId }
        : null;
    this.playerX = this.world.player.subX ?? this.world.player.x + 0.5;
    this.playerZ = this.world.player.subY ?? this.world.player.y + 0.5;
    this.sceneManager.characterRig.snapFacingYaw(facingToYawRad(this.world.player.facing));
    this.sceneManager.handleSimEvents(events, this.world);

    this.dayEndLedgerOpen = true;
    this.pauseModalOpen = false;
    this.clearOverlayModals();
    this.toolChargeState = null;
    this.primaryHoldRepeat = null;
    resetExhaustionGuard(this.exhaustionGuard);
    this.inputController.clearHeldKeys();

    const summary = this.world.lastDaySummary ?? {
      totalDay: Math.max(1, this.world.calendar.totalDay - 1),
      items: [],
      totalGold: 0,
    };

    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
      this.toastTimerId = null;
    }

    gameStore.getState().setPauseModalOpen(false);
    gameStore.getState().setMorningNoteKey(null);
    gameStore.getState().setToast(null);
    gameStore.getState().setDayEndLedger(true, ledgerSummary(this.world, summary), passedOut);
    gameStore.getState().setPaused(true);
    this.syncStore(null);
    this.syncQATelemetry(true);
  }

  private async confirmBeginNewDay(): Promise<void> {
    if (!this.dayEndLedgerOpen) return;
    void this.sceneManager.audioEngine.unlock();
    this.sceneManager.foleySynth.playUiClick();

    this.dayEndLedgerOpen = false;
    this.paused = false;
    const visitor = this.world.guests.today[0];
    if (visitor) this.guestVoice.play(GUESTS[visitor.id].call);
    gameStore.getState().setDayEndLedger(false, null, false);
    gameStore.getState().setPaused(false);
    gameStore.getState().setMorningNoteKey(this.world.morningNoteKey ?? null);

    if (this.pendingWakeUpgrade) {
      const upgraded = this.pendingWakeUpgrade;
      this.pendingWakeUpgrade = null;
      const locale = gameStore.getState().locale;
      const toolKey =
        upgraded.tool === 'wateringCan' ? 'tools.watering_can' : `tools.${upgraded.tool}`;
      const tierKey = upgraded.targetTier === 2 ? 'shop.tierGold' : 'shop.tierCopper';
      this.showToast('toasts.bramUpgradeReady', {
        tool: translateKey(locale, toolKey),
        tier: translateKey(locale, tierKey),
      });
    }

    if (this.pendingWakeFestival) {
      const wakeFest = this.pendingWakeFestival;
      this.pendingWakeFestival = null;
      const locale = gameStore.getState().locale;
      const fest = getFestivalForSeason(wakeFest.season);
      this.showToast('festivals.morningInviteToast', {
        festival: translateKey(locale, fest.nameKey),
        venue: translateKey(locale, `zones.${fest.venue}`),
      });
    }

    if (!this.qaActive) {
      await this.saveToSlot(this.activeSaveSlot, false);
      if (this.disposed) return;
    }

    this.sceneManager.startZoneTransition(() => {
      this.sceneManager.syncZoneState(this.world);
      this.refreshZoneCritters(true);
      this.sceneManager.snapCameraToPlayer(this.world, this.playerX, this.playerZ);
    }, 0.32);

    this.syncStore(null);
  }

  private startLoop(): void {
    const minFrameMs = this.wallpaperConfig ? 1000 / this.wallpaperConfig.fps - 1 : 0;
    const tick = (timestampMs: number) => {
      if (this.disposed) return;
      if (
        minFrameMs > 0 &&
        this.lastTimestampMs !== null &&
        timestampMs - this.lastTimestampMs < minFrameMs
      ) {
        this.rafId = requestAnimationFrame(tick);
        return;
      }
      if (this.wallpaperConfig) {
        this.syncWallpaperClock();
      }
      const rawDt =
        this.lastTimestampMs === null
          ? 1 / 60
          : Math.max(0, (timestampMs - this.lastTimestampMs) / 1000);
      this.lastTimestampMs = timestampMs;
      const { simDt, renderDt } = this.wallpaperConfig
        ? computeWallpaperFrameDelta(rawDt, this.wallpaperConfig.fps)
        : {
            simDt: Math.min(MAX_SIM_DT_SEC, rawDt),
            renderDt: Math.min(MAX_SIM_DT_SEC, rawDt),
          };

      this.stepSimulation(simDt, renderDt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stepSimulation(dt: number, renderDt = dt): void {
    this.updateScore(renderDt);
    if (this.guest && !canGreet(this.world, this.guest.visit)) this.closeWildsong();
    this.gamepadController.poll(dt, this.garden !== null || this.guest !== null);
    this.zonePortalCooldown = Math.max(0, this.zonePortalCooldown - dt);
    this.bridgeToastCooldown = Math.max(0, this.bridgeToastCooldown - dt);
    this.syncBrokenBridgeWalkability();

    const zone = getActiveZone(this.world);
    const gameplayPaused = this.isGameplayPaused();
    const clockPaused = this.isClockPaused();

    if (!clockPaused) {
      const prevMinute = this.world.calendar.minuteOfDay;
      const clockStep = advanceClock(this.world.calendar, dt, false);
      this.world.calendar = clockStep.calendar;
      pruneExpiredBuffs(this.world);
      updateNpcsForTime(this.world, dt);
      if (clockStep.passedOut) {
        const res = triggerPassOutIfNeeded(this.world, 'midnight');
        if (res.changed) {
          this.openDayEndFromEvents(res.events, true);
        }
      } else {
        this.checkLateNightWarning(prevMinute, clockStep.calendar.minuteOfDay);
        const discoveryEvents = refreshTimedWorldDiscoveries(this.world);
        if (discoveryEvents.length > 0) {
          this.sceneManager.handleSimEvents(discoveryEvents, this.world);
          if (discoveryEvents.some((ev) => ev.type === 'NIGHT_FORAGE_BLOOMED')) {
            this.showToast('toasts.nightForageBloomed');
          } else if (discoveryEvents.some((ev) => ev.type === 'AFTERNOON_SPOTS_APPEARED')) {
            this.showToast('toasts.afternoonSpotsAppeared');
          }
        }
      }
    }

    const { vx, vz, isStrolling } = this.inputController.getMovementVelocity();
    let actualVx = 0;
    let actualVz = 0;

    if (!gameplayPaused && this.restingBench !== null && (vx !== 0 || vz !== 0)) {
      this.exitRestBench(false);
    }

    if (!gameplayPaused && this.fishingState.phase !== 'idle' && this.fishingState.phase !== 'caught') {
      if (this.fishingState.phase === 'charging' && (vx !== 0 || vz !== 0)) {
        const cancelRes = cancelFishing(this.fishingState, this.world);
        this.applySimResult(cancelRes);
      } else {
        const prevStamina = this.world.player.stamina;
        const fishRes = stepFishing(
          this.fishingState,
          this.world,
          dt,
          this.accessibility.fishingAssist,
        );
        this.checkStaminaWarningTransition(prevStamina, this.world.player.stamina);
        if (fishRes.events.length > 0) {
          for (const ev of fishRes.events) {
            if (ev.type === 'FISH_ESCAPED') {
              this.showToast(
                ev.reason === 'missed_bite' ? 'fishing.escapedMissed' : 'fishing.escapedTension',
              );
            }
          }
          this.sceneManager.handleSimEvents(fishRes.events, this.world);
        }
        if (this.fishingState.phase === 'reeling' && this.fishingState.reelingHoldActive) {
          this.reelTickTimer -= dt;
          if (this.reelTickTimer <= 0) {
            this.reelTickTimer = 0.11;
            this.sceneManager.foleySynth.playFishingReelTick();
          }
        }
      }
    }

    const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);

    if (!gameplayPaused && this.toolChargeState?.active) {
      this.toolChargeState.elapsed += dt;
      if (hovered && hovered.inRange) {
        this.toolChargeState.targetX = hovered.x;
        this.toolChargeState.targetY = hovered.y;
        this.facePlayerTowardTile(hovered.x, hovered.y);
      }
    } else if (gameplayPaused && this.toolChargeState?.active) {
      this.toolChargeState = null;
    }

    if (
      !this.isGameplayPaused() &&
      !this.toolChargeState?.active &&
      (this.fishingState.phase === 'idle' || this.fishingState.phase === 'escaped') &&
      (vx !== 0 || vz !== 0)
    ) {
      if (this.fishingState.phase === 'escaped') {
        dismissFishingResult(this.fishingState);
      }
      const speedMult =
        (isPlayerOnSpeedPath(this.world) ? PATH_SPEED_MULTIPLIER : 1) *
        getBuffMoveSpeedMultiplier(this.world);
      const moved = movePlayerWithCollision(
        zone,
        this.playerX,
        this.playerZ,
        vx * speedMult * dt,
        vz * speedMult * dt,
      );
      if (moved.moved && dt > 0) {
        actualVx = (moved.x - this.playerX) / dt;
        actualVz = (moved.z - this.playerZ) / dt;
      } else {
        actualVx = vx * 0.05;
        actualVz = vz * 0.05;
      }
      this.playerX = moved.x;
      this.playerZ = moved.z;
      this.syncPlayerPositionToWorld();
      this.world.player.facing = this.sceneManager.characterRig.getFacingDirection();

      // Broken Southern Bridge warning toast when stepping onto bridge deck before Stage 1
      if (
        zone.id === 'homestead' &&
        this.world.restorationStage < 1 &&
        this.bridgeToastCooldown <= 0 &&
        this.playerX >= 16 &&
        this.playerX <= 20 &&
        this.playerZ >= 27.25 &&
        vz > 0.1
      ) {
        this.bridgeToastCooldown = 2.6;
        this.sceneManager.foleySynth.playUiClick();
        this.showToast('toasts.bridgeBroken');
      }

      if (this.zonePortalCooldown <= 0) {
        if (zone.id === 'farmhouse' && this.playerX >= 5 && this.playerX <= 7 && this.playerZ >= 9.15) {
          const exitPortal = zone.portals[0];
          if (exitPortal) {
            this.activatePortal(exitPortal);
          }
        } else if (zone.id !== 'farmhouse') {
          const px = this.world.player.x;
          const py = this.world.player.y;
          const steppedPortal = zone.portals.find(
            (portal) =>
              portal.targetZone !== 'farmhouse' &&
              px >= portal.x &&
              px < portal.x + portal.width &&
              py >= portal.y &&
              py < portal.y + portal.height,
          );
          if (steppedPortal) {
            this.activatePortal(steppedPortal);
          }
        }
      }
    }

    this.stepPrimaryHoldRepeat(dt);

    this.refreshZoneCritters(false);
    if (!gameplayPaused && this.restingBench === null) {
      const playerSpeed = Math.hypot(actualVx, actualVz);
      const critterEvents = stepCritters(
        this.zoneCritters,
        this.playerX,
        this.playerZ,
        playerSpeed,
        isStrolling,
        dt,
      );
      if (critterEvents.length > 0) {
        this.sceneManager.handleSimEvents(critterEvents, this.world);
      }
    }

    const aoePreviewTiles = this.computeActiveAoePreviewTiles();
    this.syncAudioEnvironment();
    const renderPlayerX = this.restingBench ? this.restingBench.seatX : this.playerX;
    const renderPlayerZ = this.restingBench ? this.restingBench.seatZ : this.playerZ;
    const direct = this.pickMouseTarget();
    const renderHovered = this.restingBench !== null || direct ? null : hovered;
    const sitting = this.restingBench !== null;
    this.sceneManager.updateAndRender(
      this.world,
      renderPlayerX,
      renderPlayerZ,
      actualVx,
      actualVz,
      isStrolling,
      renderHovered,
      renderDt,
      this.fishingState,
      aoePreviewTiles,
      this.paused,
      sitting,
      this.zoneCritters,
      this.accessibility.reducedMotion,
      this.scorePlayer.pulse,
    );
    this.syncStore(renderHovered, direct);
    this.syncQATelemetry(false);
  }

  private stepPrimaryHoldRepeat(dt: number): void {
    const repeat = this.primaryHoldRepeat;
    if (!repeat) {
      return;
    }

    const heldSource = this.inputController.getHeldPrimarySource();
    const selected = getSelectedItem(this.world.player);
    if (
      this.isGameplayPaused() ||
      this.toolChargeState?.active ||
      this.fishingState.phase !== 'idle' ||
      heldSource === null ||
      this.world.player.selectedSlot !== repeat.slotIndex ||
      selected?.itemId !== repeat.itemId
    ) {
      this.primaryHoldRepeat = null;
      return;
    }

    repeat.cooldown -= dt;
    if (repeat.cooldown > 0) {
      return;
    }

    this.handlePrimaryAction(repeat.source, true);
    if (!this.primaryHoldRepeat) {
      return;
    }

    const nextSelected = getSelectedItem(this.world.player);
    const nextDef = nextSelected ? getItemDef(nextSelected.itemId) : undefined;
    const nextInterval = getPrimaryHoldRepeatInterval(nextDef, this.world.player.toolTiers);
    if (
      this.isGameplayPaused() ||
      this.toolChargeState?.active ||
      this.fishingState.phase !== 'idle' ||
      nextInterval === null ||
      this.world.player.selectedSlot !== repeat.slotIndex ||
      nextSelected?.itemId !== repeat.itemId
    ) {
      this.primaryHoldRepeat = null;
      return;
    }
    this.primaryHoldRepeat.cooldown = nextInterval;
  }

  private syncAudioEnvironment(): void {
    const zone = this.world.activeZone;
    const preset = zone === 'cavern' ? 'cavern' : zone === 'farmhouse' ? 'hearth' : 'pastoral';
    this.sceneManager.audioEngine.setReverbPreset(preset);
    this.sceneManager.musicSequencer.setContext({
      heartEventActive: Boolean(this.activeHeartEvent),
      cavernFloor: this.world.cavern.currentFloor,
    });
  }

  private computeActiveAoePreviewTiles(): Array<{ x: number; y: number }> | undefined {
    const charge = this.toolChargeState;
    if (!charge?.active) {
      return undefined;
    }
    const chargeTier: ToolTier =
      charge.elapsed >= AOE_CHARGE_GOLD_SEC && charge.tier >= 2
        ? 2
        : charge.elapsed >= AOE_CHARGE_COPPER_SEC
          ? 1
          : 0;
    if (chargeTier === 0) {
      return [{ x: charge.targetX, y: charge.targetY }];
    }
    return getToolFootprint(
      charge.targetX,
      charge.targetY,
      this.world.player.facing,
      charge.toolKind,
      chargeTier,
      true,
    );
  }

  private refreshZoneCritters(force = false): void {
    const zone = getActiveZone(this.world);
    const windowId = getCritterTimeWindow(this.world.calendar.minuteOfDay);
    const signature = `${zone.id}:${this.world.calendar.season}:${this.world.calendar.totalDay}:${this.world.weather}:${windowId}`;
    const eligibleCount = getEligibleCritters({
      season: this.world.calendar.season,
      minuteOfDay: this.world.calendar.minuteOfDay,
      weather: this.world.weather,
      zone: zone.id,
    }).length;

    const shouldWakeInWindow =
      signature === this.lastCritterSpawnSignature &&
      !this.crittersWindowSpawned &&
      this.zoneCritters.length === 0 &&
      eligibleCount > 0;

    if (!force && signature === this.lastCritterSpawnSignature && !shouldWakeInWindow) {
      return;
    }

    this.lastCritterSpawnSignature = signature;
    this.zoneCritters = spawnCrittersForZone(this.world, zone.id);
    this.crittersWindowSpawned = this.zoneCritters.length > 0;
  }

  private renderSingleFrame(dt: number): void {
    const zone = getActiveZone(this.world);
    const rawHovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
    const direct = this.pickMouseTarget();
    const hovered = this.restingBench !== null || direct ? null : rawHovered;
    const renderPlayerX = this.restingBench ? this.restingBench.seatX : this.playerX;
    const renderPlayerZ = this.restingBench ? this.restingBench.seatZ : this.playerZ;
    const sitting = this.restingBench !== null;
    this.syncAudioEnvironment();
    this.sceneManager.updateAndRender(
      this.world,
      renderPlayerX,
      renderPlayerZ,
      0,
      0,
      false,
      hovered,
      dt,
      this.fishingState,
      undefined,
      this.paused,
      sitting,
      this.zoneCritters,
      this.accessibility.reducedMotion,
      this.scorePlayer.pulse,
    );
    this.syncStore(hovered, direct);
    this.syncQATelemetry(true);
  }

  private syncQATelemetry(forceStoreUpdate: boolean): void {
    if (!this.qaActive) return;
    const telemetry = this.qaHarness.getTelemetry();
    (this.appRootElement ?? this.container).setAttribute(
      'data-qa-telemetry',
      JSON.stringify(telemetry),
    );
    if (this.qaTelemetryBadge) {
      const now = performance.now();
      if (forceStoreUpdate || now - this.lastStoreTelemetrySyncMs >= 200) {
        this.lastStoreTelemetrySyncMs = now;
        gameStore.getState().setQATelemetry(true, telemetry);
      }
    }
  }

  private syncStore(hovered: HoveredTileResult | null, direct = this.pickMouseTarget()): void {
    if (gameStore.getState().wardrobeDraft && !this.canUseWardrobe()) {
      gameStore.setState({ wardrobeDraft: null });
    }
    const yaw = (((this.sceneManager.cameraRig.azimuthIndex % 4) + 4) % 4) as CameraYawIndex;
    const zone = getActiveZone(this.world);
    const canvas = this.sceneManager.domElement;
    const cursor = direct ? 'pointer' : '';
    if (canvas.style && canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
    let prompt: ContextualPromptState | null = null;
    if (direct) {
      hovered = null;
      prompt = {
        actionKey: this.pointerLabel(direct),
        pointer: direct.inRange ? 'click' : 'approach',
      };
    } else if (!this.garden && !this.guest) {
      prompt = this.buildContextualPrompt(zone, hovered);
    }
    const focus = this.sceneManager.cameraRig.getFocusTarget();
    gameStore
      .getState()
      .syncFromWorld(
        this.world,
        yaw,
        hovered,
        this.guest !== null || this.garden !== null || this.paused || this.pauseModalOpen || this.worldMapOpen || this.dayEndLedgerOpen,
        prompt,
        { x: focus.x, y: focus.z },
      );
    gameStore.getState().syncFishing(
      {
        phase: this.fishingState.phase,
        castPower: this.fishingState.castPower,
        hookedFishId: this.fishingState.hookedFishId,
        fishPos: this.fishingState.fishPos,
        barPos: this.fishingState.barPos,
        barHeight: this.fishingState.barHeight,
        progress: this.fishingState.progress,
        perfectCatch: this.fishingState.perfectCatch,
        caughtFishId: this.fishingState.caughtFishId,
        caughtQuality: this.fishingState.caughtQuality,
        caughtPerfect: this.fishingState.caughtPerfect,
        caughtSellPrice: this.fishingState.caughtSellPrice,
        escapeReason: this.fishingState.escapeReason,
      },
      this.sceneManager.getPlayerScreenPos(),
    );
  }

  private getTelemetryBase() {
    const renderTel = this.sceneManager.getTelemetry();
    const yaw = (((this.sceneManager.cameraRig.azimuthIndex % 4) + 4) % 4) as CameraYawIndex;
    return {
      ...renderTel,
      cameraYawIndex: yaw,
      playerTile: { x: this.world.player.x, y: this.world.player.y },
      minuteOfDay: Math.round(this.world.calendar.minuteOfDay),
      season: this.world.calendar.season,
      weather: this.world.weather,
      activeZone: this.world.activeZone,
      gold: this.world.player.gold,
      stamina: Math.round(this.world.player.stamina),
      selectedSlot: this.world.player.selectedSlot,
    };
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.sceneManager.resize(width, height);
    this.syncGarden();
    this.renderSingleFrame(0);
  };
}
