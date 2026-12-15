import { DEFAULT_APPEARANCE, type Appearance } from '../content/appearance';
import { hasGuestBond } from '../sim/appearance';
import type { Plan } from '../content/projects';
import type { Contribution, Projects } from '../sim/projects';
import { knownVoices } from '../sim/gardenScore';
import type { ScoreCommand, ScoreView } from './ScoreStudio';
import type { GuestCommand, GuestView } from './GuestCall';
import type { GardenPiece } from '../content/garden';
import type { GuestId } from '../content/guests';
import type { GuestVisit } from '../sim/guests';
import type { GardenCommand, GardenSnapshot } from './GardenStudio';
import { createStore } from 'zustand/vanilla';
import { shallow } from 'zustand/vanilla/shallow';
import { useStore } from 'zustand';
import type { CurioId } from '../content/curios';
import type { FishId } from '../content/fish';
import { NPCS, NPC_IDS } from '../content/npcs';
import { DEFAULT_LOCALE, type Locale } from '../i18n';
import type { FestivalWishId } from '../content/festivals';
import {
  type AccessibilitySettings,
  DEFAULT_ACCESSIBILITY_SETTINGS,
  normalizeAccessibilitySettings,
} from '../sim/accessibility';
import type { FestivalParticipationResult } from '../sim/festivals';
import { inspectField, type FieldHint } from '../sim/fieldHint';
import type { FishingEscapeReason, FishingPhase } from '../sim/fishing';
import { BASIC_CATCH_BAR_HEIGHT, REEL_INITIAL_PROGRESS } from '../sim/fishing';
import { HOTBAR_SIZE, INVENTORY_SIZE, createStarterInventory } from '../sim/inventory';
import { getNpcHearts } from '../sim/npc';
import {
  type ActiveBuff,
  type BarnAnimalState,
  type BulletinRequest,
  type ChickenState,
  type CurioDisplayState,
  type DailySketchState,
  type DuskCompanionshipState,
  type ItemStack,
  type MasteryPillarId,
  type NpcExpression,
  type NpcId,
  type PendingToolUpgrade,
  type PhotoAlbumEntry,
  type Season,
  type ShippingSummary,
  type ShrineOfferingsState,
  type ShrinePillarId,
  type ToolTiers,
  type UpgradeableTool,
  type Weather,
  type WindmillState,
  type WorldState,
  type ZoneId,
  createInitialCurioDisplayState,
  createInitialDuskCompanionshipState,
  createInitialShrineOfferingsState,
  createInitialWindmillState,
} from '../sim/state';
import { getTile } from '../sim/grid';
import { DAY_START_MINUTE } from '../sim/time';
import { SAVE_SLOT_IDS, type SaveSlotId, type SaveSlotSummary } from './Persistence';
import type { QATelemetry } from './QAHarness';
import type { CameraYawIndex } from './qaConfig';

export interface MapVillagerPin {
  id: string;
  nameKey: string;
  zone: ZoneId;
  x: number;
  y: number;
  color: string;
}

export interface HoveredTileSnapshot {
  x: number;
  y: number;
  inRange: boolean;
}

export type ToastTone = 'default' | 'warn' | 'danger';

export interface ActiveToast {
  id: number;
  messageKey: string;
  params?: Record<string, string | number>;
  titleKey?: string;
  tone?: ToastTone;
}

export interface ContextualPromptState {
  pointer?: 'click' | 'approach';
  actionKey: string;
  itemKey?: string;
}

export type ProjectCommand = 'open' | { plan: Plan } | Contribution;

export interface DialogueSnapshot {
  projectOpen?: boolean;
  npcId: NpcId;
  expression: NpcExpression;
  textKey: string;
  textParamKeys?: Record<string, string>;
  friendshipPoints: number;
  giftedToday: boolean;
  giftGainPoints: number | null;
  completableQuest: BulletinRequest | null;
  availableHeartEventId?: string | null;
  duskRitualAvailable?: boolean;
  instantReveal?: boolean;
}

export interface ActiveHeartEventState {
  eventId: string;
  isReplay: boolean;
}

export interface NpcFriendshipSummary {
  id: NpcId;
  friendshipPoints: number;
  hearts: number;
  talkedToday: boolean;
  giftedToday: boolean;
}

export interface FishingOverlaySnapshot {
  phase: FishingPhase;
  castPower: number;
  hookedFishId: FishId | null;
  fishPos: number;
  barPos: number;
  barHeight: number;
  progress: number;
  perfectCatch: boolean;
  caughtFishId: FishId | null;
  caughtQuality: 0 | 1;
  caughtPerfect: boolean;
  caughtSellPrice: number;
  escapeReason: FishingEscapeReason | null;
}

export type ShopModalKind = 'mina' | 'bram';
export type JournalTabKind =
  | 'inventory'
  | 'crafting'
  | 'almanac'
  | 'album'
  | 'restoration'
  | 'villagers'
  | 'mastery';

export type FestivalAudioCue =
  | { kind: 'petal_catch'; itemKind: 'pink_petal' | 'golden_blossom' | 'twig' }
  | { kind: 'derby_cast'; caught: boolean }
  | { kind: 'judge_verdict'; tier: 'gold' | 'silver' | 'bronze' }
  | { kind: 'lantern_release'; rating: 'perfect' | 'warm' | 'gentle' };

export interface ChestModalTarget {
  zone: ZoneId;
  x: number;
  y: number;
}

export interface GameUIActions {
  guestCommand: (view: GuestView, command: GuestCommand) => void;
  cycleView: () => void;
  gardenCommand: (command: GardenCommand) => void;
  scoreCommand: (view: ScoreView, command: ScoreCommand) => Promise<void>;
  selectHotbarSlot: (slotIndex: number) => void;
  cycleHotbarRow: (direction?: 1 | -1) => void;
  togglePauseModal: () => void;
  toggleWorldMap: () => void;
  closeWorldMap: () => void;
  resumeGame: () => void;
  saveNow: () => Promise<boolean>;
  saveToSlot: (slotId: SaveSlotId) => Promise<boolean>;
  loadFromSlot: (slotId: SaveSlotId) => Promise<void>;
  beginNewDay: () => Promise<void>;
  confirmSleep: () => void;
  cancelSleep: () => void;
  dismissObjective: () => void;
  dismissMorningNote: () => void;
  dismissFishingCatch: () => void;
  projectCommand: (view: DialogueSnapshot, command: ProjectCommand) => void;
  closeDialogue: () => void;
  giftInDialogue: () => void;
  deliverQuestInDialogue: (requestId: string) => void;
  performDuskRitual: () => void;
  openShopFromDialogue: (shop: ShopModalKind) => void;
  startHeartEvent: (eventId: string, isReplay?: boolean) => void;
  completeHeartEvent: (eventId: string, choiceIndex: number) => void;
  closeHeartEvent: () => void;
  closeShop: () => void;
  buyShopItem: (entryId: string, quantity?: number) => void;
  sellInventorySlot: (slotIndex: number, count?: number) => void;
  commissionUpgrade: (tool: UpgradeableTool) => void;
  commissionBarn: () => void;
  openJournal: (tab?: JournalTabKind) => void;
  setJournalTab: (tab: JournalTabKind) => void;
  closeJournal: () => void;
  previewAppearance: (look: Appearance | null) => void;
  applyAppearance: () => void;
  swapInventorySlots: (fromIndex: number, toIndex: number) => void;
  sortInventory: () => void;
  craftItem: (recipeId: string) => void;
  claimMasteryPillar: (pillarId: MasteryPillarId) => void;
  closeChest: () => void;
  depositChestSlot: (playerSlotIndex: number, count?: number) => void;
  withdrawChestSlot: (chestIndex: number, count?: number) => void;
  quickStackChest: () => void;
  setChestColor: (colorTag: string) => void;
  closeBulletin: () => void;
  acceptBulletinRequest: (requestId: string) => void;
  completeBulletinRequest: (requestId: string) => void;
  closeRestorationModal: () => void;
  completeRestorationStage: (stage: 1 | 2 | 3) => void;
  offerShrinePillar: (pillar: ShrinePillarId, slotIndex?: number) => void;
  closeWindmillModal: () => void;
  depositWindmillWheat: (count?: number) => void;
  collectWindmill: () => void;
  openKitchenModal: () => void;
  closeKitchenModal: () => void;
  cookRecipe: (recipeId: string) => void;
  openCurioDisplay: () => void;
  openCurioDisplayFromDialogue: () => void;
  closeCurioDisplay: () => void;
  donateCurio: (curioId: CurioId) => void;
  openCelebration: () => void;
  closeCelebration: () => void;
  openFestivalModal: () => void;
  openFestivalFromDialogue: () => void;
  closeFestivalModal: () => void;
  participateFestivalPicnic: () => void;
  submitFestivalDerbyFish: (slotIndex: number) => void;
  submitFestivalHarvestEntry: (slotIndex: number) => void;
  releaseFestivalWishLantern: (wishId: FestivalWishId) => void;
  completeFestivalPicnicMinigame: (score: number) => void;
  completeFestivalDerbyMinigame: (totalScore: number) => void;
  submitFestivalHarvestPlatter: (slotIndices: readonly number[]) => void;
  completeFestivalLanternMinigame: (wishId: FestivalWishId, harmonyScore: number) => void;
  playFestivalAudioCue: (cue: FestivalAudioCue) => void;
  toggleMute: () => void;
  setMasterVolume: (value: number) => void;
  setMusicVolume: (value: number) => void;
  setSfxVolume: (value: number) => void;
  playUiClick: () => void;
  continueFromTitle: () => Promise<void>;
  startNewValley: (slotId?: SaveSlotId) => Promise<void>;
  loadSlotFromTitle: (slotId: SaveSlotId) => Promise<void>;
  deleteSaveSlot: (slotId: SaveSlotId) => Promise<boolean>;
  returnToTitle: () => void;
  dismissArrivalLetter: () => void;
  togglePhotoMode: () => void;
  exitPhotoMode: () => void;
  setPhotoZoom: (zoom: number) => void;
  rotateCameraCCW: () => void;
  rotateCameraCW: () => void;
  togglePhotoFrame: () => void;
  capturePhoto: (downloadPng?: boolean) => void;
  deletePhotoAlbumEntry: (entryId: string) => void;
  openPhotoModeFromJournal: () => void;
  openArrivalLetterFromDesk: () => void;
  restOnBench: () => void;
  standUpFromBench: () => void;
  exportActiveSaveJson: () => { ok: boolean; json?: string; filename?: string; error?: string };
  importSaveJsonToActiveSlot: (rawJson: string) => Promise<{ ok: boolean; error?: string }>;
  closeCavernElevator: () => void;
  selectCavernElevatorFloor: (floor: number) => void;
  exitCavernToQuarry: () => void;
  crackSmithyGeode: () => void;
  setAccessibilitySettings: (patch: Partial<AccessibilitySettings>) => void;
  setVirtualMoveVector: (x: number, y: number, isStrolling?: boolean) => void;
  triggerVirtualPrimaryDown: () => void;
  triggerVirtualPrimaryUp: () => void;
  triggerVirtualSecondary: () => void;
  triggerVirtualGift: () => void;
}

interface GuestReminder {
  id: GuestId;
  key: number;
}

export interface FirstNight {
  crops: string[];
  pieces: GardenPiece[];
  guests: GuestId[];
}

interface LedgerSummary extends ShippingSummary {
  firstNight?: FirstNight;
}

export function ledgerSummary(world: WorldState, summary: ShippingSummary): LedgerSummary {
  if (summary.totalDay !== 1) return summary;

  const crops: string[] = [];
  const pieces: GardenPiece[] = [];
  for (const tile of world.zones.homestead.tiles) {
    if (tile.crop && !tile.crop.withered) crops.push(tile.crop.id);
    if (tile.placeable?.garden) pieces.push(tile.placeable.garden);
  }
  const guests = world.guests.today.map((visit) => visit.id);
  return { ...summary, firstNight: { crops, pieces, guests } };
}

export interface GameUIState {
  guest: GuestView | null;
  projects: Projects;
  learnedCalls: number;
  guestVisits: readonly GuestVisit[];
  guestReminder: GuestReminder | null;
  finishGuestReminder: (reminder: GuestReminder) => void;
  garden: GardenSnapshot | null;
  locale: Locale;
  hudVisible: boolean;
  paused: boolean;
  year: number;
  season: Season;
  day: number;
  minuteOfDay: number;
  totalMinutes: number;
  weather: Weather;
  tomorrowWeather: Weather;
  restorationStage: number;
  zone: ZoneId;
  playerTile: { x: number; y: number };
  cameraYawIndex: CameraYawIndex;
  hoveredTile: HoveredTileSnapshot | null;
  fieldHint: FieldHint | null;
  qaTelemetryEnabled: boolean;
  qaTelemetry: QATelemetry | null;

  gold: number;
  stamina: number;
  maxStamina: number;
  staminaGuardPulse: number;
  selectedSlot: number;
  hotbar: Array<ItemStack | null>;
  inventory: Array<ItemStack | null>;
  toolTiers: ToolTiers;
  wateringCanWater: number;
  wateringCanMax: number;
  objectiveStep: number;
  objectiveDismissed: boolean;
  morningNoteKey: string | null;
  toast: ActiveToast | null;
  contextualPrompt: ContextualPromptState | null;

  titleScreenOpen: boolean;
  arrivalLetterOpen: boolean;
  arrivalLetterFromDesk: boolean;
  photoModeOpen: boolean;
  photoZoom: number;
  photoFrameEnabled: boolean;
  photoShutterPulse: number;
  photoFocus: { x: number; y: number };
  dailySketch: DailySketchState;
  photoAlbum: PhotoAlbumEntry[];
  duskCompanionshipDoneToday: DuskCompanionshipState;
  restBenchOpen: boolean;
  restBenchLabelKey: string;
  restFadePulse: number;
  pauseModalOpen: boolean;
  worldMapOpen: boolean;
  bulletinOpen: boolean;
  shopModal: ShopModalKind | null;
  journalOpen: boolean;
  journalTab: JournalTabKind;
  appearance: Readonly<Appearance>;
  wardrobeDraft: Appearance | null;
  guestBond: boolean;
  chestModal: ChestModalTarget | null;
  chestPlaceableId: 'chest' | 'auto_collector';
  chestInventory: ItemStack[];
  chestColorTag: string;
  pendingUpgrade: PendingToolUpgrade | null;
  coopBuilt: boolean;
  coopHayInTrough: number;
  coopNestEggsCount: number;
  coopChickens: ChickenState[];
  barnBuilt: boolean;
  barnHayInTrough: number;
  barnCollectedGoodsCount: number;
  barnAnimals: BarnAnimalState[];
  windmill: WindmillState;
  shrineOfferings: ShrineOfferingsState;
  restorationModalStage: 1 | 2 | 3 | 4 | null;
  windmillModalOpen: boolean;
  kitchenModalOpen: boolean;
  curioDisplayModalOpen: boolean;
  curioDisplay: CurioDisplayState;
  celebrationOpen: boolean;
  participatedFestivals: string[];
  festivalBestScores: Record<string, number>;
  festivalModalOpen: boolean;
  festivalResult: FestivalParticipationResult | null;
  discoveredItems: string[];
  discoveredStarItems: string[];
  seenHeartEvents: string[];
  unlockedRecipes: string[];
  cookedRecipes: string[];
  activeBuffs: ActiveBuff[];
  npcFriendships: Record<NpcId, NpcFriendshipSummary>;
  activeHeartEvent: ActiveHeartEventState | null;
  bulletinRequests: BulletinRequest[];
  villagerPins: MapVillagerPin[];
  dialogue: DialogueSnapshot | null;
  dayEndLedgerOpen: boolean;
  dayEndSummary: LedgerSummary | null;
  dayEndPassedOut: boolean;
  sleepConfirmOpen: boolean;
  cavernCurrentFloor: number;
  cavernDeepestFloor: number;
  cavernUnlockedElevatorFloors: number[];
  cavernElevatorOpen: boolean;
  lastCrackedGeode: { itemId: string; count: number; seq: number } | null;
  claimedMasteryPillars: MasteryPillarId[];
  totalCropsHarvested: number;
  totalFishCaught: number;
  totalGoldEarned: number;

  fishing: FishingOverlaySnapshot;
  playerScreenPos: { x: number; y: number };

  activeSaveSlot: SaveSlotId;
  saveSlots: SaveSlotSummary[];
  saveFailure: { slotId: SaveSlotId; kind: 'manual' | 'overnight' | 'delete' } | null;
  hasValidSave: boolean;

  audioMuted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;

  accessibility: AccessibilitySettings;
  gamepadConnected: boolean;
  gamepadName: string | null;

  actions: GameUIActions | null;

  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setHudVisible: (visible: boolean) => void;
  setPaused: (paused: boolean) => void;
  setSeason: (season: Season, day?: number) => void;
  setWeather: (weather: Weather) => void;
  setTime: (minuteOfDay: number) => void;
  setQATelemetry: (enabled: boolean, telemetry: QATelemetry | null) => void;
  setActions: (actions: GameUIActions | null) => void;
  setToast: (toast: ActiveToast | null) => void;
  bumpStaminaGuardPulse: () => void;
  setMorningNoteKey: (key: string | null) => void;
  setTitleScreenOpen: (open: boolean) => void;
  setArrivalLetterOpen: (open: boolean, fromDesk?: boolean) => void;
  setPhotoMode: (open: boolean, zoom?: number) => void;
  setPhotoZoom: (zoom: number) => void;
  setPhotoFrameEnabled: (enabled: boolean) => void;
  triggerPhotoShutter: () => void;
  setRestBench: (open: boolean, labelKey?: string) => void;
  triggerRestFadePulse: () => void;
  setPauseModalOpen: (open: boolean) => void;
  setWorldMapOpen: (open: boolean) => void;
  setBulletinOpen: (open: boolean) => void;
  setShopModal: (shop: ShopModalKind | null) => void;
  setJournalModal: (open: boolean, tab?: JournalTabKind) => void;
  setChestModal: (target: ChestModalTarget | null) => void;
  setRestorationModalStage: (stage: 1 | 2 | 3 | 4 | null) => void;
  setWindmillModalOpen: (open: boolean) => void;
  setKitchenModalOpen: (open: boolean) => void;
  setCurioDisplayModalOpen: (open: boolean) => void;
  setCelebrationOpen: (open: boolean) => void;
  setFestivalModal: (open: boolean, result?: FestivalParticipationResult | null) => void;
  setActiveHeartEvent: (activeHeartEvent: ActiveHeartEventState | null) => void;
  setDialogue: (dialogue: DialogueSnapshot | null) => void;
  setDayEndLedger: (open: boolean, summary: LedgerSummary | null, passedOut: boolean) => void;
  setSleepConfirmOpen: (open: boolean) => void;
  setCavernElevatorOpen: (open: boolean) => void;
  setLastCrackedGeode: (result: { itemId: string; count: number; seq: number } | null) => void;
  setSaveSlots: (slots: SaveSlotSummary[], activeSlot?: SaveSlotId) => void;
  syncFishing: (
    snapshot: FishingOverlaySnapshot,
    playerScreenPos: { x: number; y: number },
  ) => void;
  setAudioState: (audio: {
    muted?: boolean;
    masterVolume?: number;
    musicVolume?: number;
    sfxVolume?: number;
  }) => void;
  setAccessibility: (accessibility: AccessibilitySettings) => void;
  setGamepadStatus: (connected: boolean, name: string | null) => void;
  syncFromWorld: (
    world: WorldState,
    cameraYawIndex: CameraYawIndex,
    hoveredTile: HoveredTileSnapshot | null,
    paused: boolean,
    contextualPrompt?: ContextualPromptState | null,
    cameraFocus?: { x: number; y: number } | null,
  ) => void;
}

function emptySlotSummaries(): SaveSlotSummary[] {
  return SAVE_SLOT_IDS.map((slotId) => ({ slotId, status: 'empty', meta: null }));
}

function areInventorySlotsEqual(
  a: ReadonlyArray<ItemStack | null>,
  b: ReadonlyArray<ItemStack | null>,
  length: number,
): boolean {
  if (a.length < length || b.length < length) {
    return false;
  }
  for (let i = 0; i < length; i += 1) {
    const sa = a[i];
    const sb = b[i];
    if (sa === sb) continue;
    if (!sa || !sb) return false;
    if (sa.itemId !== sb.itemId || sa.count !== sb.count || sa.quality !== sb.quality) {
      return false;
    }
  }
  return true;
}

function areVillagerPinsEqual(
  a: readonly MapVillagerPin[],
  b: readonly MapVillagerPin[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const pa = a[i]!;
    const pb = b[i]!;
    if (
      pa.id !== pb.id ||
      pa.zone !== pb.zone ||
      Math.abs(pa.x - pb.x) > 0.05 ||
      Math.abs(pa.y - pb.y) > 0.05
    ) {
      return false;
    }
  }
  return true;
}

function areBulletinRequestsEqual(
  a: readonly BulletinRequest[],
  b: readonly BulletinRequest[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const ra = a[i]!;
    const rb = b[i]!;
    if (
      ra.id !== rb.id ||
      ra.accepted !== rb.accepted ||
      ra.completed !== rb.completed ||
      ra.itemId !== rb.itemId ||
      ra.count !== rb.count
    ) {
      return false;
    }
  }
  return true;
}

function buildNpcFriendships(world: WorldState): Record<NpcId, NpcFriendshipSummary> {
  const result = {} as Record<NpcId, NpcFriendshipSummary>;
  for (const id of NPC_IDS) {
    const npc = world.npcs[id];
    result[id] = {
      id,
      friendshipPoints: npc.friendshipPoints,
      hearts: getNpcHearts(npc.friendshipPoints),
      talkedToday: npc.talkedToday,
      giftedToday: npc.giftedToday,
    };
  }
  return result;
}

function createInitialNpcFriendships(): Record<NpcId, NpcFriendshipSummary> {
  const result = {} as Record<NpcId, NpcFriendshipSummary>;
  for (const id of NPC_IDS) {
    result[id] = {
      id,
      friendshipPoints: 0,
      hearts: 0,
      talkedToday: false,
      giftedToday: false,
    };
  }
  return result;
}

function areNpcFriendshipsEqual(
  a: Record<NpcId, NpcFriendshipSummary>,
  b: Record<NpcId, NpcFriendshipSummary>,
): boolean {
  for (const id of NPC_IDS) {
    const sa = a[id];
    const sb = b[id];
    if (
      sa.friendshipPoints !== sb.friendshipPoints ||
      sa.hearts !== sb.hearts ||
      sa.talkedToday !== sb.talkedToday ||
      sa.giftedToday !== sb.giftedToday
    ) {
      return false;
    }
  }
  return true;
}

function areStringArraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function areNumberArraysEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function areNumberRecordsEqual(
  a: Readonly<Record<string, number>>,
  b: Readonly<Record<string, number>>,
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

function areActiveBuffsEqual(a: readonly ActiveBuff[], b: readonly ActiveBuff[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const ba = a[i]!;
    const bb = b[i]!;
    if (
      ba.kind !== bb.kind ||
      ba.sourceItemId !== bb.sourceItemId ||
      ba.potency !== bb.potency ||
      ba.expiresAtTotalMinutes !== bb.expiresAtTotalMinutes
    ) {
      return false;
    }
  }
  return true;
}

function areDailySketchesEqual(a: DailySketchState, b: DailySketchState): boolean {
  return (
    a.promptId === b.promptId &&
    a.completed === b.completed &&
    a.bestStars === b.bestStars &&
    a.rewardClaimed === b.rewardClaimed
  );
}

function arePhotoAlbumsEqual(a: readonly PhotoAlbumEntry[], b: readonly PhotoAlbumEntry[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const pa = a[i]!;
    const pb = b[i]!;
    if (
      pa.id !== pb.id ||
      pa.stars !== pb.stars ||
      pa.minuteOfDay !== pb.minuteOfDay ||
      pa.thumbnailDataUrl !== pb.thumbnailDataUrl
    ) {
      return false;
    }
  }
  return true;
}

function areDuskCompanionshipEqual(
  a: DuskCompanionshipState,
  b: Partial<Record<NpcId, boolean>>,
): boolean {
  for (const id of NPC_IDS) {
    if (Boolean(a[id]) !== Boolean(b[id])) {
      return false;
    }
  }
  return true;
}

function buildVillagerPins(world: WorldState): MapVillagerPin[] {
  return NPC_IDS.map((id) => {
    const npc = world.npcs[id];
    const def = NPCS[id];
    return {
      id,
      nameKey: def.nameKey,
      zone: npc.zone,
      x: npc.x,
      y: npc.y,
      color: def.mapPinColor,
    };
  });
}

function arePromptsEqual(
  a: ContextualPromptState | null,
  b: ContextualPromptState | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.actionKey === b.actionKey && a.itemKey === b.itemKey && a.pointer === b.pointer;
}

function createIdleFishingSnapshot(): FishingOverlaySnapshot {
  return {
    phase: 'idle',
    castPower: 0,
    hookedFishId: null,
    fishPos: 0.45,
    barPos: 0.25,
    barHeight: BASIC_CATCH_BAR_HEIGHT,
    progress: REEL_INITIAL_PROGRESS,
    perfectCatch: true,
    caughtFishId: null,
    caughtQuality: 0,
    caughtPerfect: false,
    caughtSellPrice: 0,
    escapeReason: null,
  };
}

function areFishingSnapshotsEqual(
  a: FishingOverlaySnapshot,
  b: FishingOverlaySnapshot,
): boolean {
  if (a.phase === 'idle' && b.phase === 'idle') return true;
  return (
    a.phase === b.phase &&
    Math.abs(a.castPower - b.castPower) < 0.002 &&
    a.hookedFishId === b.hookedFishId &&
    Math.abs(a.fishPos - b.fishPos) < 0.002 &&
    Math.abs(a.barPos - b.barPos) < 0.002 &&
    Math.abs(a.barHeight - b.barHeight) < 0.001 &&
    Math.abs(a.progress - b.progress) < 0.002 &&
    a.perfectCatch === b.perfectCatch &&
    a.caughtFishId === b.caughtFishId &&
    a.caughtQuality === b.caughtQuality &&
    a.caughtPerfect === b.caughtPerfect &&
    a.caughtSellPrice === b.caughtSellPrice &&
    a.escapeReason === b.escapeReason
  );
}

export function createGameStore() {
  let guestWorld: WorldState | undefined;
  let guestDay = 0;
  let reminderKey = 0;
  const announced = new Set<GuestId>();

  function nextGuestReminder(world: WorldState, current: GuestReminder | null) {
    const { totalDay } = world.calendar;
    if (world !== guestWorld || totalDay !== guestDay) {
      guestWorld = world;
      guestDay = totalDay;
      announced.clear();
      current = null;
    }
    for (const { id } of world.guests.today) {
      const record = world.guests.records[id];
      if (record?.lastVisit !== totalDay || record.lastGreeting === totalDay) continue;
      if (announced.has(id)) return null;
      if (current?.id === id) return current;
      reminderKey++;
      return { id, key: reminderKey };
    }
    return null;
  }

  return createStore<GameUIState>((set) => ({
    locale: DEFAULT_LOCALE,
    guest: null,
    projects: {},
    learnedCalls: 0,
    guestVisits: [],
    guestReminder: null,
    finishGuestReminder: (reminder) =>
      set((state) => {
        if (state.guestReminder !== reminder) return state;
        announced.add(reminder.id);
        return { guestReminder: null };
      }),
    garden: null,
    hudVisible: true,
    paused: false,
    year: 1,
    season: 'spring',
    day: 1,
    minuteOfDay: DAY_START_MINUTE + 30,
    totalMinutes: DAY_START_MINUTE + 30,
    weather: 'sunny',
    tomorrowWeather: 'sunny',
    restorationStage: 0,
    zone: 'homestead',
    playerTile: { x: 17, y: 7 },
    cameraYawIndex: 0,
    hoveredTile: null,
    fieldHint: null,
    qaTelemetryEnabled: false,
    qaTelemetry: null,

    gold: 150,
    stamina: 100,
    maxStamina: 100,
    staminaGuardPulse: 0,
    selectedSlot: 0,
    hotbar: createStarterInventory().slice(0, HOTBAR_SIZE),
    inventory: createStarterInventory(),
    toolTiers: {
      hoe: 0,
      wateringCan: 0,
      axe: 0,
      pickaxe: 0,
      fishingRod: 0,
    },
    wateringCanWater: 24,
    wateringCanMax: 24,
    objectiveStep: 0,
    objectiveDismissed: false,
    morningNoteKey: null,
    toast: null,
    contextualPrompt: null,

    titleScreenOpen: false,
    arrivalLetterOpen: false,
    arrivalLetterFromDesk: false,
    photoModeOpen: false,
    photoZoom: 15,
    photoFrameEnabled: false,
    photoShutterPulse: 0,
    photoFocus: { x: 17.5, y: 7.5 },
    dailySketch: {
      promptId: 'morning_homestead_garden',
      completed: false,
      bestStars: 0,
      rewardClaimed: false,
    },
    photoAlbum: [],
    duskCompanionshipDoneToday: createInitialDuskCompanionshipState(),
    restBenchOpen: false,
    restBenchLabelKey: 'landmarks.restBench',
    restFadePulse: 0,
    pauseModalOpen: false,
    worldMapOpen: false,
    bulletinOpen: false,
    shopModal: null,
    journalOpen: false,
    journalTab: 'inventory',
    appearance: DEFAULT_APPEARANCE,
    wardrobeDraft: null,
    guestBond: false,
    chestModal: null,
    chestPlaceableId: 'chest',
    chestInventory: [],
    chestColorTag: 'cedar',
    pendingUpgrade: null,
    coopBuilt: false,
    coopHayInTrough: 0,
    coopNestEggsCount: 0,
    coopChickens: [],
    barnBuilt: false,
    barnHayInTrough: 0,
    barnCollectedGoodsCount: 0,
    barnAnimals: [],
    windmill: createInitialWindmillState(),
    shrineOfferings: createInitialShrineOfferingsState(),
    restorationModalStage: null,
    windmillModalOpen: false,
    kitchenModalOpen: false,
    curioDisplayModalOpen: false,
    curioDisplay: createInitialCurioDisplayState(),
    celebrationOpen: false,
    participatedFestivals: [],
    festivalBestScores: {},
    festivalModalOpen: false,
    festivalResult: null,
    discoveredItems: [],
    discoveredStarItems: [],
    seenHeartEvents: [],
    unlockedRecipes: [],
    cookedRecipes: [],
    activeBuffs: [],
    npcFriendships: createInitialNpcFriendships(),
    activeHeartEvent: null,
    bulletinRequests: [],
    villagerPins: [],
    dialogue: null,
    dayEndLedgerOpen: false,
    dayEndSummary: null,
    dayEndPassedOut: false,
    sleepConfirmOpen: false,
    cavernCurrentFloor: 1,
    cavernDeepestFloor: 1,
    cavernUnlockedElevatorFloors: [1],
    cavernElevatorOpen: false,
    lastCrackedGeode: null,
    claimedMasteryPillars: [],
    totalCropsHarvested: 0,
    totalFishCaught: 0,
    totalGoldEarned: 0,

    fishing: createIdleFishingSnapshot(),
    playerScreenPos: { x: 0.5, y: 0.5 },

    activeSaveSlot: 'slot-1',
    saveSlots: emptySlotSummaries(),
    saveFailure: null,
    hasValidSave: false,

    audioMuted: false,
    masterVolume: 0.85,
    musicVolume: 0.7,
    sfxVolume: 0.9,

    accessibility: { ...DEFAULT_ACCESSIBILITY_SETTINGS },
    gamepadConnected: false,
    gamepadName: null,

    actions: null,

    setLocale: (locale) => set({ locale }),
    toggleLocale: () =>
      set((state) => ({
        locale: state.locale === 'zh-CN' ? 'en' : 'zh-CN',
      })),
    setHudVisible: (hudVisible) => set({ hudVisible }),
    setPaused: (paused) => set({ paused }),
    setSeason: (season, day) =>
      set((state) => ({
        season,
        day: day ?? state.day,
      })),
    setWeather: (weather) => set({ weather }),
    setTime: (minuteOfDay) => set({ minuteOfDay }),
    setQATelemetry: (qaTelemetryEnabled, qaTelemetry) =>
      set({ qaTelemetryEnabled, qaTelemetry }),
    setActions: (actions) => set({ actions, wardrobeDraft: null }),
    setToast: (toast) => set({ toast }),
    bumpStaminaGuardPulse: () =>
      set((state) => ({ staminaGuardPulse: state.staminaGuardPulse + 1 })),
    setMorningNoteKey: (morningNoteKey) => set({ morningNoteKey }),
    setTitleScreenOpen: (titleScreenOpen) => set({ titleScreenOpen }),
    setArrivalLetterOpen: (arrivalLetterOpen, fromDesk = false) =>
      set({ arrivalLetterOpen, arrivalLetterFromDesk: arrivalLetterOpen ? fromDesk : false }),
    setPhotoMode: (photoModeOpen, zoom) =>
      set((state) => ({
        photoModeOpen,
        photoZoom: zoom ?? state.photoZoom,
      })),
    setPhotoZoom: (photoZoom) => set({ photoZoom }),
    setPhotoFrameEnabled: (photoFrameEnabled) => set({ photoFrameEnabled }),
    triggerPhotoShutter: () => set((state) => ({ photoShutterPulse: state.photoShutterPulse + 1 })),
    setRestBench: (restBenchOpen, labelKey) =>
      set((state) => ({
        restBenchOpen,
        restBenchLabelKey: labelKey ?? state.restBenchLabelKey,
      })),
    triggerRestFadePulse: () => set((state) => ({ restFadePulse: state.restFadePulse + 1 })),
    setPauseModalOpen: (pauseModalOpen) => set({ pauseModalOpen }),
    setWorldMapOpen: (worldMapOpen) => set({ worldMapOpen }),
    setBulletinOpen: (bulletinOpen) => set({ bulletinOpen }),
    setShopModal: (shopModal) => set({ shopModal }),
    setJournalModal: (journalOpen, tab) =>
      set((state) => ({
        journalOpen,
        journalTab: tab ?? state.journalTab,
        wardrobeDraft: null,
      })),
    setChestModal: (chestModal) => set({ chestModal }),
    setRestorationModalStage: (restorationModalStage) => set({ restorationModalStage }),
    setWindmillModalOpen: (windmillModalOpen) => set({ windmillModalOpen }),
    setKitchenModalOpen: (kitchenModalOpen) => set({ kitchenModalOpen }),
    setCurioDisplayModalOpen: (curioDisplayModalOpen) => set({ curioDisplayModalOpen }),
    setCelebrationOpen: (celebrationOpen) => set({ celebrationOpen }),
    setFestivalModal: (festivalModalOpen, result) =>
      set((state) => ({
        festivalModalOpen,
        festivalResult: result !== undefined ? result : state.festivalResult,
      })),
    setActiveHeartEvent: (activeHeartEvent) => set({ activeHeartEvent }),
    setDialogue: (dialogue) => set({ dialogue }),
    setDayEndLedger: (dayEndLedgerOpen, dayEndSummary, dayEndPassedOut) =>
      set({ dayEndLedgerOpen, dayEndSummary, dayEndPassedOut }),
    setSleepConfirmOpen: (sleepConfirmOpen) => set({ sleepConfirmOpen }),
    setCavernElevatorOpen: (cavernElevatorOpen) => set({ cavernElevatorOpen }),
    setLastCrackedGeode: (lastCrackedGeode) => set({ lastCrackedGeode }),
    setSaveSlots: (saveSlots, activeSlot) =>
      set((state) => ({
        saveSlots,
        hasValidSave: saveSlots.some((slot) => slot.status === 'valid'),
        activeSaveSlot: activeSlot ?? state.activeSaveSlot,
        wardrobeDraft: activeSlot && activeSlot !== state.activeSaveSlot ? null : state.wardrobeDraft,
        saveFailure: activeSlot ? null : state.saveFailure,
      })),
    syncFishing: (fishing, playerScreenPos) =>
      set((state) => {
        const sameFishing = areFishingSnapshotsEqual(state.fishing, fishing);
        const samePos =
          Math.abs(state.playerScreenPos.x - playerScreenPos.x) < 0.005 &&
          Math.abs(state.playerScreenPos.y - playerScreenPos.y) < 0.005;
        if (sameFishing && samePos) {
          return state;
        }
        return {
          fishing: { ...fishing },
          playerScreenPos: { ...playerScreenPos },
        };
      }),
    setAudioState: (audio) =>
      set((state) => ({
        audioMuted: audio.muted ?? state.audioMuted,
        masterVolume: audio.masterVolume ?? state.masterVolume,
        musicVolume: audio.musicVolume ?? state.musicVolume,
        sfxVolume: audio.sfxVolume ?? state.sfxVolume,
      })),
    setAccessibility: (accessibility) =>
      set({ accessibility: normalizeAccessibilitySettings(accessibility) }),
    setGamepadStatus: (gamepadConnected, gamepadName) =>
      set((state) => {
        if (state.gamepadConnected === gamepadConnected && state.gamepadName === gamepadName) {
          return state;
        }
        return { gamepadConnected, gamepadName };
      }),
    syncFromWorld: (
      world,
      cameraYawIndex,
      hoveredTile,
      paused,
      contextualPrompt = null,
      cameraFocus = null,
    ) =>
      set((state) => {
        const sameTile =
          state.playerTile.x === world.player.x && state.playerTile.y === world.player.y;
        const guestBond = hasGuestBond(world);
        const sameFarmer = state.appearance === world.player.appearance && state.guestBond === guestBond;
        const sameMinute = Math.floor(state.totalMinutes) === Math.floor(world.calendar.totalMinutes);
        const showField = state.hudVisible && !state.titleScreenOpen && !state.photoModeOpen &&
          !state.garden && !state.guest && !state.restBenchOpen;
        const fieldHint = showField ? inspectField(world, hoveredTile) : null;
        const sameHover =
          state.hoveredTile === hoveredTile ||
          (state.hoveredTile !== null &&
            hoveredTile !== null &&
            state.hoveredTile.x === hoveredTile.x &&
            state.hoveredTile.y === hoveredTile.y &&
            state.hoveredTile.inRange === hoveredTile.inRange);
        const sameHotbar = areInventorySlotsEqual(state.hotbar, world.player.inventory, HOTBAR_SIZE);
        const sameInventory = areInventorySlotsEqual(
          state.inventory,
          world.player.inventory,
          INVENTORY_SIZE,
        );
        const nextPins = buildVillagerPins(world);
        const samePins = areVillagerPinsEqual(state.villagerPins, nextPins);
        const sameBulletin = areBulletinRequestsEqual(
          state.bulletinRequests,
          world.bulletinRequests,
        );
        const sameTiers =
          state.toolTiers.hoe === world.player.toolTiers.hoe &&
          state.toolTiers.wateringCan === world.player.toolTiers.wateringCan &&
          state.toolTiers.axe === world.player.toolTiers.axe &&
          state.toolTiers.pickaxe === world.player.toolTiers.pickaxe &&
          state.toolTiers.fishingRod === world.player.toolTiers.fishingRod;
        const samePrompt = arePromptsEqual(state.contextualPrompt, contextualPrompt);

        const chestTile = state.chestModal
          ? world.zones[state.chestModal.zone]
            ? getTile(world.zones[state.chestModal.zone]!, state.chestModal.x, state.chestModal.y)
            : undefined
          : undefined;
        const nextChestPlaceableId: 'chest' | 'auto_collector' =
          chestTile?.placeable?.id === 'auto_collector' ? 'auto_collector' : 'chest';
        const nextChestInv = chestTile?.placeable?.inventory ?? [];
        const nextChestTag = chestTile?.placeable?.colorTag ?? 'cedar';
        const sameChest =
          state.chestPlaceableId === nextChestPlaceableId &&
          state.chestColorTag === nextChestTag &&
          state.chestInventory.length === nextChestInv.length &&
          areInventorySlotsEqual(state.chestInventory, nextChestInv, nextChestInv.length);
        const sameUpgrade =
          (state.pendingUpgrade === null && world.pendingUpgrade === undefined) ||
          (state.pendingUpgrade !== null &&
            world.pendingUpgrade !== undefined &&
            state.pendingUpgrade.tool === world.pendingUpgrade.tool &&
            state.pendingUpgrade.targetTier === world.pendingUpgrade.targetTier &&
            state.pendingUpgrade.readyAtTotalDay === world.pendingUpgrade.readyAtTotalDay);
        const nextNestCount = world.coop.nestEggs.reduce((sum, s) => sum + s.count, 0);
        const sameCoop =
          state.coopBuilt === world.coop.built &&
          state.coopHayInTrough === world.coop.hayInTrough &&
          state.coopNestEggsCount === nextNestCount &&
          state.coopChickens.length === world.coop.chickens.length &&
          state.coopChickens.every(
            (c, i) =>
              world.coop.chickens[i]?.hearts === c.hearts &&
              world.coop.chickens[i]?.pettedToday === c.pettedToday,
          );
        const nextBarnGoodsCount = world.barn.collectedGoods.reduce((sum, s) => sum + s.count, 0);
        const sameBarn =
          state.barnBuilt === world.barn.built &&
          state.barnHayInTrough === world.barn.hayInTrough &&
          state.barnCollectedGoodsCount === nextBarnGoodsCount &&
          state.barnAnimals.length === world.barn.animals.length &&
          state.barnAnimals.every(
            (a, i) =>
              world.barn.animals[i]?.hearts === a.hearts &&
              world.barn.animals[i]?.pettedToday === a.pettedToday,
          );
        const sameDiscovered =
          state.discoveredItems.length === world.discoveredItems.length &&
          state.discoveredStarItems.length === world.discoveredStarItems.length;
        const sameFestivals =
          state.participatedFestivals.length === world.participatedFestivals.length;
        const sameFestivalBestScores = areNumberRecordsEqual(
          state.festivalBestScores,
          world.festivalBestScores,
        );
        const sameWindmill =
          state.windmill.queuedWheat === world.windmill.queuedWheat &&
          state.windmill.readyFlour === world.windmill.readyFlour &&
          state.windmill.readyHay === world.windmill.readyHay &&
          state.windmill.readyAtTotalDay === world.windmill.readyAtTotalDay;
        const sameOfferings =
          state.shrineOfferings.artisan === world.shrineOfferings.artisan &&
          state.shrineOfferings.fish === world.shrineOfferings.fish &&
          state.shrineOfferings.hearth === world.shrineOfferings.hearth &&
          state.shrineOfferings.harvest === world.shrineOfferings.harvest;
        const sameSeenHeartEvents = areStringArraysEqual(
          state.seenHeartEvents,
          world.seenHeartEvents,
        );
        const sameUnlockedRecipes = areStringArraysEqual(
          state.unlockedRecipes,
          world.unlockedRecipes,
        );
        const sameCookedRecipes = areStringArraysEqual(
          state.cookedRecipes,
          world.cookedRecipes,
        );
        const sameActiveBuffs = areActiveBuffsEqual(state.activeBuffs, world.activeBuffs);
        const nextFriendships = buildNpcFriendships(world);
        const sameFriendships = areNpcFriendshipsEqual(state.npcFriendships, nextFriendships);
        const sameCavern =
          state.cavernCurrentFloor === world.cavern.currentFloor &&
          state.cavernDeepestFloor === world.cavern.deepestFloor &&
          state.cavernUnlockedElevatorFloors.length ===
            world.cavern.unlockedElevatorFloors.length &&
          state.cavernUnlockedElevatorFloors.every(
            (f, i) => world.cavern.unlockedElevatorFloors[i] === f,
          );
        const sameMastery =
          state.totalCropsHarvested === world.totalCropsHarvested &&
          state.totalFishCaught === world.totalFishCaught &&
          state.totalGoldEarned === world.totalGoldEarned &&
          areStringArraysEqual(state.claimedMasteryPillars, world.claimedMasteryPillars);
        const nextCurioDisplay = world.curioDisplay ?? createInitialCurioDisplayState();
        const sameCurioDisplay =
          areStringArraysEqual(state.curioDisplay.donatedCurios, nextCurioDisplay.donatedCurios) &&
          areNumberArraysEqual(
            state.curioDisplay.claimedMilestones,
            nextCurioDisplay.claimedMilestones,
          ) &&
          areStringArraysEqual(
            state.curioDisplay.discoveredNotes,
            nextCurioDisplay.discoveredNotes,
          );
        const nextFocus = cameraFocus ?? {
          x: world.player.subX ?? world.player.x + 0.5,
          y: world.player.subY ?? world.player.y + 0.5,
        };
        const sameFocus =
          Math.abs(state.photoFocus.x - nextFocus.x) < 0.05 &&
          Math.abs(state.photoFocus.y - nextFocus.y) < 0.05;
        const learnedCalls = knownVoices(world).length;
        const guestReminder = nextGuestReminder(world, state.guestReminder);
        const nextDailySketch: DailySketchState = world.dailySketch ?? state.dailySketch;
        const sameDailySketch = areDailySketchesEqual(state.dailySketch, nextDailySketch);
        const nextPhotoAlbum = world.photoAlbum ?? [];
        const samePhotoAlbum = arePhotoAlbumsEqual(state.photoAlbum, nextPhotoAlbum);
        const nextDuskDone = world.duskCompanionshipDoneToday ?? {};
        const sameDuskDone = areDuskCompanionshipEqual(
          state.duskCompanionshipDoneToday,
          nextDuskDone,
        );

        if (
          state.year === world.calendar.year &&
          state.season === world.calendar.season &&
          state.day === world.calendar.day &&
          Math.floor(state.minuteOfDay) === Math.floor(world.calendar.minuteOfDay) &&
          sameMinute &&
          state.weather === world.weather &&
          state.tomorrowWeather === world.tomorrowWeather &&
          state.restorationStage === world.restorationStage &&
          state.projects === world.projects &&
          state.learnedCalls === learnedCalls &&
          state.guestVisits === world.guests.today &&
          sameFarmer &&
          state.guestReminder === guestReminder &&
          state.zone === world.activeZone &&
          state.cameraYawIndex === cameraYawIndex &&
          state.paused === paused &&
          state.gold === world.player.gold &&
          state.stamina === world.player.stamina &&
          state.maxStamina === world.player.maxStamina &&
          state.selectedSlot === world.player.selectedSlot &&
          state.wateringCanWater === world.player.wateringCanWater &&
          state.wateringCanMax === world.player.wateringCanMax &&
          state.objectiveStep === world.objectiveStep &&
          state.objectiveDismissed === world.objectiveDismissed &&
          sameTile &&
          sameHover &&
          shallow(state.fieldHint, fieldHint) &&
          sameHotbar &&
          sameInventory &&
          samePins &&
          sameBulletin &&
          sameTiers &&
          samePrompt &&
          sameChest &&
          sameUpgrade &&
          sameCoop &&
          sameBarn &&
          sameDiscovered &&
          sameFestivals &&
          sameFestivalBestScores &&
          sameWindmill &&
          sameOfferings &&
          sameSeenHeartEvents &&
          sameUnlockedRecipes &&
          sameCookedRecipes &&
          sameActiveBuffs &&
          sameFriendships &&
          sameCavern &&
          sameMastery &&
          sameCurioDisplay &&
          sameFocus &&
          sameDailySketch &&
          samePhotoAlbum &&
          sameDuskDone
        ) {
          return state;
        }

        const keepDraft = sameFarmer && sameTile && sameMinute &&
          state.zone === world.activeZone && state.weather === world.weather &&
          state.totalCropsHarvested === world.totalCropsHarvested;
        return {
          appearance: world.player.appearance,
          wardrobeDraft: keepDraft ? state.wardrobeDraft : null,
          guestBond,
          year: world.calendar.year,
          season: world.calendar.season,
          day: world.calendar.day,
          minuteOfDay: world.calendar.minuteOfDay,
          totalMinutes: world.calendar.totalMinutes,
          weather: world.weather,
          tomorrowWeather: world.tomorrowWeather,
          restorationStage: world.restorationStage,
          projects: world.projects,
          learnedCalls,
          guestVisits: world.guests.today,
          guestReminder,
          zone: world.activeZone,
          playerTile: { x: world.player.x, y: world.player.y },
          cameraYawIndex,
          hoveredTile,
          fieldHint,
          paused,
          gold: world.player.gold,
          stamina: world.player.stamina,
          maxStamina: world.player.maxStamina,
          selectedSlot: world.player.selectedSlot,
          hotbar: world.player.inventory
            .slice(0, HOTBAR_SIZE)
            .map((stack) => (stack ? { ...stack } : null)),
          inventory: world.player.inventory.map((stack) => (stack ? { ...stack } : null)),
          villagerPins: nextPins,
          bulletinRequests: world.bulletinRequests.map((req) => ({ ...req })),
          toolTiers: { ...world.player.toolTiers },
          wateringCanWater: world.player.wateringCanWater,
          wateringCanMax: world.player.wateringCanMax,
          objectiveStep: world.objectiveStep,
          objectiveDismissed: world.objectiveDismissed,
          contextualPrompt,
          chestPlaceableId: nextChestPlaceableId,
          chestInventory: nextChestInv.map((s) => ({ ...s })),
          chestColorTag: nextChestTag,
          pendingUpgrade: world.pendingUpgrade ? { ...world.pendingUpgrade } : null,
          coopBuilt: world.coop.built,
          coopHayInTrough: world.coop.hayInTrough,
          coopNestEggsCount: nextNestCount,
          coopChickens: world.coop.chickens.map((c) => ({ ...c })),
          barnBuilt: world.barn.built,
          barnHayInTrough: world.barn.hayInTrough,
          barnCollectedGoodsCount: nextBarnGoodsCount,
          barnAnimals: world.barn.animals.map((a) => ({ ...a })),
          windmill: { ...world.windmill },
          shrineOfferings: { ...world.shrineOfferings },
          participatedFestivals: [...world.participatedFestivals],
          festivalBestScores: { ...world.festivalBestScores },
          discoveredItems: [...world.discoveredItems],
          discoveredStarItems: [...world.discoveredStarItems],
          seenHeartEvents: [...world.seenHeartEvents],
          unlockedRecipes: [...world.unlockedRecipes],
          cookedRecipes: [...world.cookedRecipes],
          activeBuffs: world.activeBuffs.map((b) => ({ ...b })),
          npcFriendships: nextFriendships,
          cavernCurrentFloor: world.cavern.currentFloor,
          cavernDeepestFloor: world.cavern.deepestFloor,
          cavernUnlockedElevatorFloors: [...world.cavern.unlockedElevatorFloors],
          claimedMasteryPillars: [...world.claimedMasteryPillars],
          totalCropsHarvested: world.totalCropsHarvested,
          totalFishCaught: world.totalFishCaught,
          totalGoldEarned: world.totalGoldEarned,
          curioDisplay: {
            donatedCurios: [...nextCurioDisplay.donatedCurios],
            claimedMilestones: [...nextCurioDisplay.claimedMilestones],
            discoveredNotes: [...nextCurioDisplay.discoveredNotes],
          },
          photoFocus: { x: nextFocus.x, y: nextFocus.y },
          dailySketch: { ...nextDailySketch },
          photoAlbum: nextPhotoAlbum.map((entry) => ({ ...entry })),
          duskCompanionshipDoneToday: {
            mina: Boolean(nextDuskDone.mina),
            bram: Boolean(nextDuskDone.bram),
            sora: Boolean(nextDuskDone.sora),
            oren: Boolean(nextDuskDone.oren),
          },
        };
      }),
  }));
}

export const gameStore = createGameStore();

export function useGameStore<T>(selector: (state: GameUIState) => T): T {
  return useStore(gameStore, selector);
}
