import { EXHAUSTION_OVERRIDE_WINDOW_MS } from '../sim/stamina';

export interface ExhaustionGuardState {
  overrideUntilMs: number;
  lastBlockedMs: number;
}

export function createExhaustionGuardState(): ExhaustionGuardState {
  return {
    overrideUntilMs: 0,
    lastBlockedMs: 0,
  };
}

export function resetExhaustionGuard(state: ExhaustionGuardState): void {
  state.overrideUntilMs = 0;
  state.lastBlockedMs = 0;
}

export function evaluateExhaustionGuard(params: {
  currentStamina: number;
  actionStaminaCost: number;
  isRepeat: boolean;
  nowMs: number;
  state: ExhaustionGuardState;
  overrideWindowMs?: number;
}): { allow: boolean; blockedByGuard: boolean; stopHoldRepeat: boolean } {
  const {
    currentStamina,
    actionStaminaCost,
    isRepeat,
    nowMs,
    state,
    overrideWindowMs = EXHAUSTION_OVERRIDE_WINDOW_MS,
  } = params;

  if (actionStaminaCost <= 0 || currentStamina > actionStaminaCost) {
    return { allow: true, blockedByGuard: false, stopHoldRepeat: false };
  }

  if (isRepeat) {
    state.overrideUntilMs = nowMs + overrideWindowMs;
    state.lastBlockedMs = nowMs;
    return { allow: false, blockedByGuard: true, stopHoldRepeat: true };
  }

  if (state.overrideUntilMs > 0 && nowMs <= state.overrideUntilMs) {
    state.overrideUntilMs = 0;
    return { allow: true, blockedByGuard: false, stopHoldRepeat: true };
  }

  state.overrideUntilMs = nowMs + overrideWindowMs;
  state.lastBlockedMs = nowMs;
  return { allow: false, blockedByGuard: true, stopHoldRepeat: true };
}
