import { createContext, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Postcard } from '../content/postcard';
import { PostcardSession } from '../game/PostcardSession';
import { PersistenceDriver } from '../game/Persistence';
import { postcardUrl } from '../game/postcard';
import { gameStore, useGameStore } from '../game/store';
import { DICTIONARIES } from '../i18n';
import { postcardText } from '../i18n/postcard';
import { guestAnswer } from '../sim/gardenScore';
import { formatClock } from '../sim/time';
import { GuestPortrait } from './GuestPortrait';
import { PostcardStamp } from './PostcardStamp';
import './postcard.css';

export interface PostcardPreview {
  card: Postcard;
  audio: AudioEngine;
}

export const ComposePostcard = createContext<(() => PostcardPreview | null) | null>(null);

function CopyLink({ url }: { url: string | null }) {
  const copy = postcardText[useGameStore((s) => s.locale)];
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'private' | 'copied' | 'failed'>('private');

  async function copyLink() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      if (input.current) setStatus('copied');
    } catch {
      if (!input.current) return;
      input.current.focus();
      input.current.select();
      setStatus('failed');
    }
  }

  if (!url) return <p role="status">{copy.unavailable}</p>;
  return (
    <div className="postcard-copy">
      <input ref={input} aria-label={copy.link} readOnly value={url}
        onFocus={(event) => event.currentTarget.select()} onClick={(event) => event.currentTarget.select()} />
      <button type="button" onClick={copyLink}>{copy.copy}</button>
      <p role="status" data-status={status}>{copy[status]}</p>
    </div>
  );
}

interface ViewerProps {
  card: Postcard | 'invalid';
  sourceAudio?: AudioEngine;
  onLeave: () => void;
}

export function PostcardViewer({ card, sourceAudio, onLeave }: ViewerProps) {
  const composing = !!sourceAudio;
  const locale = useGameStore((s) => s.locale);
  const toggleLocale = useGameStore((s) => s.toggleLocale);
  const { hud, garden, seasons, guests } = DICTIONARIES[locale];
  const copy = postcardText[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const session = useRef<PostcardSession | null>(null);
  const [muted, setMuted] = useState(() => gameStore.getState().audioMuted);
  const [step, setStep] = useState(-1);
  const [played, setPlayed] = useState(false);
  const [selected, setSelected] = useState(() => card === 'invalid' ? [] : card.guests);
  const [settings] = useState(() => composing
    ? gameStore.getState().accessibility
    : new PersistenceDriver().loadAccessibilitySettings());

  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    panel.querySelector<HTMLButtonElement>('[data-primary]')?.focus({ preventScroll: true });
    return () => panel.close();
  }, []);

  useLayoutEffect(() => {
    if (card === 'invalid' || !mount.current) return;
    const state = gameStore.getState();
    const reducedMotion = settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const player = new PostcardSession(mount.current, card, {
      muted: state.audioMuted, masterVolume: state.masterVolume, musicVolume: state.musicVolume,
      reducedMotion, sourceAudio,
    }, setStep);
    session.current = player;
    return () => {
      player.dispose();
      session.current = null;
    };
  }, [card, settings, sourceAudio]);

  function toggleMute() {
    session.current?.setMuted(!muted);
    setMuted(!muted);
  }

  function keyDown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) onLeave();
      return;
    }
    if (event.repeat || event.target instanceof HTMLInputElement) return;
    if (event.code === 'KeyN') toggleMute();
    if (event.code === 'KeyQ') session.current?.rotate(1);
    if (event.code === 'KeyE') session.current?.rotate(-1);
  }

  const language = <button type="button" onClick={toggleLocale}>{hud.langToggle}</button>;
  if (card === 'invalid') {
    return (
      <dialog ref={dialog} className="postcard postcard-error" lang={locale} onKeyDown={keyDown}
        onCancel={onLeave} data-testid="postcard-invalid" aria-labelledby="postcard-title">
        <PostcardStamp season="winter" />
        <h2 id="postcard-title">{copy.invalid}</h2>
        <p>{copy.damaged}</p>
        <div>{language}<button type="button" data-primary onClick={onLeave}>{copy.leave}</button></div>
      </dialog>
    );
  }

  const url = composing ? postcardUrl(window.location.href, { ...card, guests: selected }) : null;
  const playLabel = played ? copy.replay : copy.play;

  return (
    <dialog ref={dialog} className="postcard" lang={locale} data-testid="postcard" data-season={card.season}
      data-font-scale={settings.fontScale} data-high-contrast={settings.highContrast}
      onKeyDown={keyDown} onPointerDown={(event) => event.stopPropagation()}
      onCancel={onLeave} aria-labelledby="postcard-title">
      <header>
        <PostcardStamp season={card.season} />
        <div className="postcard-caption">
          <h2 id="postcard-title">{copy.title}</h2>
          <p>
            <span>{seasons[card.season]}</span>
            <span>{formatClock(card.minuteOfDay)}</span>
            <span>{card.score.bpm} BPM</span>
          </p>
        </div>
        {language}
        <button type="button" data-testid="postcard-leave" onClick={onLeave}>
          {composing ? copy.back : copy.leave} <kbd>Esc</kbd>
        </button>
      </header>
      <div className="postcard-window" ref={mount} />
      <footer>
        <div className="postcard-transport">
          <button type="button" aria-label={garden.ccw} title={garden.ccw}
            onClick={() => session.current?.rotate(1)}>↶ <kbd>Q</kbd></button>
          <button type="button" aria-label={garden.cw} title={garden.cw}
            onClick={() => session.current?.rotate(-1)}><kbd>E</kbd> ↷</button>
          <div className="postcard-roll" aria-hidden="true">
            {card.score.notes.map((note, i) => (
              <i key={i} data-active={step === i || step === card.score.notes.length}
                style={{ height: 4 + 4 * (note ?? guestAnswer(card.score, i) ?? 0) }} />
            ))}
          </div>
          <button type="button" data-primary data-testid="postcard-play" onClick={() => {
            if (step >= 0) session.current?.stop();
            else {
              session.current?.play();
              setPlayed(true);
            }
          }}>
            <span aria-hidden="true">{step >= 0 ? '■' : '▶'}</span>
            {step >= 0 ? copy.stop : playLabel}
          </button>
          <button type="button" aria-pressed={muted} onClick={toggleMute}>
            {muted ? guests.unmute : guests.mute} <kbd>N</kbd>
          </button>
        </div>
        {composing && (
          <div className="postcard-share">
            {card.guests.length > 0 && (
              <div className="postcard-guests" role="group" aria-label={copy.guests}>
                <span>{copy.guests}</span>
                {card.guests.map((guest) => {
                  const chosen = selected.includes(guest);
                  const name = guests.species[guest.id].name;
                  return (
                    <button type="button" key={guest.id} title={name} aria-label={name}
                      aria-pressed={chosen} onClick={() => {
                        const next = card.guests.filter((v) => v === guest ? !chosen : selected.includes(v));
                        session.current?.setGuests(next);
                        setSelected(next);
                      }}>
                      <GuestPortrait id={guest.id} />
                    </button>
                  );
                })}
              </div>
            )}
            <CopyLink key={url} url={url} />
          </div>
        )}
      </footer>
    </dialog>
  );
}
