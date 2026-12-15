import { GUESTS, type GuestNote } from '../content/guests';
import type { GuestVoice } from '../audio/GuestVoice';
import type { SimActionResult } from '../sim/events';
import { answerGuest, type GuestVisit } from '../sim/guests';
import type { WorldState } from '../sim/state';

export type GuestCommand = GuestNote | 'replay' | 'join' | 'close' | 'undo' | 'concert';

export function guestKey(code: string): GuestCommand | undefined {
  switch (code) {
    case 'Digit1': return 1;
    case 'Digit2': return 2;
    case 'Digit3': return 3;
    case 'Digit4': return 4;
    case 'Digit5': return 5;
    case 'Enter': return 'concert';
    case 'KeyR': return 'replay';
    case 'KeyJ': return 'join';
    case 'Backspace': return 'undo';
    case 'Escape': return 'close';
  }
}

export interface GuestView {
  opening: boolean;
  visit: GuestVisit;
  matched: number;
  trust: number;
  wrong: boolean;
  success: boolean;
  reward: number;
  playback: number;
  greeted: boolean;
}

export function beginCall(world: WorldState, visit: GuestVisit): GuestView {
  const record = world.guests.records[visit.id]!;
  return {
    opening: world.calendar.totalDay === 1 && visit.id === 'hare',
    visit, matched: 0, trust: record.trust, wrong: false, success: false, reward: 0,
    playback: 1, greeted: record.lastGreeting === world.calendar.totalDay,
  };
}

export function playCall(
  world: WorldState, view: GuestView, command: Exclude<GuestCommand, 'close' | 'concert'>, voice: GuestVoice,
): SimActionResult | undefined {
  const { visit } = view;
  const call = GUESTS[visit.id].call;
  view.wrong = false;
  if (view.success) view.matched = 0;
  view.success = false;
  view.reward = 0;
  if (command === 'undo') {
    view.playback = 0;
    voice.stop();
    view.matched = Math.max(0, view.matched - 1);
    return;
  }
  if (command === 'replay' || command === 'join') {
    voice.play(call);
    view.playback++;
    if (command === 'replay') return;
  } else {
    view.playback = 0;
    voice.play([command]);
    if (command !== call[view.matched]) {
      view.wrong = true;
      return;
    }
    view.matched++;
    if (view.matched < call.length) return;
  }
  const result = answerGuest(world, visit, command === 'join' ? 'join' : call);
  const event = result.events[0];
  if (event?.type === 'GUEST_ECHOED') {
    view.trust = event.trust;
    view.matched = call.length;
    view.success = true;
    view.greeted = true;
    view.reward = event.reward;
  }
  return result;
}
