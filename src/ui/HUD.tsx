import { GUESTS } from '../content/guests';
import { useState } from 'react';
import {
  FESTIVAL_DAY,
  FESTIVAL_END_MINUTE,
  FESTIVAL_START_MINUTE,
  getFestivalForSeason,
} from '../content/festivals';
import { getItemDef, type ToolKind } from '../content/items';
import type { QATelemetry } from '../game/QAHarness';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { getCavernStratum } from '../sim/cavern';
import { getFestivalParticipationKey } from '../sim/festivals';
import { HOTBAR_SIZE } from '../sim/inventory';
import { findBestHotbarEdible, getStaminaWarningTier } from '../sim/stamina';
import type { ActiveBuff, Season, ToolTier, ToolTiers, Weather } from '../sim/state';
import { formatClock } from '../sim/time';
import { CropCue, FirstMorning } from './FieldNotes';
import { GardenIcon } from './GardenIcon';
import { ItemIcon } from './ItemIcon';
import { getBuffBadgeToneClass } from './KitchenModal';
import { isHudModalOpen, useTouchControlsVisible } from './TouchControls';
import { shouldShowOnboardingPill } from './uiHelpers';
import './compactHud.css';

export function QATelemetryBadge({
  telemetry,
  belowObjective = false,
}: {
  telemetry: QATelemetry;
  belowObjective?: boolean;
}) {
  return (
    <aside
      className={`glimmer-qa-telemetry${belowObjective ? ' is-below-objective' : ''}`}
      data-testid="qa-telemetry"
    >
      <div>drawCalls: {telemetry.drawCalls}</div>
      <div>triangles: {telemetry.triangles}</div>
      <div>jsFrameMs: {telemetry.jsFrameMs.toFixed(2)}</div>
      <div>renderer: {telemetry.webglRenderer}</div>
      <div>consoleErrors: {telemetry.consoleErrors}</div>
      <div>yaw: {telemetry.cameraYawIndex}</div>
      <div>
        tile: {telemetry.playerTile.x},{telemetry.playerTile.y}
      </div>
      <div>
        zone: {telemetry.activeZone} | gold: {telemetry.gold} | stm: {telemetry.stamina} | slot:{' '}
        {telemetry.selectedSlot}
      </div>
      <div>
        lowRes: {telemetry.lowResWidth}x{telemetry.lowResHeight}
      </div>
    </aside>
  );
}

function SeasonGlyph({ season }: { season: Season }) {
  const colors: Record<Season, string> = {
    spring: '#f4a8b8',
    summer: '#4e9644',
    autumn: '#c44d34',
    winter: '#8cc6dc',
  };
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#264c30" d="M7 6h2v9H7zM1 9h4v1h2v4H4v-1H2v-2H1zm8 2h2V9h4v3h-2v1H9z" />
      <path fill="#8ec05a" d="M2 10h3v1h1v1H4v-1H2zm9 1h1v-1h2v1h-2v1h-1z" />
      <path fill="#4f3222" d="M6 0h4v2h3v5h-3v2H6V7H3V2h3z" />
      <path fill={colors[season]} d="M7 1h2v2h3v3H9v2H7V6H4V3h3z" />
      <path fill="#f2c144" d="M7 3h2v3H7z" />
    </svg>
  );
}

function ViewGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#4f3222" d="M1 2h6v2H3v3H1zm12 0h6v5h-2V4h-4zM1 13h2v3h4v2H1zm16 0h2v5h-6v-2h4z" />
      <path fill="#f2c144" d="M11 5h3v3h-3z" />
      <path fill="#2e5c4a" d="M4 12h2V9h2V6h2v3h2v3h4v3H4z" />
      <path fill="#8ec05a" d="M8 14v-2h2v-2h2V9h2v2h2v3z" />
      <path fill="#eef5fa" d="M8 6h2v3H8z" />
    </svg>
  );
}

function WeatherGlyph({ season, weather }: { season: Season; weather: Weather }) {
  const isSnow = season === 'winter' && weather === 'rainy';
  if (isSnow) {
    return (
      <svg className="glimmer-hud-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill="#368ba8"
          d="M7 1h2v5h5v2H9v5H7V8H2V6h5V1zm-3.2 2.2l1.4-1.4L8 4.6l2.8-2.8 1.4 1.4L9.4 6l2.8 2.8-1.4 1.4L8 7.4l-2.8 2.8-1.4-1.4L6.6 6 3.8 3.2z"
        />
      </svg>
    );
  }
  if (weather === 'rainy') {
    return (
      <svg className="glimmer-hud-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill="#485468"
          d="M4 9h8a3 3 0 0 0 .4-5.97A4 4 0 0 0 4.6 4.2 2.5 2.5 0 0 0 4 9z"
        />
        <path fill="#368ba8" d="M4 11h2v3H4zm3 1h2v3H7zm3-1h2v3h-2z" />
      </svg>
    );
  }
  if (weather === 'breezy') {
    return (
      <svg className="glimmer-hud-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill="#629c44"
          d="M2 5h8a2 2 0 1 0-2-2h1.5a.5.5 0 1 1 .5.5H2V5zm0 4h10.5a1.5 1.5 0 1 1-1.5 1.5H9.5A3 3 0 1 0 12.5 7.5H2V9zm0 3h6v1.5H2V12z"
        />
      </svg>
    );
  }
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="3.5" fill="#ffb84d" />
      <path
        fill="#d8943a"
        d="M7 1h2v2H7zm0 12h2v2H7zM1 7h2v2H1zm12 0h2v2h-2zM2.8 2.8l1.4-1.4L5.6 2.8 4.2 4.2zm7.6 7.6l1.4-1.4 1.4 1.4-1.4 1.4zM11.8 2.8l1.4 1.4-1.4 1.4-1.4-1.4zM4.2 10.4l1.4 1.4-1.4 1.4-1.4-1.4z"
      />
    </svg>
  );
}

function SpeakerGlyph({ muted }: { muted: boolean }) {
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#4f3222" d="M2 6h3l4-3v10L5 10H2V6z" />
      {muted ? (
        <path fill="#b84a39" d="M11 5h1v1h1v1h1v2h-1v1h-1v1h-1V9h1V7h-1V5zm2 0h1v1h-1V5zm0 5h1v1h-1v-1z" />
      ) : (
        <path fill="#629c44" d="M11 6h1v4h-1V6zm2-2h1v8h-1V4z" />
      )}
    </svg>
  );
}

function MapGlyph() {
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#a86a3d" d="M1 3l4-1 5 2 4-1v10l-4 1-5-2-4 1V3z" />
      <path fill="#efe4cf" d="M2 4l3-1v9l-3 1V4zm8 0l3-1v9l-3 1V4z" />
      <path fill="#d8943a" d="M5 3l5 2v9l-5-2V3z" />
      <path fill="#368ba8" d="M11 5h1v5h-1z" />
      <path fill="#629c44" d="M6 6h2v2H6z" />
    </svg>
  );
}

function JournalGlyph() {
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#4f3222" d="M3 2h10v12H3V2z" />
      <path fill="#a86a3d" d="M4 3h8v10H4V3z" />
      <path fill="#efe4cf" d="M5 4h6v8H5V4z" />
      <path fill="#b84a39" d="M3 4h2v2H3V4zm0 5h2v2H3V9z" />
      <path fill="#6e442c" d="M6 6h4v1H6V6zm0 2h4v1H6V8z" />
    </svg>
  );
}

function CameraGlyph() {
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#4f3222" d="M5 3h6v1h3v9H2V4h3V3z" />
      <path fill="#efe4cf" d="M3 5h10v7H3V5z" />
      <path fill="#4f3222" d="M6 6h4v5H6V6z" />
      <path fill="#5ec2c6" d="M7 7h2v3H7V7z" />
      <path fill="#ffb84d" d="M11 6h1v1h-1V6z" />
    </svg>
  );
}

function RowCycleGlyph() {
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#4f3222" d="M2 4h9V2l3 3-3 3V6H2V4zm12 8H5v2l-3-3 3-3v2h9v2z" />
    </svg>
  );
}

function resolveToolTier(toolKind: ToolKind | undefined, tiers: ToolTiers): ToolTier {
  switch (toolKind) {
    case 'hoe':
      return tiers.hoe;
    case 'watering_can':
      return tiers.wateringCan;
    case 'axe':
      return tiers.axe;
    case 'pickaxe':
      return tiers.pickaxe;
    case 'fishing_rod':
      return tiers.fishingRod;
    default:
      return 0;
  }
}

export interface FestivalHudBadgeProps {
  locale: Locale;
  year: number;
  season: Season;
  day: number;
  minuteOfDay: number;
  participatedFestivals: readonly string[];
  onClick?: () => void;
}

export function FestivalHudBadge({
  locale,
  year,
  season,
  day,
  minuteOfDay,
  participatedFestivals,
  onClick,
}: FestivalHudBadgeProps) {
  if (day !== FESTIVAL_DAY || minuteOfDay > FESTIVAL_END_MINUTE) {
    return null;
  }

  const dayFestival = getFestivalForSeason(season);
  const festivalIsLive =
    minuteOfDay >= FESTIVAL_START_MINUTE && minuteOfDay <= FESTIVAL_END_MINUTE;
  const festivalDone = participatedFestivals.includes(getFestivalParticipationKey(year, season));
  const festivalPillKey = festivalDone
    ? 'festivals.hudDone'
    : festivalIsLive
      ? 'festivals.hudActive'
      : 'festivals.hudUpcoming';

  return (
    <button
      type="button"
      className={`glimmer-festival-pill${festivalIsLive ? ' is-live' : ''}${festivalDone ? ' is-done' : ''}`}
      data-testid="hud-festival-pill"
      onClick={(e) => {
        e.currentTarget.blur();
        onClick?.();
      }}
    >
      <span className="glimmer-festival-pill-dot" aria-hidden="true" />
      <span>
        {translateKey(locale, festivalPillKey, {
          festival: translateKey(locale, dayFestival.nameKey),
          venue: translateKey(locale, `zones.${dayFestival.venue}`),
        })}
      </span>
    </button>
  );
}

function formatBuffRemaining(remainingMinutes: number, locale: Locale): string {
  const mins = Math.max(1, Math.ceil(remainingMinutes));
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    if (rem === 0) {
      return translateKey(locale, 'kitchen.durationHoursShort', { hours });
    }
    return translateKey(locale, 'kitchen.durationHoursMinsShort', { hours, mins: rem });
  }
  return translateKey(locale, 'kitchen.durationMinsShort', { mins });
}

export function HudBuffPills({
  locale,
  activeBuffs,
  totalMinutes,
}: {
  locale: Locale;
  activeBuffs: readonly ActiveBuff[];
  totalMinutes: number;
}) {
  const visibleBuffs = activeBuffs.filter((b) => b.expiresAtTotalMinutes > totalMinutes);
  if (visibleBuffs.length === 0) {
    return null;
  }

  return (
    <div className="glimmer-hud-buffs" data-testid="hud-buffs">
      {visibleBuffs.map((buff) => {
        const remaining = buff.expiresAtTotalMinutes - totalMinutes;
        const dishDef = getItemDef(buff.sourceItemId);
        const label = t(locale, `kitchen.buffs.${buff.kind}`);
        const duration = formatBuffRemaining(remaining, locale);
        return (
          <div
            key={buff.kind}
            className={`glimmer-hud-buff-pill ${getBuffBadgeToneClass(buff.kind)}`}
            data-testid={`hud-buff-${buff.kind}`}
            title={dishDef ? `${translateKey(locale, dishDef.nameKey)} (${label})` : label}
          >
            <ItemIcon itemId={buff.sourceItemId} size={16} />
            <span className="glimmer-hud-buff-label">{label}</span>
            <span className="glimmer-hud-buff-time">{duration}</span>
          </div>
        );
      })}
    </div>
  );
}

export function CavernHudBadge({
  locale,
  floor,
}: {
  locale: Locale;
  floor: number;
}) {
  const stratum = getCavernStratum(floor);
  return (
    <div
      className={`glimmer-cavern-pill is-${stratum}`}
      data-testid="hud-cavern-pill"
    >
      <span className="glimmer-cavern-pill-dot" aria-hidden="true" />
      <span>
        {translateKey(locale, 'cavern.hudPill', {
          floor,
          stratum: t(locale, `cavern.strata.${stratum}`),
        })}
      </span>
    </div>
  );
}

export function HUD() {
  const locale = useGameStore((s) => s.locale);
  const hudVisible = useGameStore((s) => s.hudVisible);
  const paused = useGameStore((s) => s.paused);
  const year = useGameStore((s) => s.year);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const minuteOfDay = useGameStore((s) => s.minuteOfDay);
  const totalMinutes = useGameStore((s) => s.totalMinutes);
  const weather = useGameStore((s) => s.weather);
  const zone = useGameStore((s) => s.zone);
  const cavernCurrentFloor = useGameStore((s) => s.cavernCurrentFloor);
  const gold = useGameStore((s) => s.gold);
  const stamina = useGameStore((s) => s.stamina);
  const maxStamina = useGameStore((s) => s.maxStamina);
  const staminaGuardPulse = useGameStore((s) => s.staminaGuardPulse);
  const selectedSlot = useGameStore((s) => s.selectedSlot);
  const hotbar = useGameStore((s) => s.hotbar);
  const toolTiers = useGameStore((s) => s.toolTiers);
  const wateringCanWater = useGameStore((s) => s.wateringCanWater);
  const wateringCanMax = useGameStore((s) => s.wateringCanMax);
  const objectiveStep = useGameStore((s) => s.objectiveStep);
  const objectiveDismissed = useGameStore((s) => s.objectiveDismissed);
  const visitCount = useGameStore((s) => s.guestVisits.length);
  const reminder = useGameStore((s) => s.guestReminder);
  const finishGuestReminder = useGameStore((s) => s.finishGuestReminder);
  const morningNoteKey = useGameStore((s) => s.morningNoteKey);
  const toast = useGameStore((s) => s.toast);
  const contextualPrompt = useGameStore((s) => s.contextualPrompt);
  const modalOpen = useGameStore(isHudModalOpen);
  const titleScreenOpen = useGameStore((s) => s.titleScreenOpen);
  const photoModeOpen = useGameStore((s) => s.photoModeOpen);
  const restBenchOpen = useGameStore((s) => s.restBenchOpen);
  const participatedFestivals = useGameStore((s) => s.participatedFestivals);
  const activeBuffs = useGameStore((s) => s.activeBuffs);
  const dialogueOpen = useGameStore((s) => s.dialogue !== null);
  const sleepConfirmOpen = useGameStore((s) => s.sleepConfirmOpen);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const touchControls = useTouchControlsVisible();
  const gamepad = useGameStore((s) => s.gamepadConnected);
  const fieldAvailable = useGameStore((s) => s.fishing.phase === 'idle');
  const actions = useGameStore((s) => s.actions);
  const qaTelemetryEnabled = useGameStore((s) => s.qaTelemetryEnabled);
  const qaTelemetry = useGameStore((s) => s.qaTelemetry);
  const [controlsExpanded, setControlsExpanded] = useState(false);

  const inStudio = useGameStore((s) => !!s.garden || !!s.guest);
  const showGameplayHud = hudVisible && !titleScreenOpen && !photoModeOpen && !inStudio;
  const showTelemetryBadge = qaTelemetryEnabled && qaTelemetry !== null;
  if (!showGameplayHud && !showTelemetryBadge && !sleepConfirmOpen) {
    return null;
  }

  const weatherKey =
    season === 'winter' && weather === 'rainy'
      ? ('weather.snowfall' as const)
      : (`weather.${weather}` as const);
  const dayText = translateKey(locale, 'hud.dayLabel', { day });
  const staminaPct = maxStamina > 0 ? Math.max(0, Math.min(100, (stamina / maxStamina) * 100)) : 0;
  const staminaTier = getStaminaWarningTier(stamina, maxStamina);
  const showGuardShake = staminaGuardPulse > 0 && staminaTier === 'critical';
  const staminaLevelClass =
    staminaTier === 'critical'
      ? 'is-critical'
      : staminaTier === 'low'
        ? 'is-low'
        : staminaPct <= 50
          ? 'is-mid'
          : 'is-high';
  const bestEdible = findBestHotbarEdible(hotbar);
  const bestEdibleDef = bestEdible ? getItemDef(bestEdible.itemId) : undefined;
  const showEdibleSlotHint = staminaTier === 'low' || staminaTier === 'critical';
  const toastToneClass =
    toast?.tone === 'warn' ? ' is-warn' : toast?.tone === 'danger' ? ' is-danger' : '';

  const selectedStack = hotbar[selectedSlot] ?? null;
  const selectedDef = selectedStack ? getItemDef(selectedStack.itemId) : undefined;
  const showField = showGameplayHud && fieldAvailable && !modalOpen;
  const showObjectivePill =
    showField &&
    shouldShowOnboardingPill({
      objectiveDismissed,
      objectiveStep,
      year,
      season,
      day,
      zone,
    });

  const showFatigueCue = showGameplayHud && staminaTier === 'critical' && !modalOpen;

  function shortcut(label: string, keys: string) {
    return touchControls ? label : `${label} (${keys})`;
  }

  return (
    <>
      {showFatigueCue && (
        <div
          className="glimmer-fatigue-vignette"
          data-testid="stamina-fatigue-vignette"
          aria-hidden="true"
        />
      )}
      <div className="glimmer-ui-overlay" data-touch={touchControls} inert={modalOpen}>
      {showGameplayHud && (
        <div className="hud-updates">
          {/* Top-Left Dismissible Day 1 Objective Pill */}
          {showObjectivePill && <FirstMorning touch={touchControls} />}

          {/* Top-Center Floating Toasts & Morning Note Banner */}
          <div className="glimmer-hud-top-center">
            {toast && (
              <div
                className={`glimmer-toast-pill${toastToneClass}`}
                role="status"
                data-testid="hud-toast"
              >
                {toast.titleKey && (
                  <div className="glimmer-toast-title">
                    {translateKey(locale, toast.titleKey)}
                  </div>
                )}
                <div className="glimmer-toast-body">
                  {translateKey(locale, toast.messageKey, toast.params)}
                </div>
              </div>
            )}

            {morningNoteKey && !modalOpen && (
              <div className="glimmer-morning-note" data-testid="morning-note-banner">
                <div className="glimmer-morning-note-header">
                  <span className="glimmer-morning-note-title">
                    {t(locale, 'notes.orenTitle')}
                  </span>
                  <button
                    type="button"
                    className="glimmer-icon-close-btn"
                    aria-label={t(locale, 'objectives.dismiss')}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      actions?.dismissMorningNote();
                    }}
                  >
                    ×
                  </button>
                </div>
                <p className="glimmer-morning-note-body">
                  {translateKey(locale, morningNoteKey)}
                </p>
              </div>
            )}

            {reminder && !showObjectivePill && showField && !toast && (zone === 'farmhouse' || zone === 'homestead') && (
              <div
                className="guest-arrival"
                key={reminder.key}
                role="status"
                onAnimationEnd={() => finishGuestReminder(reminder)}
              >
                <strong>♪ {translateKey(locale, 'guests.arrival', {
                  name: t(locale, `guests.species.${reminder.id}.name`),
                  perch: t(locale, `garden.designs.${GUESTS[reminder.id].perch}`),
                })}</strong>
                <span>{t(locale, 'guests.locate')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {showGameplayHud && (
        <>
          {/* Top-Right Cozy Pastoral Dial */}
          <aside className="glimmer-hud-top-right" aria-label={t(locale, `zones.${zone}`)}>
            <div className="glimmer-hud-pill">
              <div className="hud-readings">
                <div className="glimmer-hud-row">
                  <span className="glimmer-zone-badge" data-testid="hud-zone">
                    {t(locale, `zones.${zone}`)}
                  </span>
                  <span className="glimmer-season-chip">
                    <SeasonGlyph season={season} />
                    <span>{t(locale, `seasons.${season}`)}</span>
                    <span>{dayText}</span>
                    <span className="hud-short-date">
                      {translateKey(locale, 'field.date', { season: t(locale, `seasons.${season}`), day })}
                    </span>
                  </span>
                </div>

                <div className="glimmer-hud-row glimmer-hud-row-bottom">
                  <span className="glimmer-clock-readout" data-testid="hud-clock">
                    {formatClock(minuteOfDay)}
                  </span>
                  <span className="glimmer-weather-chip" title={t(locale, weatherKey)}>
                    <WeatherGlyph season={season} weather={weather} />
                    <span>{t(locale, weatherKey)}</span>
                  </span>
                  <span className="glimmer-gold-pill" data-testid="hud-gold">
                    <span className="glimmer-coin-dot" aria-hidden="true" />
                    <span>{gold} g</span>
                  </span>
                </div>
              </div>

              <div className="glimmer-hud-row glimmer-hud-actions-row">
                {paused && <span className="glimmer-paused-tag">{t(locale, 'hud.paused')}</span>}
                <button
                  type="button"
                  className={`glimmer-hud-icon-btn${audioMuted ? ' is-muted' : ''}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.toggleMute();
                  }}
                  title={shortcut(t(locale, audioMuted ? 'hud.unmute' : 'hud.mute'), 'N')}
                  aria-label={t(locale, audioMuted ? 'hud.unmute' : 'hud.mute')}
                  data-testid="hud-mute-btn"
                >
                  <SpeakerGlyph muted={audioMuted} />
                </button>
                <button
                  type="button"
                  className="glimmer-hud-icon-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.openJournal('inventory');
                  }}
                  title={shortcut(t(locale, 'hud.journalBtn'), 'Tab / I / C')}
                  aria-label={t(locale, 'hud.journalBtn')}
                  data-testid="hud-journal-btn"
                >
                  <JournalGlyph />
                </button>
                <button
                  type="button"
                  className="glimmer-hud-icon-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.toggleWorldMap();
                  }}
                  title={shortcut(t(locale, 'hud.mapBtn'), 'M')}
                  aria-label={t(locale, 'hud.mapBtn')}
                  data-testid="hud-map-btn"
                >
                  <MapGlyph />
                </button>
                <button
                  type="button"
                  className="glimmer-hud-icon-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.togglePhotoMode();
                  }}
                  title={shortcut(t(locale, 'hud.photoBtn'), 'P')}
                  aria-label={t(locale, 'hud.photoBtn')}
                  data-testid="hud-photo-btn"
                >
                  <CameraGlyph />
                </button>
                <button
                  type="button"
                  className="glimmer-hud-icon-btn glimmer-hud-pause-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.togglePauseModal();
                  }}
                  title={shortcut(t(locale, 'hud.pauseBtn'), 'Esc')}
                  aria-label={t(locale, 'hud.pauseBtn')}
                  data-testid="hud-pause-btn"
                >
                  <span>{t(locale, 'hud.pauseBtn')}</span>
                </button>
              </div>
            </div>

            {showField && (
              <div className="field-buttons">
                <button
                  type="button"
                  className="field-view"
                  aria-keyshortcuts="V"
                  disabled={paused}
                  aria-label={t(locale, 'field.view')}
                  title={`${shortcut(t(locale, 'field.view'), 'V')}  ${t(locale, 'field.frames')}`}
                  data-testid="hud-view-btn"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    actions?.cycleView();
                  }}
                >
                  <ViewGlyph />
                  {!touchControls && <kbd>V</kbd>}
                </button>
                {zone === 'homestead' && (
                  <button
                    type="button"
                    className="garden-toggle"
                    data-testid="hud-garden-btn"
                    aria-keyshortcuts="B"
                    title={shortcut(t(locale, 'garden.title'), 'B')}
                    onClick={() => actions?.gardenCommand('toggle')}
                  >
                    <GardenIcon design="trellis" tint="honey" />
                    <span className="hud-garden-name">{t(locale, 'garden.title')}</span>
                    {!touchControls && <kbd>B</kbd>}
                    {visitCount > 0 && <span>♪ {visitCount}</span>}
                  </button>
                )}
              </div>
            )}

            {zone === 'cavern' && (
              <CavernHudBadge locale={locale} floor={cavernCurrentFloor} />
            )}

            <FestivalHudBadge
              locale={locale}
              year={year}
              season={season}
              day={day}
              minuteOfDay={minuteOfDay}
              participatedFestivals={participatedFestivals}
              onClick={() => actions?.openFestivalModal()}
            />

            <HudBuffPills locale={locale} activeBuffs={activeBuffs} totalMinutes={totalMinutes} />
          </aside>

          {/* Bottom-Left Compact Controls Hint */}
          {!touchControls && (
          <div className="glimmer-hud-bottom-left" aria-label={t(locale, 'hud.controlsHint')}>
            {controlsExpanded ? (
              <div className="glimmer-controls-pill" data-testid="controls-legend">
                <div className="glimmer-controls-grid">
                  <span className="glimmer-control-item">
                    <kbd className="glimmer-kbd">WASD</kbd>
                    <span>{t(locale, 'hud.move')}</span>
                  </span>
                  <span className="glimmer-control-item">
                    <kbd className="glimmer-kbd">Shift</kbd>
                    <span>{t(locale, 'hud.stroll')}</span>
                  </span>
                  <span className="glimmer-control-item">
                    <kbd className="glimmer-kbd">Q / E</kbd>
                    <span>{t(locale, 'hud.rotate')}</span>
                  </span>
                  <span className="glimmer-control-item">
                    <kbd className="glimmer-kbd">L-Click / Space</kbd>
                    <span>{t(locale, 'hud.action')}</span>
                  </span>
                  <span className="glimmer-control-item">
                    <kbd className="glimmer-kbd">F / R-Click</kbd>
                    <span>{t(locale, 'hud.interact')}</span>
                  </span>
                  <span className="glimmer-control-item">
                    <kbd className="glimmer-kbd">G</kbd>
                    <span>{t(locale, 'hud.gift')}</span>
                  </span>
                  <span className="glimmer-control-item">
                    <kbd className="glimmer-kbd">Tab / I / C</kbd>
                    <span>{t(locale, 'hud.journalBtn')}</span>
                  </span>
                  <span className="glimmer-control-item">
                    <kbd className="glimmer-kbd">R</kbd>
                    <span>{t(locale, 'hud.cycleHotbarRow')}</span>
                  </span>
                </div>
                <button
                  type="button"
                  className="glimmer-controls-toggle-btn"
                  data-testid="controls-legend-toggle"
                  aria-expanded={true}
                  aria-label={t(locale, 'hud.controlsHide')}
                  title={t(locale, 'hud.controlsHide')}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.playUiClick();
                    setControlsExpanded(false);
                  }}
                >
                  ?
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="glimmer-controls-toggle-btn is-collapsed"
                data-testid="controls-legend-toggle"
                aria-expanded={false}
                aria-label={t(locale, 'hud.controlsShow')}
                title={t(locale, 'hud.controlsShow')}
                onClick={(e) => {
                  e.currentTarget.blur();
                  actions?.playUiClick();
                  setControlsExpanded(true);
                }}
              >
                ?
              </button>
            )}
          </div>
          )}

          {/* Bottom-Center Prompt + Tooltip + 9-Slot Hotbar */}
          {!restBenchOpen && (
          <div className="glimmer-hud-bottom-center">
            {showField && <CropCue />}
            {contextualPrompt && !modalOpen && (
              <div className="glimmer-context-prompt" data-testid="contextual-prompt">
                {contextualPrompt.pointer === 'click' && <kbd className="glimmer-kbd">L-Click / R-Click</kbd>}
                {contextualPrompt.pointer === 'approach' && <span>{t(locale, 'field.closer')}</span>}
                {!contextualPrompt.pointer && touchControls && <kbd className="glimmer-kbd">{t(locale, 'touch.interact')}</kbd>}
                {!contextualPrompt.pointer && !touchControls && gamepad && <kbd className="glimmer-kbd">X</kbd>}
                {!contextualPrompt.pointer && !touchControls && !gamepad && (
                  <>
                    <kbd className="glimmer-kbd">F</kbd>
                    <span>/</span>
                    <kbd className="glimmer-kbd">R-Click</kbd>
                  </>
                )}
                <span className="glimmer-context-prompt-label">
                  {contextualPrompt.itemKey
                    ? translateKey(locale, contextualPrompt.actionKey, {
                        item: translateKey(locale, contextualPrompt.itemKey),
                      })
                    : translateKey(locale, contextualPrompt.actionKey)}
                </span>
              </div>
            )}

            {selectedStack && selectedDef && !dialogueOpen && (
              <div className="glimmer-item-tooltip" data-testid="hotbar-tooltip">
                <span className="hud-item-name">{translateKey(locale, selectedDef.nameKey)}</span>
                {selectedStack.quality === 1 && (
                  <span className="glimmer-star-badge">★ {t(locale, 'hud.starQuality')}</span>
                )}
                {selectedDef.toolKind === 'watering_can' && (
                  <span className="glimmer-tooltip-meta">
                    <span className="hud-water-count">
                      {t(locale, 'hud.waterCan')}: {wateringCanWater}/{wateringCanMax}
                    </span>
                  </span>
                )}
                {typeof selectedDef.edibleStamina === 'number' && selectedDef.edibleStamina > 0 && (
                  <span className="glimmer-tooltip-meta">
                    {translateKey(locale, 'hud.edibleHint', {
                      stamina: selectedDef.edibleStamina,
                    })}
                  </span>
                )}
              </div>
            )}

            <div className="glimmer-hotbar-wrap">
              <span className="glimmer-hotbar-balance-spacer" aria-hidden="true" />
              <nav
                className="glimmer-hotbar"
                aria-label={t(locale, 'hud.slotSelect')}
                data-testid="hotbar"
              >
                {Array.from({ length: HOTBAR_SIZE }, (_, index) => {
                  const stack = hotbar[index] ?? null;
                  const def = stack ? getItemDef(stack.itemId) : undefined;
                  const isSelected = index === selectedSlot;
                  const tier = resolveToolTier(def?.toolKind, toolTiers);
                  const isWateringCan = def?.toolKind === 'watering_can';
                  const waterPct =
                    wateringCanMax > 0
                      ? Math.max(0, Math.min(100, (wateringCanWater / wateringCanMax) * 100))
                      : 0;
                  const showCount =
                    stack !== null &&
                    (stack.count > 1 || (def !== undefined && def.stackable));
                  const isEdibleHint =
                    showEdibleSlotHint &&
                    typeof def?.edibleStamina === 'number' &&
                    def.edibleStamina > 0;

                  const label = [String(index + 1)];
                  if (def) label.push(translateKey(locale, def.nameKey));
                  if (showCount) label.push(String(stack.count));
                  if (stack?.quality === 1) label.push(t(locale, 'hud.starQuality'));
                  if (isWateringCan) label.push(`${wateringCanWater}/${wateringCanMax}`);

                  return (
                    <button
                      key={index}
                      type="button"
                      className={`glimmer-hotbar-slot${isSelected ? ' is-selected' : ''}${isEdibleHint ? ' is-edible-hint' : ''}`}
                      data-testid={`hotbar-slot-${index}`}
                      aria-pressed={isSelected}
                      aria-label={label.join(' ')}
                      title={def ? translateKey(locale, def.nameKey) : `${index + 1}`}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        actions?.selectHotbarSlot(index);
                      }}
                    >
                      <span className="glimmer-slot-key">{index + 1}</span>
                      {stack && (
                        <>
                          <ItemIcon
                            itemId={stack.itemId}
                            size={32}
                            toolTier={tier}
                            quality={stack.quality}
                            className="glimmer-slot-icon"
                          />
                          {stack.quality === 1 && (
                            <span className="glimmer-slot-star" aria-label={t(locale, 'hud.starQuality')}>
                              ★
                            </span>
                          )}
                          {showCount && <span className="glimmer-slot-count">{stack.count}</span>}
                          {isWateringCan && (
                            <span className="glimmer-can-meter" aria-hidden="true">
                              <span
                                className="glimmer-can-meter-fill"
                                style={{ width: `${waterPct}%` }}
                              />
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </nav>
              <button
                type="button"
                className="glimmer-hotbar-cycle-btn"
                data-testid="hotbar-cycle-row-btn"
                title={t(locale, touchControls ? 'hud.cycleHotbarRow' : 'hud.cycleHotbarRowHint')}
                aria-label={t(locale, 'hud.cycleHotbarRow')}
                onClick={(e) => {
                  e.currentTarget.blur();
                  actions?.cycleHotbarRow(e.shiftKey ? -1 : 1);
                }}
              >
                <RowCycleGlyph />
                <span className="glimmer-hotbar-cycle-key">{touchControls ? t(locale, 'field.rows') : 'R'}</span>
              </button>
            </div>
          </div>
          )}

          {/* Right-Side Vertical Cozy Stamina Bar */}
          <aside
            className="glimmer-hud-bottom-right"
            aria-label={t(locale, 'hud.stamina')}
            data-testid="stamina-bar"
            data-stamina-tier={staminaTier}
            title={
              staminaTier === 'critical'
                ? t(locale, 'hud.staminaCritical')
                : staminaTier === 'low'
                  ? t(locale, 'hud.staminaLow')
                  : t(locale, 'hud.stamina')
            }
          >
            {showFatigueCue && (
              <div
                className="glimmer-stamina-warning-chip"
                data-testid="stamina-warning-chip"
                role="status"
              >
                <div className="glimmer-stamina-warning-title">
                  {t(locale, 'hud.staminaCritical')}
                </div>
                {bestEdible && bestEdibleDef ? (
                  <button
                    type="button"
                    className="glimmer-stamina-eat-btn"
                    data-testid="stamina-eat-hint-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      actions?.selectHotbarSlot(bestEdible.slotIndex);
                    }}
                  >
                    {translateKey(locale, touchControls ? 'field.selectFood' : 'hud.staminaEatHint', {
                      key: bestEdible.slotIndex + 1,
                      item: translateKey(locale, bestEdibleDef.nameKey),
                    })}
                  </button>
                ) : (
                  <div className="glimmer-stamina-rest-hint">
                    {t(locale, 'hud.staminaRestHint')}
                  </div>
                )}
              </div>
            )}
            <div
              key={showGuardShake ? staminaGuardPulse : 0}
              className={`glimmer-stamina-frame${staminaTier === 'low' ? ' is-low' : staminaTier === 'critical' ? ' is-critical' : ''}${showGuardShake ? ' is-guard-shake' : ''}`}
            >
              <div className="glimmer-stamina-label">{t(locale, 'hud.stamina')}</div>
              <svg className="hud-energy" width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
                <path fill="#4f3222" d="M7 0h6L9 6h5L5 16H3l3-7H2z" />
                <path fill="#f2c144" d="M8 1h3L7 7h5l-7 7 3-6H4z" />
              </svg>
              <div className="glimmer-stamina-track">
                <div
                  className={`glimmer-stamina-fill ${staminaLevelClass}`}
                  style={{ '--energy': `${staminaPct}%` } as React.CSSProperties}
                />
              </div>
              <div className="glimmer-stamina-val">{Math.round(stamina)}</div>
            </div>
          </aside>
        </>
      )}

        {showTelemetryBadge && (
          <QATelemetryBadge telemetry={qaTelemetry} belowObjective={showObjectivePill} />
        )}
      </div>

      {sleepConfirmOpen && (
        <div
          className="glimmer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="glimmer-sleep-confirm-title"
          data-testid="sleep-confirm-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              actions?.cancelSleep();
            }
          }}
        >
          <div className="glimmer-wood-frame glimmer-sleep-confirm-card">
            <h2 id="glimmer-sleep-confirm-title" className="glimmer-pause-title">
              {t(locale, 'farmhouse.earlySleepTitle')}
            </h2>
            <p className="glimmer-sleep-confirm-body">{t(locale, 'farmhouse.earlySleepBody')}</p>
            <div className="glimmer-sleep-confirm-actions">
              <button
                type="button"
                className="glimmer-secondary-btn glimmer-btn-compact"
                data-testid="sleep-confirm-cancel"
                onClick={(e) => {
                  e.currentTarget.blur();
                  actions?.cancelSleep();
                }}
              >
                {t(locale, 'farmhouse.earlySleepCancel')} (Esc)
              </button>
              <button
                type="button"
                className="glimmer-primary-btn glimmer-btn-compact"
                data-testid="sleep-confirm-accept"
                onClick={(e) => {
                  e.currentTarget.blur();
                  actions?.confirmSleep();
                }}
              >
                {t(locale, 'farmhouse.earlySleepConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
